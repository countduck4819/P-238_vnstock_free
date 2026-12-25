/**
 * Nhớ tạm kết quả trong vài giây. Nhiều request cùng hỏi một khóa khi chưa có
 * kết quả sẽ chờ chung một lần tính, nên lượng truy cập đột biến không dội
 * xuống database.
 */
export class ShortCache<T> {
  private readonly entries = new Map<
    string,
    { value: Promise<T>; expiresAt: number }
  >();

  constructor(
    private readonly ttlMs: number,
    private readonly maxEntries = 500,
  ) {}

  get(key: string, load: () => Promise<T>): Promise<T> {
    const now = Date.now();
    const cached = this.entries.get(key);
    if (cached && cached.expiresAt > now) return cached.value;

    this.entries.delete(key);
    if (this.entries.size >= this.maxEntries) {
      // Map giữ thứ tự thêm vào nên khóa đầu tiên là khóa cũ nhất.
      const [oldest] = this.entries.keys();
      this.entries.delete(oldest);
    }
    const entry = { value: load(), expiresAt: now + this.ttlMs };
    this.entries.set(key, entry);
    entry.value.catch(() => {
      if (this.entries.get(key) === entry) this.entries.delete(key);
    });
    return entry.value;
  }

  clear() {
    this.entries.clear();
  }
}
