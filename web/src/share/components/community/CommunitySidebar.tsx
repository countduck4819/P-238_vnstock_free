"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/auth/AuthProvider";
import { cn } from "@/lib/utils";
import { changeColor, formatNumber, formatPercent } from "@/share/components/market/format";
import { EmptyState, Panel } from "@/share/components/market/Panel";
import { api } from "@/utils/axiosInstance";
import FollowButton from "./FollowButton";
import MemberRow from "./MemberRow";
import PollCard from "./PollCard";
import type { Member, Poll } from "./types";

interface TrendingSymbol {
    symbol: string;
    posts: number;
    positive: number;
    negative: number;
    price: number | null;
    change: number | null;
}

type TopMember = Member & { posts: number; isFollowing: boolean };

/** Cột phải: khảo sát VN-Index, mã được bàn nhiều và thành viên nổi bật. */
export default function CommunitySidebar() {
    const { user } = useAuth();
    const [poll, setPoll] = useState<Poll | null>(null);
    const [symbols, setSymbols] = useState<TrendingSymbol[] | null>(null);
    const [members, setMembers] = useState<TopMember[] | null>(null);

    useEffect(() => {
        let active = true;
        const load = <T,>(path: string, set: (data: T) => void) =>
            api
                .get(`/community/${path}`)
                .then((res) => active && set(res.data.data))
                .catch(() => {});
        void load<Poll>("polls/market", setPoll);
        void load<TrendingSymbol[]>("trending-symbols", setSymbols);
        void load<TopMember[]>("top-members", setMembers);
        return () => {
            active = false;
        };
    }, [user?.id]);

    const setFollowing = (memberId: number, isFollowing: boolean) =>
        setMembers(
            (prev) =>
                prev?.map((item) => (item.id === memberId ? { ...item, isFollowing } : item)) ?? null,
        );

    return (
        <aside className="space-y-4">
            {poll && (
                <Panel title="Khảo sát hôm nay">
                    <PollCard poll={poll} onChange={setPoll} />
                </Panel>
            )}

            <Panel title="Mã được bàn nhiều" description="Trong 7 ngày qua">
                {symbols?.length === 0 && <EmptyState>Chưa có mã nào được nhắc tới.</EmptyState>}
                <ul className="divide-y divide-slate-100 dark:divide-slate-800/60">
                    {symbols?.map((item) => (
                        <li key={item.symbol}>
                            <Link
                                href={`/ma-chung-khoan/${item.symbol}`}
                                className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm hover:bg-slate-50 dark:hover:bg-slate-800/40"
                            >
                                <span>
                                    <b className="text-indigo-600 dark:text-indigo-400">{item.symbol}</b>
                                    <span className="block text-xs text-slate-500 dark:text-slate-400">
                                        {item.posts} bài, {item.positive} tích cực, {item.negative} tiêu cực
                                    </span>
                                </span>
                                <span className={cn("text-right font-mono", changeColor(item.change))}>
                                    {formatNumber(item.price)}
                                    <span className="block text-xs">{formatPercent(item.change)}</span>
                                </span>
                            </Link>
                        </li>
                    ))}
                </ul>
            </Panel>

            <Panel title="Thành viên nổi bật" description="Nhiều tương tác nhất 30 ngày qua">
                {members?.length === 0 && <EmptyState>Chưa có thành viên nào.</EmptyState>}
                {members?.map((member) => (
                    <MemberRow
                        key={member.id}
                        member={member}
                        note={`${member.posts} bài`}
                        action={
                            <FollowButton
                                memberId={member.id}
                                isFollowing={member.isFollowing}
                                onChange={(isFollowing) => setFollowing(member.id, isFollowing)}
                            />
                        }
                    />
                ))}
            </Panel>

            <p className="px-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
                Ý kiến trong cộng đồng là của người viết, không phải khuyến nghị đầu tư. Hãy tôn trọng nhau và báo
                cáo nội dung lừa đảo.
            </p>
        </aside>
    );
}
