"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Trash2 } from "lucide-react";
import { toast } from "react-toastify";
import { cn } from "@/lib/utils";
import { api } from "@/utils/axiosInstance";
import { memberPath, Poll } from "./types";
import { useRequireLogin } from "./useRequireLogin";

/** Bình chọn; kết quả hiện sau khi bầu hoặc khi khảo sát đã đóng. */
export default function PollCard({
    poll,
    onChange,
    onDeleted,
}: {
    poll: Poll;
    onChange: (poll: Poll) => void;
    onDeleted?: () => void;
}) {
    const requireLogin = useRequireLogin();
    const [sending, setSending] = useState(false);
    const canVote = !poll.isClosed && poll.votedOption === null;

    const vote = async (option: number) => {
        if (!requireLogin()) return;
        setSending(true);
        try {
            const res = await api.post(`/community/polls/${poll.id}/vote`, { option });
            onChange(res.data.data);
        } catch {
            // api đã hiện thông báo lỗi.
        } finally {
            setSending(false);
        }
    };

    const remove = async () => {
        if (!window.confirm("Xóa khảo sát này?")) return;
        try {
            await api.delete(`/community/polls/${poll.id}`);
            toast.success("Đã xóa khảo sát");
            onDeleted?.();
        } catch {
            // api đã hiện thông báo lỗi.
        }
    };

    return (
        <div className="space-y-3 p-4">
            <div className="flex items-start justify-between gap-2">
                <p className="font-semibold wrap-anywhere">{poll.question}</p>
                {poll.canDelete && onDeleted && (
                    <button
                        type="button"
                        aria-label="Xóa khảo sát"
                        onClick={remove}
                        className="cursor-pointer text-slate-400 hover:text-rose-500"
                    >
                        <Trash2 size={16} />
                    </button>
                )}
            </div>
            <div className="space-y-2">
                {poll.options.map(({ label, votes }, index) => {
                    const percent = poll.totalVotes
                        ? Math.round(((votes ?? 0) / poll.totalVotes) * 100)
                        : 0;
                    const isMine = poll.votedOption === index;
                    return (
                        <button
                            key={index}
                            type="button"
                            disabled={!canVote || sending}
                            onClick={() => vote(index)}
                            className={cn(
                                "relative flex w-full items-center justify-between overflow-hidden rounded-xl border px-3 py-2 text-left text-sm",
                                isMine ? "border-indigo-500" : "border-slate-200 dark:border-slate-700",
                                canVote && "cursor-pointer hover:border-indigo-400",
                            )}
                        >
                            {votes !== null && (
                                <span
                                    aria-hidden
                                    className="absolute inset-y-0 left-0 bg-indigo-500/15"
                                    style={{ width: `${percent}%` }}
                                />
                            )}
                            <span className="relative flex items-center gap-1.5 wrap-anywhere">
                                {isMine && <Check size={14} className="shrink-0 text-indigo-600" />}
                                {label}
                            </span>
                            {votes !== null && (
                                <span className="relative ml-2 font-mono font-semibold">{percent}%</span>
                            )}
                        </button>
                    );
                })}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
                {poll.totalVotes} phiếu,{" "}
                {poll.isClosed
                    ? "đã đóng"
                    : `đóng lúc ${new Date(poll.closesAt).toLocaleString("vi-VN", {
                          dateStyle: "short",
                          timeStyle: "short",
                      })}`}
                {poll.author && (
                    <>
                        , tạo bởi{" "}
                        <Link href={memberPath(poll.author.id)} className="hover:underline">
                            {poll.author.name}
                        </Link>
                    </>
                )}
            </p>
        </div>
    );
}
