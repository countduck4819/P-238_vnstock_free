import { RateLimiter } from './rate-limiter';
import { ShortCache } from './short-cache';

describe('RateLimiter', () => {
  it('blocks past the limit, per key, until the window ends', () => {
    const limiter = new RateLimiter(2, 1000);
    expect([1, 2, 3].map(() => limiter.allow(7, 0))).toEqual([
      true,
      true,
      false,
    ]);
    expect(limiter.allow(8, 0)).toBe(true);
    expect(limiter.allow(7, 1000)).toBe(true);
  });
});

describe('ShortCache', () => {
  it('shares one load between concurrent callers', async () => {
    const cache = new ShortCache<number>(1000);
    const load = jest.fn().mockResolvedValue(5);
    expect(
      await Promise.all([cache.get('a', load), cache.get('a', load)]),
    ).toEqual([5, 5]);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('does not keep failures and evicts the oldest entry', async () => {
    const cache = new ShortCache<number>(1000, 1);
    await expect(
      cache.get('a', () => Promise.reject(new Error('db'))),
    ).rejects.toThrow('db');
    expect(await cache.get('a', () => Promise.resolve(1))).toBe(1);
    await cache.get('b', () => Promise.resolve(2));
    expect(await cache.get('a', () => Promise.resolve(3))).toBe(3);
  });
});
