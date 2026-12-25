import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { In, Repository } from 'typeorm';
import {
  CommunityGroupMemberRepository,
  CommunityGroupRepository,
  GroupMemberStatus,
  NotificationsServiceToken,
  NotificationType,
  UsersRepository,
} from 'src/shared';
import { ok } from 'src/shared/common/response';
import { AuthUser } from 'src/shared/decorator/current-user.decorator';
import { NotificationsService } from '../Notifications/notifications.service';
import { UsersEntities } from '../Users/users.entities';
import { CommunityAccessService, isAdmin } from './community-access.service';
import { MEMBER_COLUMNS, toCommunityMember } from './community-member';
import { ListGroupsQueryDto, SaveGroupDto } from './community.dto';
import {
  CommunityGroupEntity,
  CommunityGroupMemberEntity,
} from './community.entities';

const MAX_OWNED_GROUPS = 20;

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
    return this.get(group.id, viewer);
  }

  async update(groupId: number, dto: SaveGroupDto, viewer: AuthUser) {
    const group = await this.assertManager(groupId, viewer);
    await this.groupRepo.update(group.id, {
      name: dto.name,
      description: dto.description ?? '',
      isPrivate: dto.isPrivate ?? false,
    });
    if (group.isPrivate && !dto.isPrivate) {
      // Nhóm chuyển sang mở thì không còn ai phải chờ duyệt.
      await this.memberRepo.update(
        { groupId, status: GroupMemberStatus.PENDING },
        { status: GroupMemberStatus.MEMBER },
      );
    }
    return this.get(groupId, viewer);
  }

  async remove(groupId: number, viewer: AuthUser) {
    await this.assertManager(groupId, viewer);
    // Bài trong nhóm đã xóa không đọc được nữa vì findGroup báo không tồn tại.
    await this.groupRepo.softDelete(groupId);
    await this.memberRepo.delete({ groupId });
    return ok('Đã xóa hội nhóm', null);
  }

  async join(groupId: number, viewer: AuthUser) {
    const group = await this.access.findGroup(groupId);
    await this.access.assertNotBlocked(viewer.id, group.ownerId);
    const inserted = await this.memberRepo
      .createQueryBuilder()
      .insert()
      .values({
        groupId,
        userId: viewer.id,
        status: group.isPrivate
          ? GroupMemberStatus.PENDING
          : GroupMemberStatus.MEMBER,
      })
      .orIgnore()
      .returning('id')
      .execute();
    if (group.isPrivate && (inserted.raw as unknown[]).length > 0) {
      const [requester] = await this.loadMembers([viewer.id]);
      await this.notifications.createOnce({
        userId: group.ownerId,
        type: NotificationType.GROUP,
        title: `${requester.name} xin tham gia nhóm ${group.name}`.slice(
          0,
          255,
        ),
        link: `/cong-dong/hoi-nhom/${groupId}`,
      });
    }
    return this.get(groupId, viewer);
  }

  async leave(groupId: number, viewer: AuthUser) {
    const group = await this.access.findGroup(groupId);
    if (group.ownerId === viewer.id) {
      throw new BadRequestException(
        'Chủ nhóm không thể rời nhóm. Bạn có thể xóa nhóm.',
      );
    }
    await this.memberRepo.delete({ groupId, userId: viewer.id });
    return this.get(groupId, viewer);
  }

  async listMembers(groupId: number, viewer?: AuthUser) {
    const group = await this.access.assertCanReadGroup(groupId, viewer);
    const canManage = viewer?.id === group.ownerId || isAdmin(viewer);
    const rows = await this.memberRepo.find({
      where: {
        groupId,
        ...(canManage ? {} : { status: GroupMemberStatus.MEMBER }),
      },
      order: { status: 'ASC', id: 'ASC' },
      take: 500,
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
                isOwner: row.userId === group.ownerId,
              },
            ]
          : [];
      }),
    );
  }

  async approve(groupId: number, userId: number, viewer: AuthUser) {
    const group = await this.assertManager(groupId, viewer);
    const result = await this.memberRepo.update(
      { groupId, userId, status: GroupMemberStatus.PENDING },
      { status: GroupMemberStatus.MEMBER },
    );
    if (!result.affected) {
      throw new NotFoundException('Yêu cầu tham gia không tồn tại');
    }
    await this.notifications.createOnce({
      userId,
      type: NotificationType.GROUP,
      title: `Bạn đã được duyệt vào nhóm ${group.name}`.slice(0, 255),
      link: `/cong-dong/hoi-nhom/${groupId}`,
    });
    return ok('Đã duyệt thành viên', null);
  }

  /** Từ chối yêu cầu hoặc mời thành viên ra khỏi nhóm. */
  async removeMember(groupId: number, userId: number, viewer: AuthUser) {
    const group = await this.assertManager(groupId, viewer);
    if (userId === group.ownerId) {
      throw new BadRequestException('Không thể xóa chủ nhóm');
    }
    await this.memberRepo.delete({ groupId, userId });
    return ok('Đã xóa khỏi nhóm', null);
  }

  private async assertManager(groupId: number, viewer: AuthUser) {
    const group = await this.access.findGroup(groupId);
    if (group.ownerId !== viewer.id && !isAdmin(viewer)) {
      throw new ForbiddenException('Chỉ chủ nhóm mới thực hiện được');
    }
    return group;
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
    const statusOf = new Map(mine.map((row) => [row.groupId, row.status]));
    const ownerOf = new Map(owners.map((owner) => [owner.id, owner]));
    return groups.map((group) => ({
      id: group.id,
      name: group.name,
      description: group.description,
      isPrivate: group.isPrivate,
      owner: ownerOf.get(group.ownerId) ?? null,
      membersCount: countOf.get(group.id) ?? 0,
      membership: statusOf.get(group.id) ?? null,
      canManage: viewer?.id === group.ownerId || isAdmin(viewer),
      createdAt: group.createdAt,
    }));
  }
}
