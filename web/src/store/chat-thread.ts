export interface ChatThreadState<T> {
    items: T[];
    hasMore: boolean;
    loading: boolean;
    loaded: boolean;
}

/**
 * Ghép một trang tin vào hội thoại. Trang mới nhất (không có `beforeId`) được
 * tải lại sau khi nối lại mạng: nếu cách xa phần đang có thì thay hẳn, để không
 * hở mất đoạn giữa.
 */
export function mergePage<T extends { id: number }>(
    thread: ChatThreadState<T>,
    page: { messages: T[]; hasMore: boolean },
    beforeId?: number,
) {
    const known = new Set(thread.items.map((item) => item.id));
    const overlaps = page.messages.some((item) => known.has(item.id));
    const replaces = !beforeId && page.hasMore && !overlaps;
    if (beforeId || replaces || !thread.loaded) thread.hasMore = page.hasMore;
    const fresh = page.messages.filter((item) => !known.has(item.id));
    thread.items = replaces
        ? page.messages
        : [...thread.items, ...fresh].sort((a, b) => a.id - b.id);
    thread.loading = false;
    thread.loaded = true;
}
