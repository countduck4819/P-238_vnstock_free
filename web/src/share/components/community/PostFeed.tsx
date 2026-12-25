"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";
import { ArrowUp, Loader2 } from "lucide-react";
import { useAuth } from "@/auth/AuthProvider";
import { useAppDispatch, useAppSelector } from "@/redux/hooks";
import { EmptyState, Panel } from "@/share/components/market/Panel";
import { FeedParams, fetchFeed } from "@/store/community/community.api";
import PostCard from "./PostCard";

/** Danh sách bài. Mỗi trang chỉ đặt một PostFeed vì trạng thái dùng chung. */
export default function PostFeed({
    params,
    emptyText = "Chưa có bài nào.",
    autoLoad = true,
}: {
    params: FeedParams;
    emptyText?: string;
    /** false: bấm nút mới tải thêm, dùng khi bên dưới còn nội dung khác. */
    autoLoad?: boolean;
}) {
    const dispatch = useAppDispatch();
    const { user } = useAuth();
    const { posts, page, total, loading, error, newPosts } = useAppSelector((state) => state.community);
    const sentinelRef = useRef<HTMLDivElement>(null);

    // Trang cha thường tạo object mới mỗi lần render; so theo nội dung để không tải lại.
    const key = JSON.stringify(params);
    const stableParams = useMemo<FeedParams>(() => JSON.parse(key), [key]);

    const load = useCallback(
        (nextPage: number) => dispatch(fetchFeed({ params: stableParams, page: nextPage })),
        [dispatch, stableParams],
    );

    // Đổi tài khoản thì cờ "đã thích/đã lưu" và danh sách chặn cũng đổi.
    useEffect(() => {
        load(1);
    }, [load, user?.id]);

    const canLoadMore = !error && !loading && page > 0 && posts.length < total;
    useEffect(() => {
        const sentinel = sentinelRef.current;
        if (!sentinel || !canLoadMore || !autoLoad) return;
        const observer = new IntersectionObserver(
            ([entry]) => entry.isIntersecting && load(page + 1),
            { rootMargin: "400px" },
        );
        observer.observe(sentinel);
        return () => observer.disconnect();
    }, [canLoadMore, autoLoad, load, page]);

    return (
        <div className="space-y-4">
            {newPosts.length > 0 && (
                <button
                    type="button"
                    onClick={() => load(1)}
                    className="sticky top-24 z-10 mx-auto flex cursor-pointer items-center gap-1.5 rounded-full bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-lg"
                >
                    <ArrowUp size={16} /> {newPosts.length} bài mới
                </button>
            )}
            {posts.map((post) => (
                <PostCard key={post.id} post={post} />
            ))}
            {loading && (
                <p className="flex items-center justify-center gap-2 py-6 text-sm text-slate-500">
                    <Loader2 size={16} className="animate-spin" /> Đang tải...
                </p>
            )}
            {!loading && posts.length === 0 && (
                <Panel>
                    <EmptyState>{error || emptyText}</EmptyState>
                </Panel>
            )}
            {canLoadMore && !autoLoad && (
                <button
                    type="button"
                    onClick={() => load(page + 1)}
                    className="w-full cursor-pointer py-2 text-sm font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                >
                    Xem thêm bài
                </button>
            )}
            <div ref={sentinelRef} />
        </div>
    );
}
