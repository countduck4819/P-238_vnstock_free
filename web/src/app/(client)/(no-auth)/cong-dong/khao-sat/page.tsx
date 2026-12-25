"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/auth/AuthProvider";
import PollCard from "@/share/components/community/PollCard";
import type { Poll } from "@/share/components/community/types";
import { EmptyState, Panel } from "@/share/components/market/Panel";
import { api } from "@/utils/axiosInstance";
import CommunityColumns from "../components/CommunityColumns";
import CreatePollDialog from "../components/CreatePollDialog";

const PAGE_SIZE = 20;

export default function PollsPage() {
    const { user } = useAuth();
    const [polls, setPolls] = useState<Poll[] | null>(null);
    const [total, setTotal] = useState(0);
    const [page, setPage] = useState(1);

    useEffect(() => {
        let active = true;
        api.get("/community/polls", { params: { page, limit: PAGE_SIZE } })
            .then((res) => {
                if (!active) return;
                const data = res.data.data as { polls: Poll[]; total: number };
                setTotal(data.total);
                setPolls((prev) => {
                    if (page === 1) return data.polls;
                    const seen = new Set(prev?.map((poll) => poll.id));
                    return [...(prev ?? []), ...data.polls.filter((poll) => !seen.has(poll.id))];
                });
            })
            .catch(() => active && setPolls((prev) => prev ?? []));
        return () => {
            active = false;
        };
    }, [page, user?.id]);

    const replace = (next: Poll) =>
        setPolls((prev) => prev?.map((poll) => (poll.id === next.id ? next : poll)) ?? null);

    return (
        <CommunityColumns>
            <div className="flex items-center justify-between">
                <h1 className="text-lg font-bold">Khảo sát</h1>
                {user && (
                    <CreatePollDialog
                        onCreated={(poll) => {
                            setPolls((prev) => [poll, ...(prev ?? [])]);
                            setTotal((prev) => prev + 1);
                        }}
                    />
                )}
            </div>
            {!polls?.length && (
                <Panel>
                    <EmptyState>{polls ? "Chưa có khảo sát nào." : "Đang tải..."}</EmptyState>
                </Panel>
            )}
            {polls?.map((poll) => (
                <Panel key={poll.id}>
                    <PollCard
                        poll={poll}
                        onChange={replace}
                        onDeleted={() => {
                            setPolls((prev) => prev?.filter((item) => item.id !== poll.id) ?? null);
                            setTotal((prev) => prev - 1);
                        }}
                    />
                </Panel>
            ))}
            {polls && polls.length < total && (
                <button
                    type="button"
                    onClick={() => setPage(page + 1)}
                    className="w-full cursor-pointer py-2 text-sm font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                >
                    Xem thêm
                </button>
            )}
        </CommunityColumns>
    );
}
