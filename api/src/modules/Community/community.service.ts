import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { In, Repository, SelectQueryBuilder } from 'typeorm';
import {
  CommunityCommentLikeRepository,
  CommunityCommentRepository,
  CommunityLikeRepository,
  CommunityPostKind,
  CommunityPostRepository,
  CommunitySaveRepository,
  MarketServiceToken,
  NotificationsServiceToken,
  NotificationType,
  StocksRepository,
  UsersRepository,
} from 'src/shared';
import { ok } from 'src/shared/common/response';
import { AuthUser } from 'src/shared/decorator/current-user.decorator';
import { MarketService } from '../Market/market.service';
import { INDEX_SYMBOLS } from '../Market/market.types';
import { NotificationsService } from '../Notifications/notifications.service';
import { StockEntity } from '../Stocks/stocks.entities';
import { UsersEntities } from '../Users/users.entities';
import { CommunityAccessService, isAdmin } from './community-access.service';
import {
  CommunityMember,
  MEMBER_COLUMNS,
  toCommunityMember,
} from './community-member';
import { CommunityRealtimeService } from './community-realtime.service';
import {
  CreateCommunityCommentDto,
  CreateCommunityPostDto,
  GetCommunityPostsQueryDto,
  UpdateCommunityPostDto,
} from './community.dto';
import {
  CommunityBlockEntity,
  CommunityCommentEntity,
  CommunityCommentLikeEntity,
  CommunityFollowEntity,
  CommunityGroupEntity,
  CommunityLikeEntity,
  CommunityPostEntity,
  CommunitySaveEntity,
} from './community.entities';
import { ServerEvent } from './community.events';
import { extractSymbols } from './post-tokens';

const POPULAR_WINDOW_DAYS = 7;
const TRENDING_LIMIT = 8;

/** Người viết hiện tại (tên, ảnh mới nhất); bài cũ không có userId giữ tên đã lưu. */
type Authors = Map<number, CommunityMember>;

const authorOf = (
  item: CommunityPostEntity | CommunityCommentEntity,
  authors: Authors,
) => {
  const member = item.userId ? authors.get(item.userId) : undefined;
  return {
    userId: item.userId ?? null,
    authorName: member?.name ?? item.authorName,
    authorAvatar: member ? member.avatar : (item.authorAvatar ?? null),
    authorBadge: member?.badge ?? 'Thành viên',
  };
};

@Injectable()
export class CommunityService implements OnModuleInit {
  private readonly logger = new Logger(CommunityService.name);

  constructor(
    @Inject(CommunityPostRepository)
    private readonly postRepo: Repository<CommunityPostEntity>,
    @Inject(CommunityCommentRepository)
    private readonly commentRepo: Repository<CommunityCommentEntity>,
    @Inject(CommunityLikeRepository)
    private readonly likeRepo: Repository<CommunityLikeEntity>,
    @Inject(CommunityCommentLikeRepository)
    private readonly commentLikeRepo: Repository<CommunityCommentLikeEntity>,
    @Inject(CommunitySaveRepository)
    private readonly saveRepo: Repository<CommunitySaveEntity>,
    @Inject(UsersRepository)
    private readonly usersRepo: Repository<UsersEntities>,
    @Inject(StocksRepository)
    private readonly stockRepo: Repository<StockEntity>,
    @Inject(MarketServiceToken)
    private readonly market: MarketService,
    @Inject(NotificationsServiceToken)
    private readonly notifications: NotificationsService,
    private readonly realtime: CommunityRealtimeService,
    private readonly access: CommunityAccessService,
  ) {}

  /** Bài đăng trước khi có cột `symbols` chỉ lưu một mã trong `symbol`. */
  async onModuleInit() {
    try {
      await this.postRepo.query(
        `UPDATE community_posts SET symbols = ARRAY[symbol]
         WHERE symbol IS NOT NULL AND symbols = '{}'`,
      );
    } catch (error) {
      this.logger.error(
        `Bổ sung mã cho bài cũ lỗi: ${(error as Error).message}`,
      );
    }
  }

  // ---- Bài đăng -----------------------------------------------------------

  async getPosts(query: GetCommunityPostsQueryDto, viewer?: AuthUser) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const feed = query.feed ?? 'latest';
    const needsLogin = ['following', 'watchlist', 'saved'].includes(feed);
    if (needsLogin && !viewer) {
      return ok('Danh sách bài viết', { posts: [], total: 0, page, limit });
    }
    if (query.groupId) {
      await this.access.assertCanReadGroup(query.groupId, viewer);
    }

    const qb = this.visiblePosts(viewer);
    // Bài trong nhóm chỉ hiện ở trang nhóm, trừ danh sách bài tự mình lưu.
    if (query.groupId) {
      qb.andWhere('post.groupId = :groupId', { groupId: query.groupId });
    } else if (feed !== 'saved') {
      qb.andWhere('post.groupId IS NULL');
    }
    this.applyFeed(qb, feed, viewer);

    if (query.kind) qb.andWhere('post.kind = :kind', { kind: query.kind });
    if (query.symbol) {
      qb.andWhere(':symbol = ANY(post.symbols)', {
        symbol: query.symbol.trim().toUpperCase(),
      });
    }
    if (query.authorId) {
      qb.andWhere('post.userId = :authorId', { authorId: query.authorId });
    }
    const keyword = query.keyword?.trim().toLowerCase();
    if (keyword) {
      qb.andWhere(
        '(LOWER(post.title) LIKE :kw OR LOWER(post.content) LIKE :kw)',
        { kw: `%${keyword.replace(/[\\%_]/g, '\\$&')}%` },
      );
    }

    const [posts, total] = await qb
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return ok('Danh sách bài viết', {
      posts: await this.toPostViews(posts, viewer),
      total,
      page,
      limit,
    });
  }

  async getPost(postId: number, viewer?: AuthUser) {
    const post = await this.findReadablePost(postId, viewer);
    const [view] = await this.toPostViews([post], viewer);
    return ok('Chi tiết bài viết', view);
  }

  async createPost(dto: CreateCommunityPostDto, authUser: AuthUser) {
    const kind = dto.kind ?? CommunityPostKind.DISCUSSION;
    this.assertTitle(kind, dto.title);
    if (dto.groupId) {
      await this.access.assertCanPostInGroup(dto.groupId, authUser.id);
    }
    const author = toCommunityMember(await this.findMember(authUser.id));
    const symbols = await this.resolveSymbols(dto);

    const saved = await this.postRepo.save(
      this.postRepo.create({
        kind,
        groupId: dto.groupId ?? null,
        userId: author.id,
        authorName: author.name,
        authorAvatar: author.avatar ?? undefined,
        authorRole: author.role,
        authorBadge: author.badge,
        title: dto.title,
        content: dto.content,
        symbol: symbols[0],
        symbols,
        stance: dto.stance ?? 'ANALYSIS',
        targetPrice: dto.targetPrice,
        stopLossPrice: dto.stopLossPrice,
        imageUrl: dto.imageUrl,
        createdBy: author.id,
      }),
    );

    // Bài trong nhóm không phát ra kênh chung vì khách cũng nghe được kênh đó.
    if (!saved.groupId) {
      this.realtime.broadcast(ServerEvent.POST_CREATED, {
        id: String(saved.id),
        kind: saved.kind,
        userId: saved.userId,
        symbols: saved.symbols,
      });
    }
    const [view] = await this.toPostViews([saved], authUser);
    return ok('Đăng bài viết thành công', view);
  }

  async updatePost(
    postId: number,
    dto: UpdateCommunityPostDto,
    authUser: AuthUser,
  ) {
    const post = await this.findReadablePost(postId, authUser);
    if (post.userId !== authUser.id) {
      throw new ForbiddenException('Bạn chỉ sửa được bài của mình');
    }
    this.assertTitle(post.kind, dto.title);
    const symbols = await this.resolveSymbols(dto);
    await this.postRepo.update(postId, {
      title: dto.title ?? (null as any),
      content: dto.content,
      symbol: symbols[0] ?? (null as any),
      symbols,
      stance: dto.stance ?? 'ANALYSIS',
      targetPrice: dto.targetPrice ?? (null as any),
      stopLossPrice: dto.stopLossPrice ?? (null as any),
      imageUrl: dto.imageUrl ?? (null as any),
      editedAt: new Date(),
      modifiedBy: authUser.id,
    });
    return this.getPost(postId, authUser);
  }

  async deletePost(postId: number, authUser: AuthUser) {
    const post = await this.findPost(postId);
    // Chủ nhóm cũng được gỡ bài trong nhóm của mình.
    const group = post.groupId
      ? await this.access.findGroup(post.groupId).catch(() => null)
      : null;
    if (group?.ownerId !== authUser.id) {
      this.assertCanModify(post.userId, authUser, 'bài viết');
    }
    await this.postRepo.update(postId, { deletedBy: authUser.id });
    await this.postRepo.softDelete(postId);
    if (!post.groupId) {
      this.realtime.broadcast(ServerEvent.POST_DELETED, {
        postId: String(postId),
      });
    }
    return ok('Đã xóa bài viết', null);
  }

  async toggleLike(postId: number, authUser: AuthUser) {
    const post = await this.findReadablePost(postId, authUser);
    const isLiked = await this.toggleRow(
      this.likeRepo,
      { postId, userId: authUser.id },
      (step) => this.postRepo.increment({ id: postId }, 'likesCount', step),
    );
    const { likesCount } = await this.findPost(postId);

    if (!post.groupId) {
      this.realtime.broadcast(ServerEvent.POST_LIKES, {
        postId: String(postId),
        likesCount,
      });
    }
    if (isLiked) {
      await this.notify(post.userId, authUser.id, {
        type: NotificationType.LIKE,
        title: (name) => `${name} đã thích bài viết của bạn`,
        body: post.title || post.content,
        postId,
      });
    }
    return ok(isLiked ? 'Đã thích bài viết' : 'Đã bỏ thích bài viết', {
      isLiked,
      likesCount,
    });
  }

  async toggleSave(postId: number, authUser: AuthUser) {
    await this.findReadablePost(postId, authUser);
    const isSaved = await this.toggleRow(this.saveRepo, {
      postId,
      userId: authUser.id,
    });
    return ok(isSaved ? 'Đã lưu bài viết' : 'Đã bỏ lưu bài viết', { isSaved });
  }

  /** Mã được nhắc nhiều nhất trong tuần, kèm tỷ lệ bài Tích cực/Tiêu cực. */
  async trendingSymbols() {
    const rows: {
      symbol: string;
      posts: number;
      positive: number;
      negative: number;
    }[] = await this.postRepo.query(
      `SELECT s.symbol,
              COUNT(*)::int AS posts,
              COUNT(*) FILTER (WHERE p.stance = 'BUY')::int AS positive,
              COUNT(*) FILTER (WHERE p.stance = 'SELL')::int AS negative
       FROM community_posts p CROSS JOIN LATERAL unnest(p.symbols) AS s(symbol)
       WHERE p."deletedAt" IS NULL AND p.active AND p."groupId" IS NULL
         AND p."createdAt" >= $1
       GROUP BY s.symbol
       ORDER BY posts DESC, s.symbol
       LIMIT $2`,
      [this.daysAgo(POPULAR_WINDOW_DAYS), TRENDING_LIMIT],
    );
    const quotes = await this.market.getQuotesFor(rows.map((r) => r.symbol));
    return ok(
      'Mã được thảo luận nhiều',
      rows.map((row) => {
        const quote = quotes.get(row.symbol);
        return {
          ...row,
          name: this.market.stockName(row.symbol).name,
          price: quote?.price ?? null,
          change: quote?.change ?? null,
        };
      }),
    );
  }

  // ---- Bình luận ----------------------------------------------------------

  async getComments(postId: number, viewer?: AuthUser) {
    await this.findReadablePost(postId, viewer);
    const qb = this.commentRepo
      .createQueryBuilder('comment')
      .where('comment.postId = :postId', { postId })
      .andWhere('comment.active = true')
      .orderBy('comment.id', 'ASC')
      .take(500);
    this.hideBlocked(qb, 'comment', viewer);
    const comments = await qb.getMany();

    const [authors, liked] = await Promise.all([
      this.loadAuthors(comments),
      this.likedCommentIds(
        comments.map((comment) => comment.id),
        viewer,
      ),
    ]);
    return ok(
      'Danh sách bình luận',
      comments.map((comment) =>
        this.toCommentView(comment, authors, liked.has(comment.id)),
      ),
    );
  }

  async addComment(
    postId: number,
    dto: CreateCommunityCommentDto,
    authUser: AuthUser,
  ) {
    const post = await this.findReadablePost(postId, authUser);
    if (post.groupId) {
      await this.access.assertCanPostInGroup(post.groupId, authUser.id);
    }
    const replied = dto.parentId
      ? await this.findComment(dto.parentId)
      : undefined;
    if (replied && replied.postId !== postId) {
      throw new BadRequestException('Bình luận không thuộc bài viết này');
    }
    await this.access.assertNotBlocked(authUser.id, replied?.userId);
    const author = toCommunityMember(await this.findMember(authUser.id));

    const saved = await this.commentRepo.save(
      this.commentRepo.create({
        postId,
        // Chỉ lồng một cấp: trả lời một câu trả lời vẫn nằm dưới bình luận gốc.
        parentId: replied ? (replied.parentId ?? replied.id) : null,
        userId: author.id,
        authorName: author.name,
        authorAvatar: author.avatar ?? undefined,
        content: dto.content,
        createdBy: author.id,
      }),
    );
    await this.postRepo.increment({ id: postId }, 'commentsCount', 1);
    const { commentsCount } = await this.findPost(postId);

    const view = {
      ...this.toCommentView(saved, new Map([[author.id, author]]), false),
      commentsCount,
    };
    if (!post.groupId) {
      this.realtime.broadcast(ServerEvent.COMMENT_CREATED, view);
    }

    if (replied) {
      await this.notify(replied.userId, authUser.id, {
        type: NotificationType.REPLY,
        title: (name) => `${name} đã trả lời bình luận của bạn`,
        body: dto.content,
        postId,
      });
    }
    // Người vừa được báo "trả lời" không cần nhận thêm báo "bình luận".
    if (post.userId !== replied?.userId) {
      await this.notify(post.userId, authUser.id, {
        type: NotificationType.COMMENT,
        title: (name) => `${name} đã bình luận bài viết của bạn`,
        body: dto.content,
        postId,
      });
    }
    return ok('Đã gửi bình luận', view);
  }

  async toggleCommentLike(commentId: number, authUser: AuthUser) {
    const comment = await this.findComment(commentId);
    await this.findReadablePost(comment.postId, authUser);
    await this.access.assertNotBlocked(authUser.id, comment.userId);
    const isLiked = await this.toggleRow(
      this.commentLikeRepo,
      { commentId, userId: authUser.id },
      (step) =>
        this.commentRepo.increment({ id: commentId }, 'likesCount', step),
    );
    const { likesCount } = await this.findComment(commentId);
    return ok(isLiked ? 'Đã thích bình luận' : 'Đã bỏ thích bình luận', {
      isLiked,
      likesCount,
    });
  }

  async deleteComment(commentId: number, authUser: AuthUser) {
    const comment = await this.findComment(commentId);
    this.assertCanModify(comment.userId, authUser, 'bình luận');

    // Xóa bình luận gốc thì các câu trả lời bên dưới cũng không còn ngữ cảnh.
    const result = await this.commentRepo.softDelete([
      commentId,
      ...(
        await this.commentRepo.find({
          where: { parentId: commentId },
          select: { id: true },
        })
      ).map((reply) => reply.id),
    ]);
    await this.postRepo
      .createQueryBuilder()
      .update()
      .set({ commentsCount: () => 'GREATEST("commentsCount" - :removed, 0)' })
      .where('id = :postId', {
        postId: comment.postId,
        removed: result.affected ?? 1,
      })
      .execute();
    const post = await this.postRepo.findOneBy({ id: comment.postId });
    const payload = {
      postId: String(comment.postId),
      commentId: String(commentId),
      commentsCount: post?.commentsCount ?? 0,
    };
    if (post && !post.groupId) {
      this.realtime.broadcast(ServerEvent.COMMENT_DELETED, payload);
    }
    return ok('Đã xóa bình luận', payload);
  }

  async findReadablePost(postId: number, viewer?: AuthUser) {
    const post = await this.findPost(postId);
    await this.access.assertCanReadPost(post, viewer);
    return post;
  }

  async findComment(commentId: number) {
    const comment = await this.commentRepo.findOneBy({ id: commentId });
    if (!comment) throw new NotFoundException('Bình luận không tồn tại');
    return comment;
  }

  // ---- Nội bộ -------------------------------------------------------------

  private visiblePosts(viewer?: AuthUser) {
    const qb = this.postRepo
      .createQueryBuilder('post')
      .where('post.active = true');
    this.hideBlocked(qb, 'post', viewer);
    return qb;
  }

  /** Ẩn nội dung của người mình chặn và người đã chặn mình. */
  private hideBlocked(
    qb: SelectQueryBuilder<any>,
    alias: 'post' | 'comment',
    viewer?: AuthUser,
  ) {
    if (!viewer || isAdmin(viewer)) return;
    const blocked = qb
      .subQuery()
      .select('1')
      .from(CommunityBlockEntity, 'block')
      .where(
        `(block.blockerId = :viewerId AND block.blockedId = ${alias}.userId)
         OR (block.blockedId = :viewerId AND block.blockerId = ${alias}.userId)`,
      )
      .getQuery();
    qb.andWhere(`NOT EXISTS ${blocked}`, { viewerId: viewer.id });
  }

  private applyFeed(
    qb: SelectQueryBuilder<CommunityPostEntity>,
    feed: NonNullable<GetCommunityPostsQueryDto['feed']>,
    viewer?: AuthUser,
  ) {
    if (feed === 'popular') {
      qb.andWhere('post.createdAt >= :since', {
        since: this.daysAgo(POPULAR_WINDOW_DAYS),
      })
        .addSelect('post.likesCount + 2 * post.commentsCount', 'popularity')
        .orderBy('popularity', 'DESC')
        .addOrderBy('post.id', 'DESC');
      return;
    }
    qb.orderBy('post.id', 'DESC');
    if (!viewer) return;

    const params = { feedUserId: viewer.id };
    if (feed === 'following') {
      const following = qb
        .subQuery()
        .select('follow.followingId')
        .from(CommunityFollowEntity, 'follow')
        .where('follow.followerId = :feedUserId')
        .getQuery();
      qb.andWhere(`post.userId IN ${following}`, params);
    } else if (feed === 'watchlist') {
      const watchlist = qb
        .subQuery()
        .select('member.watchList')
        .from(UsersEntities, 'member')
        .where('member.id = :feedUserId')
        .getQuery();
      // jsonb_exists_any là dạng hàm của toán tử ?|, tránh nhầm với tham số ?.
      qb.andWhere(
        `jsonb_exists_any(${watchlist}, post.symbols::text[])`,
        params,
      );
    } else if (feed === 'saved') {
      const saved = qb
        .subQuery()
        .select('save.postId')
        .from(CommunitySaveEntity, 'save')
        .where('save.userId = :feedUserId')
        .getQuery();
      qb.andWhere(`post.id IN ${saved}`, params);
      // Nhóm đã xóa, hoặc nhóm kín mà mình đã rời, thì không xem được nữa.
      qb.andWhere(
        `(post.groupId IS NULL OR EXISTS (
          SELECT 1 FROM community_groups g
          WHERE g.id = post.groupId AND g."deletedAt" IS NULL
            AND (NOT g."isPrivate" OR EXISTS (
              SELECT 1 FROM community_group_members m
              WHERE m."groupId" = g.id AND m."userId" = :feedUserId
                AND m.status = 'MEMBER'))))`,
      );
    }
  }

  private assertTitle(kind: CommunityPostKind, title?: string) {
    if (kind === CommunityPostKind.ARTICLE && !title) {
      throw new BadRequestException('Bài viết cần có tiêu đề');
    }
  }

  /** Mã trong tiêu đề, nội dung và ô gắn mã; bỏ mã không có trên sàn. */
  private async resolveSymbols(dto: UpdateCommunityPostDto) {
    const symbols = extractSymbols(
      dto.symbol && `$${dto.symbol}`,
      dto.title,
      dto.content,
    );
    if (symbols.length === 0) return [];
    const listed = await this.stockRepo.find({
      where: { code: In(symbols) },
      select: { id: true, code: true },
    });
    const known = new Set([
      ...INDEX_SYMBOLS,
      ...listed.map((stock) => stock.code.toUpperCase()),
    ]);
    return symbols.filter((symbol) => known.has(symbol));
  }

  /**
   * Bật/tắt một dòng thích hoặc lưu. Bộ đếm chỉ đổi khi dòng thật sự được thêm
   * hay xóa, nên bấm liên tục hoặc mở nhiều tab không làm sai số.
   */
  private async toggleRow(
    repo: Repository<any>,
    row: Record<string, number>,
    count?: (step: 1 | -1) => Promise<unknown>,
  ): Promise<boolean> {
    const removed = await repo.delete(row);
    if (removed.affected) {
      await count?.(-1);
      return false;
    }
    const inserted = await repo
      .createQueryBuilder()
      .insert()
      .values(row)
      .orIgnore()
      .returning('id')
      .execute();
    if ((inserted.raw as unknown[]).length > 0) await count?.(1);
    return true;
  }

  private async toPostViews(posts: CommunityPostEntity[], viewer?: AuthUser) {
    if (posts.length === 0) return [];
    const ids = posts.map((post) => post.id);
    const groupIds = [
      ...new Set(posts.flatMap((post) => (post.groupId ? [post.groupId] : []))),
    ];
    const [authors, liked, saved, groups] = await Promise.all([
      this.loadAuthors(posts),
      this.viewerPostIds(this.likeRepo, ids, viewer),
      this.viewerPostIds(this.saveRepo, ids, viewer),
      groupIds.length
        ? this.postRepo.manager.find(CommunityGroupEntity, {
            where: { id: In(groupIds) },
            select: { id: true, name: true },
          })
        : Promise.resolve<CommunityGroupEntity[]>([]),
    ]);
    const groupNames = new Map(groups.map((group) => [group.id, group.name]));

    return posts.map((post) => ({
      id: String(post.id),
      kind: post.kind,
      ...authorOf(post, authors),
      groupId: post.groupId ?? null,
      groupName: post.groupId ? (groupNames.get(post.groupId) ?? null) : null,
      title: post.title ?? null,
      content: post.content,
      symbol: post.symbol ?? null,
      symbols: post.symbols,
      stance: post.stance,
      targetPrice: post.targetPrice ?? null,
      stopLossPrice: post.stopLossPrice ?? null,
      imageUrl: post.imageUrl ?? null,
      likes: post.likesCount,
      commentsCount: post.commentsCount,
      createdAt: post.createdAt,
      editedAt: post.editedAt ?? null,
      isLiked: liked.has(post.id),
      isSaved: saved.has(post.id),
    }));
  }

  private toCommentView(
    comment: CommunityCommentEntity,
    authors: Authors,
    isLiked: boolean,
  ) {
    return {
      id: String(comment.id),
      postId: String(comment.postId),
      parentId: comment.parentId ? String(comment.parentId) : null,
      ...authorOf(comment, authors),
      content: comment.content,
      likes: comment.likesCount,
      isLiked,
      createdAt: comment.createdAt,
    };
  }

  private async loadAuthors(
    items: (CommunityPostEntity | CommunityCommentEntity)[],
  ): Promise<Authors> {
    const ids = [
      ...new Set(items.flatMap((item) => (item.userId ? [item.userId] : []))),
    ];
    if (ids.length === 0) return new Map();
    const users = await this.usersRepo.find({
      where: { id: In(ids) },
      select: MEMBER_COLUMNS,
    });
    return new Map(users.map((user) => [user.id, toCommunityMember(user)]));
  }

  private async viewerPostIds(
    repo: Repository<CommunityLikeEntity | CommunitySaveEntity>,
    postIds: number[],
    viewer?: AuthUser,
  ): Promise<Set<number>> {
    if (!viewer) return new Set();
    const rows = await repo.find({
      where: { postId: In(postIds), userId: viewer.id },
      select: { id: true, postId: true },
    });
    return new Set(rows.map((row) => row.postId));
  }

  private async likedCommentIds(commentIds: number[], viewer?: AuthUser) {
    if (!viewer || commentIds.length === 0) return new Set<number>();
    const rows = await this.commentLikeRepo.find({
      where: { commentId: In(commentIds), userId: viewer.id },
      select: { id: true, commentId: true },
    });
    return new Set(rows.map((row) => row.commentId));
  }

  /** Báo cho chủ nội dung; không tự báo cho chính mình. */
  private async notify(
    recipientId: number | null | undefined,
    actorId: number,
    message: {
      type: NotificationType;
      title: (actorName: string) => string;
      body: string;
      postId: number;
    },
  ) {
    if (!recipientId || recipientId === actorId) return;
    const actor = toCommunityMember(await this.findMember(actorId));
    const link = `/cong-dong/bai-viet/${message.postId}`;
    await this.notifications.createOnce({
      userId: recipientId,
      type: message.type,
      title: message.title(actor.name).slice(0, 255),
      body: message.body.slice(0, 200),
      link,
    });
  }

  private async findPost(postId: number) {
    const post = await this.postRepo.findOneBy({ id: postId });
    if (!post) throw new NotFoundException('Bài viết không tồn tại');
    return post;
  }

  private async findMember(userId: number) {
    const user = await this.usersRepo.findOne({
      where: { id: userId },
      select: MEMBER_COLUMNS,
    });
    if (!user) throw new NotFoundException('Tài khoản không tồn tại');
    return user;
  }

  /** Chỉ tác giả hoặc quản trị viên được xóa. */
  private assertCanModify(
    ownerId: number | null | undefined,
    authUser: AuthUser,
    what: string,
  ) {
    const isOwner = ownerId != null && ownerId === authUser.id;
    if (!isOwner && !isAdmin(authUser)) {
      throw new ForbiddenException(`Bạn không có quyền xóa ${what} này`);
    }
  }

  private daysAgo(days: number) {
    return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  }
}
