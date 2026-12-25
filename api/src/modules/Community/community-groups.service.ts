import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { In, Not, Repository } from 'typeorm';
import {
  CommunityGroupMemberRepository,
  CommunityGroupRepository,
  GroupMemberStatus,
  GroupRole,
  NotificationsServiceToken,
  NotificationType,
  UsersRepository,
} from 'src/shared';
import { ok } from 'src/shared/common/response';
import { AuthUser } from 'src/shared/decorator/current-user.decorator';
import { NotificationsService } from '../Notifications/notifications.service';
import { UsersEntities } from '../Users/users.entities';
import { ServerEvent } from '../Realtime/realtime.events';
import { RealtimeService } from '../Realtime/realtime.service';
import {
  CommunityAccessService,
  GroupRank,
  isAdmin,
} from './community-access.service';
import { MEMBER_COLUMNS, toCommunityMember } from './community-member';
import {
  ListGroupsQueryDto,
  SaveGroupDto,
  UpdateGroupMemberDto,
} from './community.dto';
import {
  CommunityGroupEntity,
  CommunityGroupMemberEntity,
} from './community.entities';

const MAX_OWNED_GROUPS = 20;
const MAX_LISTED_MEMBERS = 500;

/** Vai trò trả cho web; null khi không ở trong nhóm. */
const roleName = (rank: GroupRank) =>
  rank === GroupRank.NONE
    ? null
    : (GroupRank[rank] as 'MEMBER' | 'MODERATOR' | 'OWNER');

/** Hội nhóm: nhóm mở tham gia ngay, nhóm kín cần chủ nhóm duyệt. */
@Injectable()
export class CommunityGroupsService {
  constructor(
    @Inject(CommunityGroupRepository)
    private readonly groupRepo: Repository<CommunityGroupEntity>,
    @Inject(CommunityGroupMemberRepository)
    private readonly memberRepo: Repository<CommunityGroupMemberEntity>,
    @Inject(UsersRepository)
    private readonly usersRepo: Repository<UsersEntities>,
    @Inject(NotificationsServiceToken)
    private readonly notifications: NotificationsService,
    private readonly access: CommunityAccessService,
    private readonly realtime: RealtimeService,
  ) {}

  async list(query: ListGroupsQueryDto, viewer?: AuthUser) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const qb = this.groupRepo
      .createQueryBuilder('grp')
      .where('grp.active = true')
      .orderBy('grp.id', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);
    const keyword = query.keyword?.trim().toLowerCase();
    if (keyword) {
      qb.andWhere('LOWER(grp.name) LIKE :keyword', {
        keyword: `%${keyword.replace(/[\\%_]/g, '\\$&')}%`,
      });
    }
    if (query.memberId) {
      const joined = qb
        .subQuery()
        .select('member.groupId')
        .from(CommunityGroupMemberEntity, 'member')
        .where('member.userId = :memberId AND member.status = :status')
        .getQuery();
      qb.andWhere(`grp.id IN ${joined}`, {
        memberId: query.memberId,
        status: GroupMemberStatus.MEMBER,
      });
    }
    const [groups, total] = await qb.getManyAndCount();
    return ok('Danh sách hội nhóm', {
      groups: await this.toViews(groups, viewer),
      total,
    });
  }

  async get(groupId: number, viewer?: AuthUser) {
    const group = await this.access.findGroup(groupId);
    const [view] = await this.toViews([group], viewer);
    return ok('Thông tin hội nhóm', view);
  }

  async create(dto: SaveGroupDto, viewer: AuthUser) {
    if (
      (await this.groupRepo.countBy({ ownerId: viewer.id })) >= MAX_OWNED_GROUPS
    ) {
      throw new BadRequestException(
        `Mỗi thành viên tạo tối đa ${MAX_OWNED_GROUPS} hội nhóm`,
      );
    }
    const group = await this.groupRepo.manager.transaction(async (manager) => {
      const saved = await manager.save(
        manager.create(CommunityGroupEntity, {
          name: dto.name,
          description: dto.description ?? '',
          isPrivate: dto.isPrivate ?? false,
          ownerId: viewer.id,
          createdBy: viewer.id,
        }),
      );
      await manager.save(
        manager.create(CommunityGroupMemberEntity, {
          groupId: saved.id,
          userId: viewer.id,
          status: GroupMemberStatus.MEMBER,
        }),
      );
      return saved;
    });
    this.realtime.joinGroup(viewer.id, group.id);
    this.realtime.emitToUsers([viewer.id], ServerEvent.GROUP_CHANGED, {
      groupId: group.id,
    });
    return this.get(group.id, viewer);
  }

  async update(groupId: number, dto: SaveGroupDto, viewer: AuthUser) {
    const { group } = await this.assertRank(groupId, viewer, GroupRank.OWNER);
    await this.groupRepo.update(group.id, {
      name: dto.name,
      description: dto.description ?? '',
      isPrivate: dto.isPrivate ?? false,
      onlyManagersChat: dto.onlyManagersChat ?? group.onlyManagersChat,
    });
    if (group.isPrivate && !dto.isPrivate) {
      // Nhóm chuyển sang mở thì không còn ai phải chờ duyệt.
      const waiting = await this.memberRepo.findBy({
        groupId,
        status: GroupMemberStatus.PENDING,
      });
      await this.activate(
        groupId,
        waiting.map((member) => member.userId),
      );
    }
    this.realtime.emitToGroup(groupId, ServerEvent.GROUP_CHANGED, { groupId });
    return this.get(groupId, viewer);
  }

  async remove(groupId: number, viewer: AuthUser) {
    await this.assertRank(groupId, viewer, GroupRank.OWNER);
    // Bài trong nhóm đã xóa không đọc được nữa vì findGroup báo không tồn tại.
    await this.groupRepo.softDelete(groupId);
    await this.memberRepo.delete({ groupId });
    this.realtime.emitToGroup(groupId, ServerEvent.GROUP_CHANGED, { groupId });
    this.realtime.closeGroup(groupId);
    return ok('Đã xóa hội nhóm', null);
  }

  async join(groupId: number, viewer: AuthUser) {
    const group = await this.access.findGroup(groupId);
    await this.access.assertNotBlocked(viewer.id, group.ownerId);
    const membership = await this.access.findMembership(groupId, viewer.id);
    if (membership?.status === GroupMemberStatus.BANNED) {
      throw new ForbiddenException('Bạn đã bị cấm tham gia nhóm này');
    }
    if (membership?.status === GroupMemberStatus.INVITED) {
      await this.activate(groupId, [viewer.id]);
    }
    if (!membership) {
      const isNew = await this.insertMember(
        groupId,
        viewer.id,
        GroupMemberStatus.PENDING,
      );
      if (!group.isPrivate) await this.activate(groupId, [viewer.id]);
      else if (isNew) await this.notifyModerators(group, viewer.id);
    }
    return this.get(groupId, viewer);
  }

  /** Rời nhóm, hủy yêu cầu tham gia hoặc từ chối lời mời. */
  async leave(groupId: number, viewer: AuthUser) {
    const group = await this.access.findGroup(groupId);
    if (group.ownerId === viewer.id) {
      throw new BadRequestException(
        'Hãy chuyển quyền chủ nhóm cho người khác hoặc xóa nhóm trước khi rời',
      );
    }
    await this.memberRepo.delete({
      groupId,
      userId: viewer.id,
      // Giữ lại lệnh cấm, nếu không rời rồi vào lại là thoát cấm.
      status: Not(GroupMemberStatus.BANNED),
    });
    this.dropFromRoom(groupId, viewer.id);
    return this.get(groupId, viewer);
  }

  async listMembers(groupId: number, viewer?: AuthUser) {
    const group = await this.access.assertCanReadGroup(groupId, viewer);
    const canModerate =
      viewer !== undefined &&
      (await this.access.viewerRank(group, viewer)) >= GroupRank.MODERATOR;
    const rows = await this.memberRepo.find({
      where: {
        groupId,
        ...(canModerate ? {} : { status: GroupMemberStatus.MEMBER }),
      },
      order: { status: 'ASC', role: 'DESC', id: 'ASC' },
      take: MAX_LISTED_MEMBERS,
    });
    const members = new Map(
      (await this.loadMembers(rows.map((row) => row.userId))).map((member) => [
        member.id,
        member,
      ]),
    );
    return ok(
      'Thành viên hội nhóm',
      rows.flatMap((row) => {
        const member = members.get(row.userId);
        return member
          ? [
              {
                ...member,
                status: row.status,
                groupRole: roleName(this.access.rankOf(group, row)),
                mutedUntil: canModerate ? (row.mutedUntil ?? null) : null,
              },
            ]
          : [];
      }),
    );
  }

  async approve(groupId: number, userId: number, viewer: AuthUser) {
    const { group } = await this.assertRank(
      groupId,
      viewer,
      GroupRank.MODERATOR,
    );
    const target = await this.access.findMembership(groupId, userId);
    if (target?.status !== GroupMemberStatus.PENDING) {
      throw new NotFoundException('Yêu cầu tham gia không tồn tại');
    }
    await this.activate(groupId, [userId]);
    await this.notifyMember(
      group,
      userId,
      `Bạn đã được duyệt vào nhóm ${group.name}`,
    );
    return ok('Đã duyệt thành viên', null);
  }

  async invite(groupId: number, userId: number, viewer: AuthUser) {
    const { group } = await this.assertRank(
      groupId,
      viewer,
      GroupRank.MODERATOR,
    );
    const [invitee] = await this.loadMembers([userId]);
    if (!invitee) throw new NotFoundException('Thành viên không tồn tại');
    await this.access.assertNotBlocked(viewer.id, userId);

    const current = await this.access.findMembership(groupId, userId);
    if (current?.status === GroupMemberStatus.PENDING) {
      return this.approve(groupId, userId, viewer);
    }
    if (current?.status === GroupMemberStatus.BANNED) {
      throw new BadRequestException('Hãy bỏ cấm thành viên này trước khi mời');
    }
    if (current?.status === GroupMemberStatus.MEMBER) {
      throw new BadRequestException('Người này đã ở trong nhóm');
    }
    if (await this.insertMember(groupId, userId, GroupMemberStatus.INVITED)) {
      const [inviter] = await this.loadMembers([viewer.id]);
      await this.notifyMember(
        group,
        userId,
        `${inviter.name} mời bạn vào nhóm ${group.name}`,
      );
    }
    return ok('Đã gửi lời mời', null);
  }

  /** Đổi vai trò (chỉ chủ nhóm) hoặc cấm nhắn có thời hạn. */
  async updateMember(
    groupId: number,
    userId: number,
    dto: UpdateGroupMemberDto,
    viewer: AuthUser,
  ) {
    const { group } = await this.assertCanActOn(
      groupId,
      userId,
      viewer,
      dto.role === undefined ? GroupRank.MODERATOR : GroupRank.OWNER,
    );
    const changes: Partial<CommunityGroupMemberEntity> = {};
    if (dto.role !== undefined) changes.role = dto.role;
    if (dto.muteMinutes !== undefined) {
      changes.mutedUntil = dto.muteMinutes
        ? new Date(Date.now() + dto.muteMinutes * 60_000)
        : null;
    }
    if (Object.keys(changes).length === 0) {
      throw new BadRequestException('Không có gì để thay đổi');
    }
    const result = await this.memberRepo.update(
      { groupId, userId, status: GroupMemberStatus.MEMBER },
      changes,
    );
    if (!result.affected) {
      throw new NotFoundException('Người này không ở trong nhóm');
    }
    if (dto.role === GroupRole.MODERATOR) {
      await this.notifyMember(
        group,
        userId,
        `Bạn đã trở thành quản trị nhóm ${group.name}`,
      );
    }
    this.realtime.emitToUsers([userId], ServerEvent.GROUP_CHANGED, { groupId });
    return ok('Đã cập nhật thành viên', null);
  }

  /** Từ chối yêu cầu, hủy lời mời, mời ra khỏi nhóm hoặc bỏ cấm. */
  async removeMember(groupId: number, userId: number, viewer: AuthUser) {
    await this.assertCanActOn(groupId, userId, viewer, GroupRank.MODERATOR);
    await this.memberRepo.delete({ groupId, userId });
    this.dropFromRoom(groupId, userId);
    return ok('Đã xóa khỏi nhóm', null);
  }

  async ban(groupId: number, userId: number, viewer: AuthUser) {
    await this.assertCanActOn(groupId, userId, viewer, GroupRank.MODERATOR);
    if ((await this.loadMembers([userId])).length === 0) {
      throw new NotFoundException('Thành viên không tồn tại');
    }
    await this.memberRepo.upsert(
      {
        groupId,
        userId,
        status: GroupMemberStatus.BANNED,
        role: GroupRole.MEMBER,
        mutedUntil: null,
      },
      ['groupId', 'userId'],
    );
    this.dropFromRoom(groupId, userId);
    return ok('Đã cấm thành viên', null);
  }

  async transfer(groupId: number, userId: number, viewer: AuthUser) {
    const { group } = await this.assertRank(groupId, viewer, GroupRank.OWNER);
    if (userId === group.ownerId) {
      throw new BadRequestException('Người này đang là chủ nhóm');
    }
    if (!(await this.access.isGroupMember(groupId, userId))) {
      throw new NotFoundException('Người này không ở trong nhóm');
    }
    await this.groupRepo.manager.transaction(async (manager) => {
      await manager.update(CommunityGroupEntity, groupId, { ownerId: userId });
      await manager.update(
        CommunityGroupMemberEntity,
        { groupId, userId: group.ownerId },
        { role: GroupRole.MODERATOR },
      );
      await manager.update(
        CommunityGroupMemberEntity,
        { groupId, userId },
        { role: GroupRole.MEMBER, mutedUntil: null },
      );
    });
    await this.notifyMember(
      group,
      userId,
      `Bạn đã trở thành chủ nhóm ${group.name}`,
    );
    this.realtime.emitToGroup(groupId, ServerEvent.GROUP_CHANGED, { groupId });
    return this.get(groupId, viewer);
  }

  // ---- Nội bộ -------------------------------------------------------------

  private async assertRank(groupId: number, viewer: AuthUser, min: GroupRank) {
    const group = await this.access.findGroup(groupId);
    const rank = await this.access.viewerRank(group, viewer);
    if (rank < min) {
      throw new ForbiddenException(
        min === GroupRank.OWNER
          ? 'Chỉ chủ nhóm mới thực hiện được'
          : 'Chỉ quản trị nhóm mới thực hiện được',
      );
    }
    return { group, rank };
  }

  private async assertCanActOn(
    groupId: number,
    userId: number,
    viewer: AuthUser,
    min: GroupRank,
  ) {
    const { group, rank } = await this.assertRank(groupId, viewer, min);
    if (userId === group.ownerId) {
      throw new BadRequestException('Không thể thực hiện với chủ nhóm');
    }
    const target = await this.access.findMembership(groupId, userId);
    if (rank <= this.access.rankOf(group, target)) {
      throw new ForbiddenException('Chỉ chủ nhóm mới quản lý được người này');
    }
    return { group };
  }

  /** true khi thật sự thêm mới, để hai lần bấm không báo hai lần. */
  private async insertMember(
    groupId: number,
    userId: number,
    status: GroupMemberStatus,
  ): Promise<boolean> {
    const inserted = await this.memberRepo
      .createQueryBuilder()
      .insert()
      .values({ groupId, userId, status })
      .orIgnore()
      .returning('id')
      .execute();
    return (inserted.raw as unknown[]).length > 0;
  }

  /** Thành thành viên chính thức; tin nhắn cũ của nhóm không tính là chưa đọc. */
  private async activate(groupId: number, userIds: number[]) {
    if (userIds.length === 0) return;
    await this.memberRepo.query(
      `UPDATE community_group_members
       SET status = $3, "lastReadMessageId" = COALESCE((
         SELECT MAX(id) FROM community_group_messages WHERE "groupId" = $1), 0)
       WHERE "groupId" = $1 AND "userId" = ANY($2)
         AND status IN ('PENDING', 'INVITED')`,
      [groupId, userIds, GroupMemberStatus.MEMBER],
    );
    for (const userId of userIds) this.realtime.joinGroup(userId, groupId);
    this.realtime.emitToUsers(userIds, ServerEvent.GROUP_CHANGED, { groupId });
  }

  private dropFromRoom(groupId: number, userId: number) {
    this.realtime.leaveGroup(userId, groupId);
    this.realtime.emitToUsers([userId], ServerEvent.GROUP_CHANGED, { groupId });
  }

  private notifyMember(
    group: CommunityGroupEntity,
    userId: number,
    title: string,
  ) {
    return this.notifications.createOnce({
      userId,
      type: NotificationType.GROUP,
      title: title.slice(0, 255),
      link: `/cong-dong/hoi-nhom/${group.id}`,
    });
  }

  private async notifyModerators(
    group: CommunityGroupEntity,
    requesterId: number,
  ) {
    const [requester] = await this.loadMembers([requesterId]);
    const moderators = await this.memberRepo.findBy({
      groupId: group.id,
      status: GroupMemberStatus.MEMBER,
      role: GroupRole.MODERATOR,
    });
    for (const userId of new Set([
      group.ownerId,
      ...moderators.map((moderator) => moderator.userId),
    ])) {
      await this.notifyMember(
        group,
        userId,
        `${requester.name} xin tham gia nhóm ${group.name}`,
      );
    }
  }

  private async loadMembers(ids: number[]) {
    if (ids.length === 0) return [];
    const users = await this.usersRepo.find({
      where: { id: In(ids), active: true },
      select: MEMBER_COLUMNS,
    });
    return users.map(toCommunityMember);
  }

  private async toViews(groups: CommunityGroupEntity[], viewer?: AuthUser) {
    if (groups.length === 0) return [];
    const ids = groups.map((group) => group.id);
    const [counts, mine, owners] = await Promise.all([
      this.memberRepo
        .createQueryBuilder('member')
        .select('member.groupId', 'groupId')
        .addSelect('COUNT(*)::int', 'count')
        .where('member.groupId IN (:...ids)', { ids })
        .andWhere('member.status = :status', {
          status: GroupMemberStatus.MEMBER,
        })
        .groupBy('member.groupId')
        .getRawMany<{ groupId: number; count: number }>(),
      viewer
        ? this.memberRepo.findBy({ groupId: In(ids), userId: viewer.id })
        : Promise.resolve<CommunityGroupMemberEntity[]>([]),
      this.loadMembers([...new Set(groups.map((group) => group.ownerId))]),
    ]);
    const countOf = new Map(counts.map((row) => [row.groupId, row.count]));
    const membershipOf = new Map(mine.map((row) => [row.groupId, row]));
    const ownerOf = new Map(owners.map((owner) => [owner.id, owner]));
    return groups.map((group) => {
      const membership = membershipOf.get(group.id);
      const rank = isAdmin(viewer)
        ? GroupRank.OWNER
        : this.access.rankOf(group, membership);
      return {
        id: group.id,
        name: group.name,
        description: group.description,
        isPrivate: group.isPrivate,
        owner: ownerOf.get(group.ownerId) ?? null,
        membersCount: countOf.get(group.id) ?? 0,
        membership: membership?.status ?? null,
        onlyManagersChat: group.onlyManagersChat,
        /** Duyệt, mời, cấm thành viên và gỡ nội dung. */
        canModerate: rank >= GroupRank.MODERATOR,
        /** Sửa, xóa nhóm, phân vai trò và chuyển quyền chủ nhóm. */
        canManage: rank === GroupRank.OWNER,
        createdAt: group.createdAt,
      };
    });
  }
}
