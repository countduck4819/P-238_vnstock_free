"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Search } from "lucide-react";
import { useAuth } from "@/auth/AuthProvider";
import { cn } from "@/lib/utils";
import PostComposer from "@/share/components/community/PostComposer";
import PostFeed from "@/share/components/community/PostFeed";
import { useRequireLogin } from "@/share/components/community/useRequireLogin";
import { fieldClass } from "@/share/components/market/Panel";
import type { FeedParams } from "@/store/community/community.api";
import type { PostKind } from "@/store/community/community.reducer";
import CommunityColumns from "./CommunityColumns";

type FeedName = NonNullable<FeedParams["feed"]>;

const FEEDS: { value: FeedName; label: string; empty: string; memberOnly?: boolean }[] = [
    { value: "latest", label: "Mới nhất", empty: "Chưa có bài nào. Hãy là người đầu tiên đăng bài." },
    { value: "popular", label: "Nổi bật", empty: "Chưa có bài nổi bật trong 7 ngày qua." },
    {
        value: "following",
        label: "Đang theo",
        empty: "Theo dõi thành viên khác để xem bài của họ ở đây.",
        memberOnly: true,
    },
    {
        value: "watchlist",
        label: "Mã quan tâm",
        empty: "Chưa có bài nào về các mã trong danh sách theo dõi của bạn.",
        memberOnly: true,
    },
    { value: "saved", label: "Đã lưu", empty: "Bạn chưa lưu bài nào.", memberOnly: true },
];

export default function FeedPage({ kind, path }: { kind: PostKind; path: string }) {
    return (
        <CommunityColumns>
            <Suspense>
                <Feed kind={kind} path={path} />
            </Suspense>
        </CommunityColumns>
    );
}

function Feed({ kind, path }: { kind: PostKind; path: string }) {
    const router = useRouter();
    const searchParams = useSearchParams();
    const requireLogin = useRequireLogin();
    const { user } = useAuth();
    const isArticle = kind === "ARTICLE";
    const [writing, setWriting] = useState(!isArticle);
    const keyword = searchParams.get("q") ?? "";
    const requested = FEEDS.find((feed) => feed.value === searchParams.get("feed"));
    const current = requested && (user || !requested.memberOnly) ? requested : FEEDS[0];

    const navigate = (feed: FeedName, q: string) => {
        const query = new URLSearchParams();
        if (feed !== "latest") query.set("feed", feed);
        if (q) query.set("q", q);
        router.replace(query.size ? `${path}?${query}` : path, { scroll: false });
    };

    return (
        <>
            {writing ? (
                <PostComposer kind={kind} onDone={() => setWriting(!isArticle)} />
            ) : (
                <button
                    type="button"
                    onClick={() => requireLogin() && setWriting(true)}
                    className="w-full cursor-pointer rounded-2xl border border-dashed border-slate-300 bg-white py-3 text-sm font-semibold text-indigo-600 hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-900 dark:text-indigo-400"
                >
                    Viết bài mới
                </button>
            )}

            <div className="flex flex-wrap items-center gap-3">
                <div className="no-scrollbar flex min-w-0 flex-1 gap-1 overflow-x-auto">
                    {FEEDS.map((feed) => (
                        <button
                            key={feed.value}
                            type="button"
                            aria-pressed={feed === current}
                            onClick={() => {
                                if (!feed.memberOnly || requireLogin()) navigate(feed.value, keyword);
                            }}
                            className={cn(
                                "cursor-pointer whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-semibold transition-colors",
                                feed === current
                                    ? "bg-indigo-600 text-white"
                                    : "text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800",
                            )}
                        >
                            {feed.label}
                        </button>
                    ))}
                </div>
                <form
                    key={keyword}
                    onSubmit={(event) => {
                        event.preventDefault();
                        const q = new FormData(event.currentTarget).get("q");
                        navigate(current.value, String(q ?? "").trim());
                    }}
                    className="relative w-full sm:w-56"
                >
                    <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                        type="search"
                        name="q"
                        defaultValue={keyword}
                        maxLength={100}
                        aria-label="Tìm bài viết"
                        placeholder="Tìm bài viết"
                        className={`${fieldClass} pl-9`}
                    />
                </form>
            </div>

            <PostFeed
                params={{ feed: current.value, kind, keyword: keyword || undefined }}
                emptyText={keyword ? `Không có bài nào chứa "${keyword}".` : current.empty}
            />
        </>
    );
}
