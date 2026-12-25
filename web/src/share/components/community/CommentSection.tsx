"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { Flag, Send, ThumbsUp, Trash2 } from "lucide-react";
import { useAuth } from "@/auth/AuthProvider";
import { cn } from "@/lib/utils";
import { useAppDispatch, useAppSelector } from "@/redux/hooks";
import { Role } from "@/share/enum";
import { fieldClass } from "@/share/components/market/Panel";
import UserAvatar from "@/share/components/UserAvatar";
import {
    addComment,
    deleteComment,
    fetchComments,
    toggleCommentLike,
} from "@/store/community/community.api";
import type { CommentItem } from "@/store/community/community.reducer";
import { formatRelativeTime } from "./formatRelativeTime";
import PostContent from "./PostContent";
import ReportDialog from "./ReportDialog";
import { memberPath } from "./types";
import { useRequireLogin } from "./useRequireLogin";

/** Bình luận của một bài, trả lời lồng một cấp. */
export default function CommentSection({
    postId,
    symbols,
    canModerate,
}: {
    postId: string;
    symbols: string[];
    canModerate?: boolean;
}) {
    const dispatch = useAppDispatch();
    const comments = useAppSelector((state) => state.community.comments[postId]);
    const [failed, setFailed] = useState(false);
    const [replyTo, setReplyTo] = useState<CommentItem | null>(null);

    useEffect(() => {
        dispatch(fetchComments(postId))
            .unwrap()
            .catch(() => setFailed(true));
    }, [dispatch, postId]);

    const roots = comments?.filter((comment) => !comment.parentId) ?? [];
    return (
        <div className="space-y-3 border-t border-slate-200/80 p-4 dark:border-slate-800">
            <CommentForm postId={postId} />
            {!comments && (
                <p className="text-center text-sm text-slate-500">
                    {failed ? "Không tải được bình luận." : "Đang tải bình luận..."}
                </p>
            )}
            {comments?.length === 0 && (
                <p className="text-center text-sm text-slate-500">Hãy là người đầu tiên bình luận.</p>
            )}
            {roots.map((root) => {
                const replies = comments.filter((comment) => comment.parentId === root.id);
                const isReplying = replyTo?.id === root.id || replyTo?.parentId === root.id;
                return (
                    <div key={root.id} className="space-y-3">
                        <CommentRow
                            comment={root}
                            symbols={symbols}
                            canModerate={canModerate}
                            onReply={setReplyTo}
                        />
                        {(replies.length > 0 || isReplying) && (
                            <div className="ml-6 space-y-3 border-l-2 border-slate-100 pl-4 dark:border-slate-800">
                                {replies.map((reply) => (
                                    <CommentRow
                                        key={reply.id}
                                        comment={reply}
                                        symbols={symbols}
                                        canModerate={canModerate}
                                        onReply={setReplyTo}
                                    />
                                ))}
                                {isReplying && replyTo && (
                                    <CommentForm
                                        key={replyTo.id}
                                        postId={postId}
                                        replyTo={replyTo}
                                        onDone={() => setReplyTo(null)}
                                    />
                                )}
                            </div>
                        )}
                    </div>
                );
            })}
        </div>
    );
}

function CommentRow({
    comment,
    symbols,
    canModerate,
    onReply,
}: {
    comment: CommentItem;
    symbols: string[];
    canModerate?: boolean;
    onReply: (comment: CommentItem) => void;
}) {
    const dispatch = useAppDispatch();
    const requireLogin = useRequireLogin();
    const { user } = useAuth();
    const [reporting, setReporting] = useState(false);
    const isMine = !!user && user.id === comment.userId;
    const name = <span className="font-semibold">{comment.authorName}</span>;

    return (
        <div className="flex gap-2.5">
            <UserAvatar src={comment.authorAvatar} name={comment.authorName} size={32} className="shrink-0" />
            <div className="min-w-0 flex-1">
                <div className="w-fit max-w-full rounded-2xl bg-slate-100 px-3 py-2 text-sm dark:bg-slate-800">
                    {comment.userId ? (
                        <Link href={memberPath(comment.userId)} className="hover:underline">
                            {name}
                        </Link>
                    ) : (
                        name
                    )}
                    <p className="whitespace-pre-line wrap-anywhere">
                        <PostContent text={comment.content} symbols={symbols} />
                    </p>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-3 px-2 text-xs text-slate-500 dark:text-slate-400">
                    <span>{formatRelativeTime(comment.createdAt)}</span>
                    <button
                        type="button"
                        aria-pressed={comment.isLiked}
                        onClick={() =>
                            requireLogin() &&
                            dispatch(toggleCommentLike({ postId: comment.postId, commentId: comment.id }))
                        }
                        className={cn(
                            "inline-flex cursor-pointer items-center gap-1 font-semibold hover:text-blue-600",
                            comment.isLiked && "text-blue-600 dark:text-blue-400",
                        )}
                    >
                        <ThumbsUp size={12} fill={comment.isLiked ? "currentColor" : "none"} />
                        Thích{comment.likes > 0 && ` ${comment.likes}`}
                    </button>
                    <button
                        type="button"
                        onClick={() => requireLogin() && onReply(comment)}
                        className="cursor-pointer font-semibold hover:text-blue-600"
                    >
                        Trả lời
                    </button>
                    {(isMine || canModerate || user?.role === Role.Admin) && (
                        <button
                            type="button"
                            aria-label="Xóa bình luận"
                            onClick={() =>
                                window.confirm("Xóa bình luận này?") && dispatch(deleteComment(comment.id))
                            }
                            className="cursor-pointer hover:text-rose-500"
                        >
                            <Trash2 size={13} />
                        </button>
                    )}
                    {!isMine && (
                        <button
                            type="button"
                            aria-label="Báo cáo bình luận"
                            onClick={() => requireLogin() && setReporting(true)}
                            className="cursor-pointer hover:text-rose-500"
                        >
                            <Flag size={13} />
                        </button>
                    )}
                </div>
            </div>
            {reporting && (
                <ReportDialog
                    postId={comment.postId}
                    commentId={comment.id}
                    onClose={() => setReporting(false)}
                />
            )}
        </div>
    );
}

function CommentForm({
    postId,
    replyTo,
    onDone,
}: {
    postId: string;
    replyTo?: CommentItem;
    onDone?: () => void;
}) {
    const dispatch = useAppDispatch();
    const requireLogin = useRequireLogin();
    const { user } = useAuth();
    const [content, setContent] = useState("");
    const [sending, setSending] = useState(false);
    const memberPlaceholder = replyTo ? `Trả lời ${replyTo.authorName}...` : "Viết bình luận...";

    const submit = async (event: FormEvent) => {
        event.preventDefault();
        if (!content.trim() || sending || !requireLogin()) return;
        setSending(true);
        try {
            await dispatch(
                addComment({ postId, content: content.trim(), parentId: replyTo?.id }),
            ).unwrap();
            setContent("");
            onDone?.();
        } catch {
            // api đã hiện thông báo lỗi.
        } finally {
            setSending(false);
        }
    };

    return (
        <form onSubmit={submit} className="flex items-center gap-2">
            <UserAvatar src={user?.avatar} name={user?.fullName || user?.username} size={32} className="shrink-0" />
            <input
                autoFocus={!!replyTo}
                value={content}
                maxLength={2000}
                aria-label={replyTo ? "Trả lời" : "Bình luận"}
                placeholder={user ? memberPlaceholder : "Đăng nhập để bình luận"}
                onChange={(event) => setContent(event.target.value)}
                className={fieldClass}
            />
            <button
                type="submit"
                aria-label="Gửi bình luận"
                disabled={!content.trim() || sending}
                className="shrink-0 cursor-pointer rounded-lg p-2 text-indigo-600 hover:bg-indigo-50 disabled:cursor-not-allowed disabled:opacity-40 dark:text-indigo-400 dark:hover:bg-indigo-950/40"
            >
                <Send size={18} />
            </button>
        </form>
    );
}
