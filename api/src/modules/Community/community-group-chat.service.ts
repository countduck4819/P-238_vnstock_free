import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { In, LessThan, Repository } from 'typeorm';
import {
  CommunityGroupMemberRepository,
  CommunityGroupMessageRepository,
  GroupMemberStatus,
  UsersRepository,
} from 'src/shared';
import { ok } from 'src/shared/common/response';
import { AuthUser } from 'src/shared/decorator/current-user.decorator';
import { ServerEvent } from '../Realtime/realtime.events';
import { RealtimeService } from '../Realtime/realtime.service';
import { UsersEntities } from '../Users/users.entities';
import { CommunityAccessService, GroupRank } from './community-access.service';
import {
  CommunityMember,
  MEMBER_COLUMNS,
  toCommunityMember,
} from './community-member';
import { GetMessagesQueryDto } from './community.dto';
import {
  CommunityGroupMemberEntity,
  CommunityGroupMessageEntity,
} from './community.entities';

const DEFAULT_PAGE_SIZE = 30;
const MAX_GROUP_CHATS = 200;
/** Huy hiệu chỉ hiện "99+" nên không cần đếm quá số này. */
const MAX_UNREAD = 100;

interface GroupChatRow {
  id: number;
  name: string;
  isPrivate: boolean;
  onlyManagersChat: boolean;
  ownerId: number;
  role: CommunityGroupMemberEntity['role'];
  mutedUntil: Date | null;
  chatMuted: boolean;
  membersCount: number;
  unreadCount: number;
  lastMessageId: number | null;
  lastSenderId: number | null;
  lastSenderName: string | null;
  lastContent: string | null;
  lastMessageAt: Date | null;
}

/** Phòng chat của hội nhóm: mỗi nhóm một phòng, chỉ thành viên đọc và nhắn. */
@Injectable()
export class CommunityGroupChatService {
  constructor(
    @Inject(CommunityGroupMessageRepository)
    private readonly messageRepo: Repository<CommunityGroupMessageEntity>,
    @Inject(CommunityGroupMemberRepository)
    private readonly memberRepo: Repository<CommunityGroupMemberEntity>,
    @Inject(UsersRepository)
    private readonly usersRepo: Repository<UsersEntities>,
    private readonly realtime: RealtimeService,
    private readonly access: CommunityAccessService,
  ) {}

  /** Id các nhóm đang tham gia, để socket vào đúng phòng khi kết nối. */
  async joinedGroupIds(userId: number): Promise<number[]> {
    const rows: { groupId: number }[] = await this.memberRepo.query(
      `SELECT m."groupId" FROM community_group_members m
       JOIN community_groups g ON g.id = m."groupId" AND g."deletedAt" IS NULL
       WHERE m."userId" = $1 AND m.status = $2`,
      [userId, GroupMemberStatus.MEMBER],
    );
    return rows.map((row) => row.groupId);
  }

  async listChats(userId: number) {
    const rows: GroupChatRow[] = await this.memberRepo.query(
      `SELECT g.id, g.name, g."isPrivate", g."onlyManagersChat", g."ownerId",
              m.role, m."mutedUntil", m."chatMuted",
              (SELECT COUNT(*)::int FROM community_group_members c
               WHERE c."groupId" = g.id AND c.status = $2) AS "membersCount",
              (SELECT COUNT(*)::int FROM (
                 SELECT 1 FROM community_group_messages x
                 WHERE x."groupId" = g.id AND x.id > m."lastReadMessageId"
                   AND x."senderId" <> m."userId" AND x."deletedAt" IS NULL
                 LIMIT ${MAX_UNREAD}) unread) AS "unreadCount",
              last.id AS "lastMessageId", last."senderId" AS "lastSenderId",
              COALESCE(NULLIF(u."fullName", ''), u.username) AS "lastSenderName",
              last.content AS "lastContent", last."createdAt" AS "lastMessageAt"
       FROM community_group_members m
       JOIN community_groups g ON g.id = m."groupId" AND g."deletedAt" IS NULL
       LEFT JOIN LATERAL (
         SELECT id, "senderId", LEFT(content, 120) AS content, "createdAt"
         FROM community_group_messages
         WHERE "groupId" = g.id AND "deletedAt" IS NULL
         ORDER BY id DESC LIMIT 1) last ON true
       LEFT JOIN users u ON u.id = last."senderId"
       WHERE m."userId" = $1 AND m.status = $2
       ORDER BY COALESCE(last."createdAt", m."createdAt") DESC
       LIMIT ${MAX_GROUP_CHATS}`,
      [userId, GroupMemberStatus.MEMBER],
    );
    return ok(
      'Danh sách chat nhóm',
      rows.map((row) => {
        const rank = this.access.rankOf(row as any, {
          userId,
          status: GroupMemberStatus.MEMBER,
          role: row.role,
        });
        return {
          id: row.id,
          name: row.name,
          isPrivate: row.isPrivate,
          onlyManagersChat: row.onlyManagersChat,
          membersCount: row.membersCount,
          canModerate: rank >= GroupRank.MODERATOR,
          mutedUntil: row.mutedUntil,
          chatMuted: row.chatMuted,
          unreadCount: row.unreadCount,
          lastMessage: row.lastMessageId
            ? {
                id: row.lastMessageId,
                senderId: row.lastSenderId,
                senderName: row.lastSenderName,
                content: row.lastContent,
                createdAt: row.lastMessageAt,
              }
            : null,
        };
      }),
    );
  }

  async getMessages(
    userId: number,
    groupId: number,
    query: GetMessagesQueryDto,
  ) {
    await this.assertMember(groupId, userId);
    const limit = query.limit ?? DEFAULT_PAGE_SIZE;
    const rows = await this.messageRepo.find({
      where: {
        groupId,
        ...(query.beforeId ? { id: LessThan(query.beforeId) } : {}),
      },
      order: { id: 'DESC' },
      take: limit + 1,
    });
    const page = rows.slice(0, limit).reverse();
    const senders = await this.loadSenders(page.map((row) => row.senderId));
    return ok('Tin nhắn trong nhóm', {
      messages: page.map((row) => this.toView(row, senders.get(row.senderId))),
      hasMore: rows.length > limit,
    });
  }

  async send(userId: number, groupId: number, content: string) {
    const text = content?.trim();
    if (!text) throw new BadRequestException('Tin nhắn không được để trống');
    if (text.length > 2000) {
      throw new BadRequestException('Tin nhắn tối đa 2000 ký tự');
    }
    const { group, member } = await this.access.assertCanPostInGroup(
      groupId,
      userId,
    );
    if (
      group.onlyManagersChat &&
      this.access.rankOf(group, member) < GroupRank.MODERATOR
    ) {
      throw new ForbiddenException('Nhóm này chỉ cho quản trị nhóm nhắn tin');
    }

    const saved = await this.messageRepo.save(
      this.messageRepo.create({
        groupId,
        senderId: userId,
        content: text,
        createdBy: userId,
      }),
    );
    const senders = await this.loadSenders([userId]);
    const view = this.toView(saved, senders.get(userId));
    this.realtime.emitToGroup(groupId, ServerEvent.GROUP_MESSAGE_NEW, view);
    return ok('Đã gửi tin nhắn', view);
  }

  /** Người gửi thu hồi tin của mình; quản trị nhóm gỡ tin của người bậc dưới. */
  async remove(groupId: number, messageId: number, viewer: AuthUser) {
    const message = await this.messageRepo.findOneBy({
      id: messageId,
      groupId,
    });
    if (!message) throw new NotFoundException('Tin nhắn không tồn tại');
    const group = await this.access.findGroup(groupId);
    if (message.senderId === viewer.id) {
      await this.assertMember(groupId, viewer.id);
    } else {
      const sender = await this.access.findMembership(
        groupId,
        message.senderId,
      );
      const rank = await this.access.viewerRank(group, viewer);
      if (
        rank < GroupRank.MODERATOR ||
        rank <= this.access.rankOf(group, sender)
      ) {
        throw new ForbiddenException('Bạn không có quyền xóa tin nhắn này');
      }
    }
    await this.messageRepo.update(messageId, { deletedBy: viewer.id });
    await this.messageRepo.softDelete(messageId);
    const payload = { groupId, messageId };
    this.realtime.emitToGroup(
      groupId,
      ServerEvent.GROUP_MESSAGE_DELETED,
      payload,
    );
    return ok('Đã xóa tin nhắn', payload);
  }

  async markRead(userId: number, groupId: number, messageId: number) {
    // Chỉ tiến, không lùi, và không vượt quá tin nhắn thật có trong nhóm.
    const [rows]: [{ lastReadMessageId: number }[], number] =
      await this.memberRepo.query(
        `UPDATE community_group_members m
         SET "lastReadMessageId" = GREATEST(m."lastReadMessageId", COALESCE((
           SELECT MAX(id) FROM community_group_messages
           WHERE "groupId" = $1 AND id <= $3), 0))
         WHERE m."groupId" = $1 AND m."userId" = $2 AND m.status = $4
         RETURNING m."lastReadMessageId"`,
        [groupId, userId, messageId, GroupMemberStatus.MEMBER],
      );
    if (rows.length === 0) {
      throw new ForbiddenException('Bạn không ở trong nhóm này');
    }
    const payload = { groupId, messageId: rows[0].lastReadMessageId };
    // Các tab khác của chính người đọc cũng hết báo chưa đọc.
    this.realtime.emitToUsers([userId], ServerEvent.GROUP_READ, payload);
    return ok('Đã đánh dấu đã đọc', payload);
  }

  async setChatMuted(userId: number, groupId: number, muted: boolean) {
    await this.assertMember(groupId, userId);
    await this.memberRepo.update({ groupId, userId }, { chatMuted: muted });
    return ok(muted ? 'Đã tắt báo tin nhắn nhóm' : 'Đã bật báo tin nhắn nhóm', {
      muted,
    });
  }

  private async assertMember(groupId: number, userId: number) {
    await this.access.findGroup(groupId);
    if (!(await this.access.isGroupMember(groupId, userId))) {
      throw new ForbiddenException('Chỉ thành viên mới xem được chat nhóm');
    }
  }

  private async loadSenders(ids: number[]) {
    const uniqueIds = [...new Set(ids)];
    if (uniqueIds.length === 0) return new Map<number, CommunityMember>();
    const users = await this.usersRepo.find({
      where: { id: In(uniqueIds) },
      select: MEMBER_COLUMNS,
    });
    return new Map(users.map((user) => [user.id, toCommunityMember(user)]));
  }

  private toView(
    message: CommunityGroupMessageEntity,
    sender?: CommunityMember,
  ) {
    return {
      id: message.id,
      groupId: message.groupId,
      senderId: message.senderId,
      senderName: sender?.name ?? 'Tài khoản đã xóa',
      senderAvatar: sender?.avatar ?? null,
      content: message.content,
      createdAt: message.createdAt,
    };
  }
}
