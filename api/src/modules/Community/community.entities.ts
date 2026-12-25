import { Column, Entity, Index } from 'typeorm';
import { CommunityPostKind, GroupMemberStatus, GroupRole } from 'src/shared';
import { BaseEntities } from '../Base/base.entities';

@Entity('community_posts')
@Index(['createdAt'])
@Index(['userId', 'id'])
// Chỉ mục GIN mà TypeORM không khai báo được, tạo trong CommunityService.
@Index('idx_community_posts_symbols', { synchronize: false })
@Index('idx_community_posts_search', { synchronize: false })
export class CommunityPostEntity extends BaseEntities {
  @Column({ type: 'int', nullable: true })
  @Index()
  userId?: number;

  @Column({ type: 'varchar', length: 255 })
  authorName: string;

  @Column({ type: 'text', nullable: true })
  authorAvatar?: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  authorRole?: string;

  @Column({ type: 'varchar', length: 50, default: 'Thành viên' })
  authorBadge: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  title?: string;

  @Column({ type: 'text' })
  content: string;

  @Column({ type: 'varchar', length: 20, nullable: true })
  @Index()
  symbol?: string;

  /** Mọi mã được nhắc trong bài; `symbol` là mã đầu tiên. */
  @Column({ type: 'varchar', array: true, default: () => "'{}'" })
  symbols: string[];

  @Column({
    type: 'enum',
    enum: CommunityPostKind,
    default: CommunityPostKind.DISCUSSION,
  })
  @Index()
  kind: CommunityPostKind;

  /** Bài thuộc hội nhóm; null là bài công khai trên bảng tin chung. */
  @Column({ type: 'int', nullable: true })
  @Index()
  groupId?: number | null;

  @Column({ type: 'timestamptz', nullable: true })
  editedAt?: Date | null;

  /** BUY = Tích cực, SELL = Tiêu cực, HOLD/ANALYSIS = không gắn nhãn. */
  @Column({ type: 'varchar', length: 20, default: 'ANALYSIS' })
  stance: string;

  @Column({ type: 'float', nullable: true })
  targetPrice?: number;

  @Column({ type: 'float', nullable: true })
  stopLossPrice?: number;

  @Column({ type: 'varchar', length: 50, default: 'hot' })
  @Index()
  category: string; // 'hot' | 'signal' | 'technical' | 'fundamental' | 'qa'

  @Column({ type: 'varchar', length: 100, nullable: true })
  sector?: string;

  @Column({ type: 'text', nullable: true })
  imageUrl?: string;

  @Column({ type: 'int', default: 0 })
  likesCount: number;

  @Column({ type: 'int', default: 0 })
  commentsCount: number;

  @Column({ type: 'int', default: 0 })
  viewsCount: number;
}

@Entity('community_comments')
export class CommunityCommentEntity extends BaseEntities {
  @Column({ type: 'int' })
  @Index()
  postId: number;

  /** Bình luận gốc khi đây là một câu trả lời (chỉ một cấp). */
  @Column({ type: 'int', nullable: true })
  @Index()
  parentId?: number | null;

  @Column({ type: 'int', nullable: true })
  userId?: number;

  @Column({ type: 'varchar', length: 255 })
  authorName: string;

  @Column({ type: 'text', nullable: true })
  authorAvatar?: string;

  @Column({ type: 'text' })
  content: string;

  @Column({ type: 'int', default: 0 })
  likesCount: number;
}

@Entity('community_likes')
@Index(['postId', 'userId'], { unique: true })
export class CommunityLikeEntity extends BaseEntities {
  @Column({ type: 'int' })
  postId: number;

  @Column({ type: 'int' })
  userId: number;
}

@Entity('community_saves')
@Index(['postId', 'userId'], { unique: true })
export class CommunitySaveEntity extends BaseEntities {
  @Column({ type: 'int' })
  postId: number;

  @Column({ type: 'int' })
  userId: number;
}

/**
 * One-to-one conversation between two members. The pair is stored in a
 * canonical order (`userLowId < userHighId`) so each pair has exactly one row.
 */
@Entity('community_conversations')
@Index(['userLowId', 'userHighId'], { unique: true })
export class CommunityConversationEntity extends BaseEntities {
  @Column({ type: 'int' })
  @Index()
  userLowId: number;

  @Column({ type: 'int' })
  @Index()
  userHighId: number;

  @Column({ type: 'text', nullable: true })
  lastMessagePreview?: string | null;

  @Column({ type: 'int', nullable: true })
  lastSenderId?: number | null;

  @Column({ type: 'timestamp', precision: 6, nullable: true })
  @Index()
  lastMessageAt?: Date | null;
}

@Entity('community_messages')
@Index(['conversationId', 'id'])
export class CommunityMessageEntity extends BaseEntities {
  @Column({ type: 'int' })
  conversationId: number;

  @Column({ type: 'int' })
  senderId: number;

  @Column({ type: 'int' })
  @Index()
  recipientId: number;

  @Column({ type: 'text' })
  content: string;

  @Column({ type: 'timestamp', precision: 6, nullable: true })
  readAt?: Date | null;
}

@Entity('community_comment_likes')
@Index(['commentId', 'userId'], { unique: true })
export class CommunityCommentLikeEntity extends BaseEntities {
  @Column({ type: 'int' })
  commentId: number;

  @Column({ type: 'int' })
  userId: number;
}

@Entity('community_follows')
@Index(['followerId', 'followingId'], { unique: true })
export class CommunityFollowEntity extends BaseEntities {
  @Column({ type: 'int' })
  followerId: number;

  @Column({ type: 'int' })
  @Index()
  followingId: number;
}

@Entity('community_blocks')
@Index(['blockerId', 'blockedId'], { unique: true })
export class CommunityBlockEntity extends BaseEntities {
  @Column({ type: 'int' })
  blockerId: number;

  @Column({ type: 'int' })
  @Index()
  blockedId: number;
}

@Entity('community_groups')
export class CommunityGroupEntity extends BaseEntities {
  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'int' })
  @Index()
  ownerId: number;

  /** Nhóm kín: chủ nhóm duyệt thành viên, người ngoài không đọc được bài. */
  @Column({ type: 'boolean', default: false })
  isPrivate: boolean;

  /** Chỉ chủ nhóm và quản trị nhóm được nhắn trong phòng chat. */
  @Column({ type: 'boolean', default: false })
  onlyManagersChat: boolean;
}

@Entity('community_group_messages')
@Index(['groupId', 'id'])
export class CommunityGroupMessageEntity extends BaseEntities {
  @Column({ type: 'int' })
  groupId: number;

  @Column({ type: 'int' })
  senderId: number;

  @Column({ type: 'text' })
  content: string;
}

@Entity('community_group_members')
@Index(['groupId', 'userId'], { unique: true })
export class CommunityGroupMemberEntity extends BaseEntities {
  @Column({ type: 'int' })
  groupId: number;

  @Column({ type: 'int' })
  @Index()
  userId: number;

  @Column({ type: 'enum', enum: GroupMemberStatus })
  status: GroupMemberStatus;

  @Column({ type: 'enum', enum: GroupRole, default: GroupRole.MEMBER })
  role: GroupRole;

  /** Bị quản trị nhóm cấm nhắn tin và đăng bài tới thời điểm này. */
  @Column({ type: 'timestamptz', nullable: true })
  mutedUntil?: Date | null;

  @Column({ type: 'int', default: 0 })
  lastReadMessageId: number;

  /** Thành viên tự tắt báo tin nhắn mới của nhóm. */
  @Column({ type: 'boolean', default: false })
  chatMuted: boolean;
}

@Entity('community_polls')
export class CommunityPollEntity extends BaseEntities {
  /** null với khảo sát VN-Index do hệ thống tạo mỗi ngày. */
  @Column({ type: 'int', nullable: true })
  userId?: number | null;

  /** Khóa của khảo sát hệ thống, ví dụ VNINDEX:2026-12-25. */
  @Column({ type: 'varchar', length: 40, nullable: true, unique: true })
  systemKey?: string | null;

  @Column({ type: 'varchar', length: 300 })
  question: string;

  @Column({ type: 'jsonb' })
  options: string[];

  @Column({ type: 'timestamptz' })
  closesAt: Date;
}

@Entity('community_poll_votes')
@Index(['pollId', 'userId'], { unique: true })
export class CommunityPollVoteEntity extends BaseEntities {
  @Column({ type: 'int' })
  pollId: number;

  @Column({ type: 'int' })
  userId: number;

  @Column({ type: 'int' })
  optionIndex: number;
}

@Entity('community_reports')
@Index(['postId', 'commentId', 'reporterId'])
export class CommunityReportEntity extends BaseEntities {
  @Column({ type: 'int' })
  postId: number;

  @Column({ type: 'int', nullable: true })
  commentId?: number | null;

  @Column({ type: 'int' })
  reporterId: number;

  @Column({ type: 'varchar', length: 500 })
  reason: string;

  @Column({ type: 'timestamptz', nullable: true })
  @Index()
  resolvedAt?: Date | null;
}
