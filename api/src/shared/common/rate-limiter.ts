/** Giới hạn số thao tác của mỗi khóa trong một cửa sổ thời gian, lưu trong bộ nhớ. */
export class RateLimiter {
  private readonly windows = new Map<
    number,
    { count: number; resetAt: number }
  >();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
  ) {}

  /** false khi đã vượt giới hạn. */
  allow(key: number, now = Date.now()): boolean {
    const current = this.windows.get(key);
    if (current && current.resetAt > now) {
      current.count += 1;
      return current.count <= this.limit;
    }
    if (this.windows.size > 10_000) this.dropExpired(now);
    this.windows.set(key, { count: 1, resetAt: now + this.windowMs });
    return true;
  }

  private dropExpired(now: number) {
    for (const [key, window] of this.windows) {
      if (window.resetAt <= now) this.windows.delete(key);
    }
  }
}
