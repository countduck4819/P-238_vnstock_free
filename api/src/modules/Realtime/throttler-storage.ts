import { ThrottlerStorageRedisService } from '@nest-lab/throttler-storage-redis';
import { ThrottlerStorage, ThrottlerStorageService } from '@nestjs/throttler';
import { createRedis } from './redis';

type Increment = Parameters<ThrottlerStorage['increment']>;

/**
 * Bộ đếm giới hạn tần suất dùng chung qua Redis. Redis mất kết nối thì mỗi tiến
 * trình tự đếm, để đăng nhập và đăng bài vẫn chạy.
 */
export class SharedThrottlerStorage implements ThrottlerStorage {
  private readonly shared = new ThrottlerStorageRedisService(createRedis());
  private readonly local = new ThrottlerStorageService();

  increment(...args: Increment) {
    return this.shared
      .increment(...args)
      .catch(() => this.local.increment(...args));
  }
}
