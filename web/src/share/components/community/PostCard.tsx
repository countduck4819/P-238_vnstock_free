"use client";

import { useState } from "react";
import Link from "next/link";
import {
    Bookmark,
    Flag,
    Lock,
    MessageCircle,
    MessageSquare,
    MoreHorizontal,
    Pencil,
    Share2,
    ThumbsUp,
    Trash2,
} from "lucide-react";
import { toast } from "react-toastify";
import { useAuth } from "@/auth/AuthProvider";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { useAppDispatch } from "@/redux/hooks";
import { formatNumber } from "@/share/components/market/format";
import UserAvatar from "@/share/components/UserAvatar";
import { Role } from "@/share/enum";
import { deletePost, togglePostLike, togglePostSave } from "@/store/community/community.api";
import type { CommunityPost } from "@/store/community/community.reducer";
import CommentSection from "./CommentSection";
import { formatRelativeTime } from "./formatRelativeTime";
import PostComposer from "./PostComposer";
import PostContent from "./PostContent";
import ReportDialog from "./ReportDialog";
import SentimentBadge from "./SentimentBadge";
import { groupPath, memberPath, postPath } from "./types";
import { useRequireLogin } from "./useRequireLogin";

/** Bài dài hơn mức này được thu gọn kèm nút "Thêm". */
const COLLAPSE_AFTER = 400;
const COLLAPSE_LINES = 6;

async function sharePost(post: CommunityPost) {
    const url = `${window.location.origin}${postPath(post.id)}`;
    try {
        if (navigator.share) {
            await navigator.share({ title: post.title || post.authorName, url });
        } else {
            await navigator.clipboard.writeText(url);
            toast.success("Đã sao chép liên kết bài viết");
        }
    } catch {
        // Người dùng hủy chia sẻ.
    }
}

export default function PostCard({
    post,
    detailed,
    canModerate,
    onDeleted,
}: {
    post: CommunityPost;
    /** Trang chi tiết: hiện toàn bộ nội dung và mở sẵn bình luận. */
    detailed?: boolean;
    canModerate?: boolean;
    onDeleted?: () => void;
}) {
    const dispatch = useAppDispatch();
    const requireLogin = useRequireLogin();
    const { user } = useAuth();
    const [expanded, setExpanded] = useState(!!detailed);
    const [showComments, setShowComments] = useState(!!detailed);
    const [editing, setEditing] = useState(false);
    const [reporting, setReporting] = useState(false);
    const isMine = !!user && user.id === post.userId;
    const isLong =
        post.content.length > COLLAPSE_AFTER || post.content.split("\n").length > COLLAPSE_LINES;

    const remove = async () => {
        if (!window.confirm("Xóa bài viết này?")) return;
        try {
            await dispatch(deletePost(post.id)).unwrap();
            toast.success("Đã xóa bài viết");
            onDeleted?.();
        } catch {
            // api đã hiện thông báo lỗi.
        }
    };

    const avatar = <UserAvatar src={post.authorAvatar} name={post.authorName} size={42} />;
    const name = <span className="font-bold text-slate-900 dark:text-white">{post.authorName}</span>;
    const actionClass =
        "inline-flex cursor-pointer items-center justify-center gap-1.5 py-2.5 hover:text-blue-600 dark:hover:text-blue-400";

    return (
        <article className="rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="space-y-3 p-4 pb-3">
                <header className="flex items-start gap-3">
                    {post.userId ? <Link href={memberPath(post.userId)}>{avatar}</Link> : avatar}
                    <div className="min-w-0 flex-1 text-sm">
                        <p className="wrap-anywhere">
                            {post.userId ? (
                                <Link href={memberPath(post.userId)} className="hover:underline">
                                    {name}
                                </Link>
                            ) : (
                                name
                            )}
                            {post.groupId && post.groupName && (
                                <>
                                    <span className="text-slate-400"> trong </span>
                                    <Link href={groupPath(post.groupId)} className="font-semibold hover:underline">
                                        {post.groupName}
                                    </Link>
                                </>
                            )}
                        </p>
                        <Link
                            href={postPath(post.id)}
                            className="text-xs text-slate-500 hover:underline dark:text-slate-400"
                        >
                            {formatRelativeTime(post.createdAt)}
                            {post.editedAt && ", đã sửa"}
                        </Link>
                    </div>
                    <SentimentBadge stance={post.stance} />
                    <DropdownMenu>
                        <DropdownMenuTrigger
                            aria-label="Tùy chọn bài viết"
                            className="cursor-pointer rounded-full p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                            <MoreHorizontal size={18} />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                            {isMine && (
                                <DropdownMenuItem onSelect={() => setEditing(true)}>
                                    <Pencil /> Sửa bài
                                </DropdownMenuItem>
                            )}
                            {(isMine || canModerate || user?.role === Role.Admin) && (
                                <DropdownMenuItem variant="destructive" onSelect={remove}>
                                    <Trash2 /> Xóa bài
                                </DropdownMenuItem>
                            )}
                            {!isMine && post.userId && (
                                <DropdownMenuItem asChild>
                                    <Link href={`/cong-dong/tin-nhan?userId=${post.userId}`}>
                                        <MessageCircle /> Nhắn tin
                                    </Link>
                                </DropdownMenuItem>
                            )}
                            {!isMine && (
                                <DropdownMenuItem onSelect={() => requireLogin() && setReporting(true)}>
                                    <Flag /> Báo cáo
                                </DropdownMenuItem>
                            )}
                        </DropdownMenuContent>
                    </DropdownMenu>
                </header>

                {post.title && (
                    <h2 className={cn("font-bold leading-snug wrap-anywhere", detailed ? "text-xl" : "text-base")}>
                        <Link href={postPath(post.id)} className="hover:underline">
                            {post.title}
                        </Link>
                    </h2>
                )}

                <div className="text-[15px] leading-6 text-slate-700 dark:text-slate-300">
                    <p className={cn("whitespace-pre-line wrap-anywhere", isLong && !expanded && "line-clamp-5")}>
                        <PostContent text={post.content} symbols={post.symbols} />
                    </p>
                    {isLong && !detailed && (
                        <button
                            type="button"
                            onClick={() => setExpanded(!expanded)}
                            className="cursor-pointer text-sm font-semibold text-blue-600 hover:underline dark:text-blue-400"
                        >
                            {expanded ? "Thu gọn" : "Thêm"}
                        </button>
                    )}
                </div>

                {(post.targetPrice || post.stopLossPrice) && (
                    <p className="flex gap-4 text-sm">
                        {post.targetPrice && (
                            <span>
                                Mục tiêu <b className="text-emerald-600">{formatNumber(post.targetPrice)}</b>
                            </span>
                        )}
                        {post.stopLossPrice && (
                            <span>
                                Cắt lỗ <b className="text-rose-600">{formatNumber(post.stopLossPrice)}</b>
                            </span>
                        )}
                    </p>
                )}

                {post.imageUrl && (
                    <a href={post.imageUrl} target="_blank" rel="noopener noreferrer" className="block">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                            src={post.imageUrl}
                            alt="Ảnh trong bài viết"
                            loading="lazy"
                            onError={(event) => (event.currentTarget.style.display = "none")}
                            className="max-h-[480px] w-full rounded-xl object-cover"
                        />
                    </a>
                )}

                {post.symbols.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                        {post.symbols.map((symbol) => (
                            <Link
                                key={symbol}
                                href={`/ma-chung-khoan/${symbol}`}
                                className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                            >
                                {symbol}
                            </Link>
                        ))}
                    </div>
                )}

                {(post.likes > 0 || post.commentsCount > 0) && (
                    <p className="flex gap-3 text-xs text-slate-500 dark:text-slate-400">
                        {post.likes > 0 && <span>{post.likes} thích</span>}
                        {post.commentsCount > 0 && <span>{post.commentsCount} bình luận</span>}
                    </p>
                )}
            </div>

            <div className="grid grid-cols-[1fr_1fr_1fr_auto] border-t border-slate-200/80 px-2 text-sm text-slate-600 dark:border-slate-800 dark:text-slate-300">
                <button
                    type="button"
                    aria-pressed={post.isLiked}
                    onClick={() => requireLogin() && dispatch(togglePostLike(post.id))}
                    className={cn(actionClass, post.isLiked && "font-semibold text-blue-600 dark:text-blue-400")}
                >
                    <ThumbsUp size={16} fill={post.isLiked ? "currentColor" : "none"} /> Thích
                </button>
                <button
                    type="button"
                    aria-expanded={showComments}
                    onClick={() => setShowComments(!showComments)}
                    className={actionClass}
                >
                    <MessageSquare size={16} /> Bình luận
                </button>
                {post.groupId ? (
                    <span className="inline-flex items-center justify-center gap-1.5 text-slate-400">
                        <Lock size={14} /> Trong nhóm
                    </span>
                ) : (
                    <button type="button" onClick={() => sharePost(post)} className={actionClass}>
                        <Share2 size={16} /> Chia sẻ
                    </button>
                )}
                <button
                    type="button"
                    aria-pressed={post.isSaved}
                    aria-label={post.isSaved ? "Bỏ lưu bài viết" : "Lưu bài viết"}
                    onClick={() => requireLogin() && dispatch(togglePostSave(post.id))}
                    className={cn(actionClass, "px-3", post.isSaved && "text-amber-500")}
                >
                    <Bookmark size={16} fill={post.isSaved ? "currentColor" : "none"} />
                </button>
            </div>

            {showComments && <CommentSection postId={post.id} symbols={post.symbols} canModerate={canModerate} />}

            {editing && (
                <Dialog open onOpenChange={setEditing}>
                    <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl">
                        <DialogHeader>
                            <DialogTitle>Sửa bài</DialogTitle>
                        </DialogHeader>
                        <PostComposer editing={post} onDone={() => setEditing(false)} />
                    </DialogContent>
                </Dialog>
            )}
            {reporting && <ReportDialog postId={post.id} onClose={() => setReporting(false)} />}
        </article>
    );
}
