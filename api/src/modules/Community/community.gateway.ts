import {
  BadRequestException,
  HttpException,
  Inject,
  Logger,
} from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
} from '@nestjs/websockets';
import type { Namespace, Socket } from 'socket.io';
import { ALLOWED_ORIGINS, CommunityMessagesServiceToken } from 'src/shared';
import { RateLimiter } from 'src/shared/common/rate-limiter';
import { AuthUser } from 'src/shared/decorator/current-user.decorator';
import { SessionService } from '../Auth/session.service';
import { CommunityGroupChatService } from './community-group-chat.service';
import { CommunityMessagesService } from './community-messages.service';
import { RealtimeService } from '../Realtime/realtime.service';
import {
  ClientEvent,
  COMMUNITY_NAMESPACE,
  COMMUNITY_SOCKET_PATH,
  FEED_ROOM,
  groupRoom,
  postRoom,
  presenceRoom,
  ServerEvent,
  sessionRoom,
  userRoom,
} from '../Realtime/realtime.events';

type Ack<T> = { ok: true; data: T } | { ok: false; error: string };

type WatchKind = 'feed' | 'posts' | 'members';

interface SocketData {
  userId?: number;
  watched?: Partial<Record<WatchKind, Set<string>>>;
}

interface WatchRequest {
  feed?: boolean;
  postIds?: unknown[];
  memberIds?: unknown[];
}

const MAX_WATCHED = 200;

function toId(value: unknown): number {
  const id = Number(value);
  if (!Number.isInteger(id) || id < 1 || id > 2_147_483_647) {
    throw new BadRequestException('Dữ liệu gửi lên không hợp lệ');
  }
  return id;
}

const toIds = (values: unknown): number[] =>
  Array.isArray(values)
    ? [...new Set(values.slice(0, MAX_WATCHED).map(Number))].filter(
        (id) => Number.isInteger(id) && id > 0,
      )
    : [];

type CommunitySocket = Socket<any, any, any, SocketData>;

/**
 * Realtime channel for the community: authenticated with the same JWT as the
 * REST API. Each socket joins a private `user:<id>` room so direct messages
 * reach every tab of the recipient, plus one room per joined group. Feed, post
 * and presence rooms are joined on demand through `watch`.
 */
@WebSocketGateway({
  namespace: COMMUNITY_NAMESPACE,
  path: COMMUNITY_SOCKET_PATH,
  // Next.js strips trailing slashes before its /api rewrite, so the polling
  // transport must work on `/api/socket.io?…` as well as behind nginx.
  addTrailingSlash: false,
  cors: { origin: ALLOWED_ORIGINS, credentials: true },
})
export class CommunityGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  private readonly logger = new Logger(CommunityGateway.name);
  private readonly messageLimiter = new RateLimiter(20, 10_000);
  private readonly eventLimiter = new RateLimiter(100, 10_000);

  constructor(
    private readonly sessions: SessionService,
    private readonly realtime: RealtimeService,
    @Inject(CommunityMessagesServiceToken)
    private readonly messagesService: CommunityMessagesService,
    private readonly groupChat: CommunityGroupChatService,
  ) {}

  afterInit(server: Namespace) {
    this.realtime.attach(server);
  }

  async handleConnection(client: CommunitySocket) {
    // Khách vẫn nghe được bảng tin công khai, chỉ không nhắn tin được.
    const user = await this.authenticate(client);
    if (!user) return;

    const groupIds = await this.groupChat.joinedGroupIds(user.id);
    // Ngắt trong lúc xác thực thì handleDisconnect đã chạy xong, không đếm nữa.
    if (!client.connected) return;
    client.data.userId = user.id;
    await client.join([
      userRoom(user.id),
      sessionRoom(user.sessionId),
      ...groupIds.map(groupRoom),
    ]);
    await this.realtime.markConnected(user.id);
  }

  async handleDisconnect(client: CommunitySocket) {
    const { userId } = client.data;
    if (userId) await this.realtime.markDisconnected(userId);
  }

  /**
   * Trình duyệt báo đang xem gì; mỗi mục gửi lên thay thế danh sách cũ. Trả về
   * những ai trong `memberIds` đang trực tuyến.
   */
  @SubscribeMessage(ClientEvent.WATCH)
  async watch(
    @ConnectedSocket() client: CommunitySocket,
    @MessageBody() body: WatchRequest,
  ) {
    const memberIds = toIds(body?.memberIds);
    if (body?.feed !== undefined) {
      await this.replaceRooms(client, 'feed', body.feed ? [FEED_ROOM] : []);
    }
    // Không cần kiểm tra quyền: bài trong nhóm chỉ phát vào phòng của nhóm.
    if (body?.postIds) {
      await this.replaceRooms(
        client,
        'posts',
        toIds(body.postIds).map(postRoom),
      );
    }
    if (body?.memberIds) {
      await this.replaceRooms(client, 'members', memberIds.map(presenceRoom));
    }
    return { ok: true, data: await this.realtime.onlineAmong(memberIds) };
  }

  @SubscribeMessage(ClientEvent.MESSAGE_SEND)
  sendMessage(
    @ConnectedSocket() client: CommunitySocket,
    @MessageBody() body: { conversationId?: number; content?: string },
  ) {
    return this.send(client, async (userId) => {
      const result = await this.messagesService.sendMessage(
        userId,
        toId(body?.conversationId),
        String(body?.content ?? ''),
      );
      return result.data;
    });
  }

  @SubscribeMessage(ClientEvent.CONVERSATION_READ)
  markRead(
    @ConnectedSocket() client: CommunitySocket,
    @MessageBody() body: { conversationId?: number },
  ) {
    return this.run(client, async (userId) => {
      const result = await this.messagesService.markRead(
        userId,
        toId(body?.conversationId),
      );
      return result.data;
    });
  }

  @SubscribeMessage(ClientEvent.TYPING)
  typing(
    @ConnectedSocket() client: CommunitySocket,
    @MessageBody() body: { conversationId?: number; typing?: boolean },
  ) {
    return this.run(client, async (userId) => {
      const conversationId = toId(body?.conversationId);
      const partnerId = await this.messagesService.partnerOf(
        userId,
        conversationId,
      );
      this.realtime.emitToUsers([partnerId], ServerEvent.TYPING, {
        conversationId,
        userId,
        typing: body?.typing !== false,
      });
      return null;
    });
  }

  @SubscribeMessage(ClientEvent.GROUP_MESSAGE_SEND)
  sendGroupMessage(
    @ConnectedSocket() client: CommunitySocket,
    @MessageBody() body: { groupId?: number; content?: string },
  ) {
    return this.send(client, async (userId) => {
      const result = await this.groupChat.send(
        userId,
        toId(body?.groupId),
        String(body?.content ?? ''),
      );
      return result.data;
    });
  }

  @SubscribeMessage(ClientEvent.GROUP_READ)
  markGroupRead(
    @ConnectedSocket() client: CommunitySocket,
    @MessageBody() body: { groupId?: number; messageId?: number },
  ) {
    return this.run(client, async (userId) => {
      const result = await this.groupChat.markRead(
        userId,
        toId(body?.groupId),
        toId(body?.messageId),
      );
      return result.data;
    });
  }

  @SubscribeMessage(ClientEvent.GROUP_TYPING)
  groupTyping(
    @ConnectedSocket() client: CommunitySocket,
    @MessageBody() body: { groupId?: number; typing?: boolean },
  ) {
    return this.run(client, (userId) => {
      const groupId = toId(body?.groupId);
      const room = groupRoom(groupId);
      // Socket chỉ ở trong phòng khi đúng là thành viên, khỏi hỏi database.
      if (client.rooms.has(room)) {
        client.to(room).emit(ServerEvent.GROUP_TYPING, {
          groupId,
          userId,
          typing: body?.typing !== false,
        });
      }
      return Promise.resolve(null);
    });
  }

  private async replaceRooms(
    client: CommunitySocket,
    kind: WatchKind,
    rooms: string[],
  ) {
    const watched = (client.data.watched ??= {});
    const next = new Set(rooms);
    for (const room of watched[kind] ?? []) {
      if (!next.has(room)) void client.leave(room);
    }
    watched[kind] = next;
    if (rooms.length > 0) await client.join(rooms);
  }

  /** Như `run`, kèm giới hạn tốc độ gửi tin. */
  private send<T>(
    client: CommunitySocket,
    handler: (userId: number) => Promise<T>,
  ): Promise<Ack<T>> {
    return this.run(client, (userId) => {
      if (!this.messageLimiter.allow(userId)) {
        throw new HttpException('Bạn nhắn quá nhanh, vui lòng chậm lại', 429);
      }
      return handler(userId);
    });
  }

  private async authenticate(
    client: CommunitySocket,
  ): Promise<AuthUser | null> {
    const fromAuth = client.handshake.auth?.token as string | undefined;
    const fromHeader = client.handshake.headers.authorization;
    const token = (fromAuth ?? fromHeader ?? '').replace(/^Bearer\s+/i, '');
    if (!token) return null;

    const user = await this.sessions.verifyAccessToken(token);
    if (!user) {
      client.emit('auth:error', { message: 'Phiên đăng nhập không hợp lệ' });
      return null;
    }
    return user;
  }

  /** Runs an authenticated handler and converts the outcome into an ack. */
  private async run<T>(
    client: CommunitySocket,
    handler: (userId: number) => Promise<T>,
  ): Promise<Ack<T>> {
    const { userId } = client.data;
    if (!userId) return { ok: false, error: 'Vui lòng đăng nhập' };
    if (!this.eventLimiter.allow(userId)) {
      return { ok: false, error: 'Bạn thao tác quá nhanh, vui lòng chậm lại' };
    }

    try {
      return { ok: true, data: await handler(userId) };
    } catch (err) {
      if (err instanceof HttpException) {
        return { ok: false, error: err.message };
      }
      this.logger.error('Community socket handler failed', err as Error);
      return { ok: false, error: 'Đã xảy ra lỗi, vui lòng thử lại' };
    }
  }
}
