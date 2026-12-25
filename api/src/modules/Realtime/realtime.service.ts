import { Injectable, OnModuleDestroy } from '@nestjs/common';
import type Redis from 'ioredis';
import type { Namespace } from 'socket.io';
import {
  FEED_ROOM,
  groupRoom,
  postRoom,
  presenceRoom,
  ServerEvent,
  sessionRoom,
  userRoom,
} from './realtime.events';
import { createRedis, REDIS_URL, redisKey } from './redis';

const PRESENCE_KEY = redisKey('presence');
const PRESENCE_REFRESH_MS = 30_000;
/** Tiến trình chết đột ngột thì người dùng của nó tự hết "trực tuyến" sau chừng này. */
const PRESENCE_TTL_MS = 90_000;

/**
 * Cửa ngõ duy nhất để đẩy sự kiện tới trình duyệt. Sự kiện chỉ tới đúng phòng
 * đang quan tâm, không phát cho mọi kết nối, nên chi phí không tăng theo số
 * người đang mở trang.
 */
@Injectable()
export class RealtimeService implements OnModuleDestroy {
  private server?: Namespace;
  /** Số kết nối của mỗi người trên tiến trình này. */
  private readonly connections = new Map<number, number>();
  private readonly redis?: Redis = REDIS_URL ? createRedis() : undefined;
  private readonly heartbeat?: NodeJS.Timeout;

  constructor() {
    if (this.redis) {
      this.heartbeat = setInterval(
        () => void this.storePresence([...this.connections.keys()]),
        PRESENCE_REFRESH_MS,
      );
      this.heartbeat.unref();
    }
  }

  onModuleDestroy() {
    clearInterval(this.heartbeat);
    this.redis?.disconnect();
  }

  attach(server: Namespace) {
    this.server = server;
  }

  // ---- Phát sự kiện -------------------------------------------------------

  emitToFeed(event: string, payload: unknown, hiddenFrom: number[] = []) {
    this.emit([FEED_ROOM], event, payload, hiddenFrom);
  }

  /** `hiddenFrom`: người có quan hệ chặn với tác giả, không được nhận. */
  emitToPost(
    postId: number,
    event: string,
    payload: unknown,
    hiddenFrom: number[] = [],
  ) {
    this.emit([postRoom(postId)], event, payload, hiddenFrom);
  }

  emitToGroup(
    groupId: number,
    event: string,
    payload: unknown,
    hiddenFrom: number[] = [],
  ) {
    this.emit([groupRoom(groupId)], event, payload, hiddenFrom);
  }

  emitToUsers(userIds: number[], event: string, payload: unknown) {
    this.emit([...new Set(userIds)].map(userRoom), event, payload);
  }

  private emit(
    rooms: string[],
    event: string,
    payload: unknown,
    hiddenFrom: number[] = [],
  ) {
    if (rooms.length === 0) return;
    this.server
      ?.to(rooms)
      .except(hiddenFrom.map(userRoom))
      .emit(event, payload);
  }

  // ---- Phòng của hội nhóm và phiên đăng nhập ------------------------------

  joinGroup(userId: number, groupId: number) {
    this.server?.in(userRoom(userId)).socketsJoin(groupRoom(groupId));
  }

  leaveGroup(userId: number, groupId: number) {
    this.server?.in(userRoom(userId)).socketsLeave(groupRoom(groupId));
  }

  closeGroup(groupId: number) {
    this.server?.in(groupRoom(groupId)).socketsLeave(groupRoom(groupId));
  }

  disconnectSession(sessionId: number) {
    this.server?.in(sessionRoom(sessionId)).disconnectSockets(true);
  }

  disconnectUser(userId: number, exceptSessionId?: number) {
    this.server
      ?.in(userRoom(userId))
      .except(exceptSessionId ? [sessionRoom(exceptSessionId)] : [])
      .disconnectSockets(true);
  }

  // ---- Trạng thái trực tuyến ----------------------------------------------

  async onlineAmong(userIds: number[]): Promise<number[]> {
    if (userIds.length === 0) return [];
    if (!this.redis) return userIds.filter((id) => this.connections.has(id));
    try {
      const expiries = await this.redis.zmscore(PRESENCE_KEY, ...userIds);
      const now = Date.now();
      return userIds.filter((_, index) => Number(expiries[index]) > now);
    } catch {
      return userIds.filter((id) => this.connections.has(id));
    }
  }

  async isOnline(userId: number): Promise<boolean> {
    return (await this.onlineAmong([userId])).length > 0;
  }

  /** Counts a new socket; announces the user online on their first one. */
  async markConnected(userId: number) {
    const count = this.connections.get(userId) ?? 0;
    this.connections.set(userId, count + 1);
    if (count > 0) return;
    await this.storePresence([userId]);
    this.announce(userId, true);
  }

  /** Releases a socket; announces the user offline when none remain. */
  async markDisconnected(userId: number) {
    const count = this.connections.get(userId) ?? 0;
    if (count > 1) {
      this.connections.set(userId, count - 1);
      return;
    }
    this.connections.delete(userId);
    if (this.redis) {
      try {
        // Có thể vẫn còn tab khác nối vào một tiến trình khác.
        const others = await this.server?.in(userRoom(userId)).fetchSockets();
        if (others?.length || this.connections.has(userId)) return;
        await this.redis.zrem(PRESENCE_KEY, String(userId));
      } catch {
        return;
      }
    }
    this.announce(userId, false);
  }

  private announce(userId: number, online: boolean) {
    this.emit([presenceRoom(userId)], ServerEvent.PRESENCE_UPDATE, {
      userId,
      online,
    });
  }

  private async storePresence(userIds: number[]) {
    if (!this.redis || userIds.length === 0) return;
    const now = Date.now();
    try {
      await this.redis.zadd(
        PRESENCE_KEY,
        ...userIds.flatMap((id) => [now + PRESENCE_TTL_MS, id]),
      );
      await this.redis.zremrangebyscore(PRESENCE_KEY, '-inf', now);
    } catch {
      // createRedis đã ghi log; nhịp sau thử lại.
    }
  }
}
