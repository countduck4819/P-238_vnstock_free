import { INestApplicationContext } from '@nestjs/common';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import type { Server, ServerOptions } from 'socket.io';
import { createRedis, redisKey } from './redis';

/** Nối socket của nhiều tiến trình api với nhau qua Redis pub/sub. */
export class RedisIoAdapter extends IoAdapter {
  private readonly adapter: ReturnType<typeof createAdapter>;

  constructor(app: INestApplicationContext) {
    super(app);
    const publisher = createRedis();
    // Thư viện không bắt lỗi của publish: Redis chết thì promise lỗi đó làm sập
    // cả tiến trình. Người dùng cùng tiến trình vẫn nhận tin bình thường.
    const publish = publisher.publish.bind(publisher);
    publisher.publish = (...args: Parameters<typeof publish>) =>
      publish(...args).catch(() => 0);
    this.adapter = createAdapter(publisher, publisher.duplicate(), {
      key: redisKey('socket.io'),
    });
  }

  createIOServer(port: number, options?: ServerOptions): Server {
    const server = super.createIOServer(port, options) as Server;
    server.adapter(this.adapter);
    return server;
  }
}
