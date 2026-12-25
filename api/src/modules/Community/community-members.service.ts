import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { In, Repository } from 'typeorm';
import {
  CommunityBlockRepository,
  CommunityFollowRepository,
  CommunityGroupMemberRepository,
  CommunityPostRepository,
  GroupMemberStatus,
  NotificationsServiceToken,
  NotificationType,
  UsersRepository,
} from 'src/shared';
import { ok } from 'src/shared/common/response';
import { ShortCache } from 'src/shared/common/short-cache';
import { AuthUser } from 'src/shared/decorator/current-user.decorator';
import { NotificationsService } from '../Notifications/notifications.service';
import { UsersEntities } from '../Users/users.entities';
import { MEMBER_COLUMNS, toCommunityMember } from './community-member';
import { RealtimeService } from '../Realtime/realtime.service';
import { PageQueryDto } from './community.dto';
import {
  CommunityBlockEntity,
  CommunityFollowEntity,
  CommunityGroupMemberEntity,
  CommunityPostEntity,
} from './community.entities';

const TOP_MEMBERS_LIMIT = 5;
const TOP_MEMBERS_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

interface TopMemberRow {
  userId: number;
  posts: number;
  score: number;
}

/** Hồ sơ thành viên, theo dõi và chặn. */
@Injectable()
export class CommunityMembersService {
  private readonly topRows = new ShortCache<TopMemberRow[]>(60_000);

  constructor(
    @Inject(UsersRepository)
    private readonly usersRepo: Repository<UsersEntities>,
    @Inject(CommunityPostRepository)
    private readonly postRepo: Repository<CommunityPostEntity>,
    @Inject(CommunityFollowRepository)
    private readonly followRepo: Repository<CommunityFollowEntity>,
    @Inject(CommunityBlockRepository)
    private readonly blockRepo: Repository<CommunityBlockEntity>,
    @Inject(CommunityGroupMemberRepository)
    private readonly groupMemberRepo: Repository<CommunityGroupMemberEntity>,
    @Inject(NotificationsServiceToken)
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimeService,
  ) {}

  async getProfile(memberId: number, viewer?: AuthUser) {
    const user = await this.findMember(memberId);
    const [posts, following, followers, groups, isFollowing, isBlocked] =
      await Promise.all([
        this.postRepo
          .createQueryBuilder('post')
          .where('post.userId = :memberId AND post.active = true', { memberId })
          .andWhere('post.groupId IS NULL')
          .getCount(),
        this.followRepo.countBy({ followerId: memberId }),
        this.followRepo.countBy({ followingId: memberId }),
        this.groupMemberRepo.countBy({
          userId: memberId,
          status: GroupMemberStatus.MEMBER,
        }),
        viewer
          ? this.followRepo.existsBy({
              followerId: viewer.id,
              followingId: memberId,
            })
          : false,
        // Chỉ cho biết mình có chặn họ không; không tiết lộ việc bị họ chặn.
        viewer
          ? this.blockRepo.existsBy({
              blockerId: viewer.id,
              blockedId: memberId,
            })
          : false,
      ]);
    return ok('Hồ sơ thành viên', {
      ...toCommunityMember(user),
      bio: user.bio,
      joinedAt: user.createdAt,
      online: await this.realtime.isOnline(memberId),
      stats: { posts, following, followers, groups },
      isFollowing,
      isBlocked,
    });
  }

  async follow(viewer: AuthUser, memberId: number) {
    this.assertNotSelf(viewer.id, memberId);
    await this.findMember(memberId);
    if (
      await this.blockRepo.existsBy([
        { blockerId: viewer.id, blockedId: memberId },
        { blockerId: memberId, blockedId: viewer.id },
      ])
    ) {
      throw new BadRequestException('Không thể theo dõi thành viên này');
    }
    const inserted = await this.followRepo
      .createQueryBuilder()
      .insert()
      .values({ followerId: viewer.id, followingId: memberId })
      .orIgnore()
      .returning('id')
      .execute();
    if ((inserted.raw as unknown[]).length > 0) {
      const follower = toCommunityMember(await this.findMember(viewer.id));
      await this.notifications.createOnce({
        userId: memberId,
        type: NotificationType.FOLLOW,
        title: `${follower.name} đã theo dõi bạn`.slice(0, 255),
        link: `/cong-dong/thanh-vien/${viewer.id}`,
      });
    }
    return ok('Đã theo dõi', { isFollowing: true });
  }

  async unfollow(viewer: AuthUser, memberId: number) {
    await this.followRepo.delete({
      followerId: viewer.id,
      followingId: memberId,
    });
    return ok('Đã bỏ theo dõi', { isFollowing: false });
  }

  /** Chặn cũng gỡ theo dõi ở cả hai phía. */
  async block(viewer: AuthUser, memberId: number) {
    this.assertNotSelf(viewer.id, memberId);
    await this.findMember(memberId);
    await this.blockRepo.manager.transaction(async (manager) => {
      await manager
        .createQueryBuilder()
        .insert()
        .into(CommunityBlockEntity)
        .values({ blockerId: viewer.id, blockedId: memberId })
        .orIgnore()
        .execute();
      await manager.delete(CommunityFollowEntity, [
        { followerId: viewer.id, followingId: memberId },
        { followerId: memberId, followingId: viewer.id },
      ] as any);
    });
    return ok('Đã chặn thành viên', { isBlocked: true });
  }

  async unblock(viewer: AuthUser, memberId: number) {
    await this.blockRepo.delete({ blockerId: viewer.id, blockedId: memberId });
    return ok('Đã bỏ chặn', { isBlocked: false });
  }

  async listBlocked(viewer: AuthUser) {
    const rows = await this.blockRepo.find({
      where: { blockerId: viewer.id },
      order: { id: 'DESC' },
      take: 200,
    });
    return ok(
      'Thành viên đã chặn',
      await this.membersInOrder(rows.map((row) => row.blockedId)),
    );
  }

  async listFollows(
    memberId: number,
    direction: 'followers' | 'following',
    query: PageQueryDto,
  ) {
    await this.findMember(memberId);
    const limit = query.limit ?? 20;
    const [rows, total] = await this.followRepo.findAndCount({
      where:
        direction === 'followers'
          ? { followingId: memberId }
          : { followerId: memberId },
      order: { id: 'DESC' },
      skip: ((query.page ?? 1) - 1) * limit,
      take: limit,
    });
    const members = await this.membersInOrder(
      rows.map((row) =>
        direction === 'followers' ? row.followerId : row.followingId,
      ),
    );
    return ok('Danh sách thành viên', { members, total });
  }

  /** Người có nhiều lượt thích và bình luận nhất trong 30 ngày. */
  async topMembers(viewer?: AuthUser) {
    const rows = await this.topRows.get(
      'all',
      () =>
        this.postRepo.query(
          `SELECT p."userId", COUNT(*)::int AS posts,
                SUM(p."likesCount" + 2 * p."commentsCount")::int AS score
         FROM community_posts p
         JOIN users u ON u.id = p."userId" AND u.active AND u."deletedAt" IS NULL
         WHERE p."deletedAt" IS NULL AND p.active AND p."groupId" IS NULL
           AND p."createdAt" >= $1
         GROUP BY p."userId"
         ORDER BY score DESC, posts DESC, p."userId"
         LIMIT $2`,
          [new Date(Date.now() - TOP_MEMBERS_WINDOW_MS), TOP_MEMBERS_LIMIT],
        ) as Promise<TopMemberRow[]>,
    );
    const ids = rows.map((row) => row.userId);
    const [members, followed] = await Promise.all([
      this.membersInOrder(ids),
      viewer && ids.length
        ? this.followRepo.findBy({
            followerId: viewer.id,
            followingId: In(ids),
          })
        : [],
    ]);
    const followedIds = new Set(followed.map((row) => row.followingId));
    const postCounts = new Map(rows.map((row) => [row.userId, row.posts]));
    return ok(
      'Thành viên nổi bật',
      members.map((member) => ({
        ...member,
        posts: postCounts.get(member.id) ?? 0,
        isFollowing: followedIds.has(member.id),
      })),
    );
  }

  private async membersInOrder(ids: number[]) {
    if (ids.length === 0) return [];
    const users = await this.usersRepo.find({
      where: { id: In(ids), active: true },
      select: MEMBER_COLUMNS,
    });
    const byId = new Map(users.map((user) => [user.id, user]));
    return ids.flatMap((id) => {
      const user = byId.get(id);
      return user ? [toCommunityMember(user)] : [];
    });
  }

  private assertNotSelf(viewerId: number, memberId: number) {
    if (viewerId === memberId) {
      throw new BadRequestException('Không thể thực hiện với chính mình');
    }
  }

  private async findMember(memberId: number) {
    const user = await this.usersRepo.findOne({
      where: { id: memberId, active: true },
      select: [...MEMBER_COLUMNS, 'bio', 'createdAt'],
    });
    if (!user) throw new NotFoundException('Thành viên không tồn tại');
    return user;
  }
}
