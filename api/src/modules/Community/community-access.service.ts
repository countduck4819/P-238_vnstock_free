import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Repository } from 'typeorm';
import {
  CommunityBlockRepository,
  CommunityGroupMemberRepository,
  CommunityGroupRepository,
  GroupMemberStatus,
  GroupRole,
  UserRole,
} from 'src/shared';
import { AuthUser } from 'src/shared/decorator/current-user.decorator';
import {
  CommunityBlockEntity,
  CommunityGroupEntity,
  CommunityGroupMemberEntity,
  CommunityPostEntity,
} from './community.entities';

export const isAdmin = (viewer?: AuthUser) => viewer?.role === UserRole.ADMIN;

/** Thứ bậc trong nhóm: chỉ tác động được lên người có bậc thấp hơn. */
export enum GroupRank {
  NONE,
  MEMBER,
  MODERATOR,
  OWNER,
}

/** Quy tắc ai được xem gì: chặn giữa hai thành viên và nhóm kín. */
@Injectable()
export class CommunityAccessService {
  constructor(
    @Inject(CommunityBlockRepository)
    private readonly blockRepo: Repository<CommunityBlockEntity>,
    @Inject(CommunityGroupRepository)
    private readonly groupRepo: Repository<CommunityGroupEntity>,
    @Inject(CommunityGroupMemberRepository)
    private readonly memberRepo: Repository<CommunityGroupMemberEntity>,
  ) {}

  /** Chặn có hiệu lực hai chiều. */
  isBlocked(userA: number, userB: number): Promise<boolean> {
    return this.blockRepo.existsBy([
      { blockerId: userA, blockedId: userB },
      { blockerId: userB, blockedId: userA },
    ]);
  }

  async assertNotBlocked(userA: number, userB: number | null | undefined) {
    if (userB && userA !== userB && (await this.isBlocked(userA, userB))) {
      throw new ForbiddenException(
        'Không thể thực hiện vì một trong hai người đã chặn người kia',
      );
    }
  }

  async findGroup(groupId: number): Promise<CommunityGroupEntity> {
    const group = await this.groupRepo.findOneBy({ id: groupId });
    if (!group) throw new NotFoundException('Hội nhóm không tồn tại');
    return group;
  }

  isGroupMember(groupId: number, userId: number): Promise<boolean> {
    return this.memberRepo.existsBy({
      groupId,
      userId,
      status: GroupMemberStatus.MEMBER,
    });
  }

  async assertCanReadGroup(groupId: number, viewer?: AuthUser) {
    const group = await this.findGroup(groupId);
    if (!group.isPrivate || isAdmin(viewer)) return group;
    if (!viewer || !(await this.isGroupMember(groupId, viewer.id))) {
      throw new ForbiddenException('Chỉ thành viên mới xem được nhóm kín này');
    }
    return group;
  }

  /** Đăng bài, bình luận hay nhắn tin trong nhóm. */
  async assertCanPostInGroup(groupId: number, userId: number) {
    const group = await this.findGroup(groupId);
    const member = await this.findMembership(groupId, userId);
    if (member?.status !== GroupMemberStatus.MEMBER) {
      throw new ForbiddenException('Bạn cần tham gia hội nhóm trước');
    }
    if (member.mutedUntil && member.mutedUntil > new Date()) {
      const until = member.mutedUntil.toLocaleString('vi-VN', {
        timeZone: 'Asia/Ho_Chi_Minh',
      });
      throw new ForbiddenException(
        `Quản trị nhóm đã cấm bạn nhắn tin và đăng bài tới ${until}`,
      );
    }
    return { group, member };
  }

  findMembership(groupId: number, userId: number) {
    return this.memberRepo.findOneBy({ groupId, userId });
  }

  rankOf(
    group: CommunityGroupEntity,
    member?: Pick<
      CommunityGroupMemberEntity,
      'userId' | 'status' | 'role'
    > | null,
  ): GroupRank {
    if (!member) return GroupRank.NONE;
    if (member.userId === group.ownerId) return GroupRank.OWNER;
    if (member.status !== GroupMemberStatus.MEMBER) return GroupRank.NONE;
    return member.role === GroupRole.MODERATOR
      ? GroupRank.MODERATOR
      : GroupRank.MEMBER;
  }

  /** Quyền của người xem trong nhóm; quản trị viên hệ thống ngang chủ nhóm. */
  async viewerRank(group: CommunityGroupEntity, viewer: AuthUser) {
    if (isAdmin(viewer)) return GroupRank.OWNER;
    return this.rankOf(group, await this.findMembership(group.id, viewer.id));
  }

  /** Người chặn hoặc bị chặn bởi thành viên này. */
  async blockedWith(userId: number): Promise<number[]> {
    const rows = await this.blockRepo.findBy([
      { blockerId: userId },
      { blockedId: userId },
    ]);
    return rows.map((row) =>
      row.blockerId === userId ? row.blockedId : row.blockerId,
    );
  }

  /** Bài bị chặn báo "không tồn tại" để không lộ việc bị chặn. */
  async assertCanReadPost(post: CommunityPostEntity, viewer?: AuthUser) {
    if (isAdmin(viewer)) return;
    if (post.groupId) await this.assertCanReadGroup(post.groupId, viewer);
    if (
      viewer &&
      post.userId &&
      post.userId !== viewer.id &&
      (await this.isBlocked(viewer.id, post.userId))
    ) {
      throw new NotFoundException('Bài viết không tồn tại');
    }
  }
}
