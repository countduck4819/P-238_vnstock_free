import Redis from 'ioredis';

/**
 * Redis là tùy chọn: một tiến trình api chạy đủ bằng bộ nhớ trong. Khi chạy
 * nhiều tiến trình thì cần REDIS_URL để chúng dùng chung socket, trạng thái
 * trực tuyến và bộ đếm giới hạn tần suất.
 */
export const REDIS_URL = process.env.REDIS_URL?.trim() || undefined;

const KEY_PREFIX = 'finsight:';

export const redisKey = (name: string) => `${KEY_PREFIX}${name}`;

export function createRedis(): Redis {
  if (!REDIS_URL) throw new Error('Chưa cấu hình REDIS_URL');
  const client = new Redis(REDIS_URL, { maxRetriesPerRequest: 2 });
  client.on('error', (error) =>
    console.error(`Redis lỗi: ${error.message || 'mất kết nối'}`),
  );
  return client;
}
