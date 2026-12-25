"use client";

import { Fragment, ReactNode, useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, CheckCheck, Loader2, Send, Trash2 } from "lucide-react";
import { toast } from "react-toastify";
import { cn } from "@/lib/utils";
import PostContent from "@/share/components/community/PostContent";
import UserAvatar from "@/share/components/UserAvatar";
import { useTypingSignal } from "./useTypingSignal";

const NEAR_BOTTOM_PX = 120;

export interface ThreadMessage {
    id: number;
    senderId: number;
    senderName: string;
    senderAvatar: string | null;
    content: string;
    createdAt: string;
}

/** Khung chat dùng chung cho tin nhắn riêng và chat nhóm. */
export default function ChatThread({
    header,
    messages,
    viewerId,
    loaded,
    loading,
    hasMore,
    empty,
    typingText,
    seenId,
    showNames,
    disabledReason,
    canDelete,
    onBack,
    onLoadOlder,
    onSend,
    onTyping,
    onDelete,
}: {
    header: ReactNode;
    messages: ThreadMessage[];
    viewerId: number;
    loaded: boolean;
    loading: boolean;
    hasMore: boolean;
    empty: (fillDraft: (text: string) => void) => ReactNode;
    typingText?: string;
    /** Tin cuối cùng của mình mà người kia đã xem. */
    seenId?: number;
    showNames?: boolean;
    /** Có giá trị thì khóa ô nhập và hiện lý do. */
    disabledReason?: string;
    canDelete?: (message: ThreadMessage) => boolean;
    onBack: () => void;
    onLoadOlder: () => void;
    onSend: (content: string) => Promise<unknown>;
    onTyping: (typing: boolean) => void;
    onDelete?: (message: ThreadMessage) => void;
}) {
    const [draft, setDraft] = useState("");
    const [sending, setSending] = useState(false);
    const scrollRef = useRef<HTMLDivElement>(null);
    const nearBottomRef = useRef(true);
    const typing = useTypingSignal(onTyping);

    // Đang đọc tin cũ thì tin mới tới không giật màn hình xuống; tin mình gửi thì có.
    const last = messages.at(-1);
    const lastId = last?.id;
    const lastIsMine = last?.senderId === viewerId;
    useEffect(() => {
        if (nearBottomRef.current || lastIsMine) {
            scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
        }
    }, [lastId, lastIsMine, typingText]);

    const send = async () => {
        const content = draft.trim();
        if (!content || sending) return;
        setSending(true);
        try {
            await onSend(content);
            setDraft("");
            typing.stop();
        } catch (err) {
            // Đường REST đã tự hiện lỗi và ném ra chuỗi.
            if (err instanceof Error) toast.error(err.message || "Không thể gửi tin nhắn");
        } finally {
            setSending(false);
        }
    };

    return (
        <>
            <header className="flex items-center gap-3 border-b border-slate-200/80 px-4 py-3 dark:border-slate-800">
                <button type="button" onClick={onBack} aria-label="Quay lại" className="-ml-1 cursor-pointer p-1 md:hidden">
                    <ArrowLeft size={18} />
                </button>
                {header}
            </header>

            <div
                ref={scrollRef}
                onScroll={({ currentTarget: box }) => {
                    nearBottomRef.current =
                        box.scrollHeight - box.scrollTop - box.clientHeight < NEAR_BOTTOM_PX;
                }}
                className="flex-1 space-y-0.5 overflow-y-auto bg-slate-50/60 px-4 py-3 dark:bg-slate-950/40"
            >
                {hasMore && (
                    <div className="pb-2 text-center">
                        <button
                            type="button"
                            onClick={onLoadOlder}
                            disabled={loading}
                            className="cursor-pointer text-xs font-semibold text-blue-600 hover:underline disabled:opacity-50"
                        >
                            {loading ? "Đang tải..." : "Xem tin nhắn cũ hơn"}
                        </button>
                    </div>
                )}
                {!loaded && (
                    <div className="flex justify-center py-8">
                        <Loader2 size={20} className="animate-spin text-blue-600" />
                    </div>
                )}
                {loaded && messages.length === 0 && empty(setDraft)}
                {messages.map((message, index) => {
                    const previous = messages[index - 1];
                    const next = messages[index + 1];
                    const day = dayKey(message.createdAt);
                    const isNewDay = !previous || dayKey(previous.createdAt) !== day;
                    return (
                        <Fragment key={message.id}>
                            {isNewDay && <DaySeparator date={message.createdAt} />}
                            <MessageBubble
                                message={message}
                                mine={message.senderId === viewerId}
                                seen={message.id === seenId}
                                showStatus={!showNames}
                                showName={
                                    !!showNames && (isNewDay || previous?.senderId !== message.senderId)
                                }
                                endsCluster={
                                    !next ||
                                    next.senderId !== message.senderId ||
                                    dayKey(next.createdAt) !== day
                                }
                                onDelete={canDelete?.(message) ? () => onDelete?.(message) : undefined}
                            />
                        </Fragment>
                    );
                })}
                {typingText && (
                    <p className="w-fit animate-pulse rounded-2xl bg-white px-3 py-2 text-xs text-slate-400 dark:bg-slate-800">
                        {typingText}
                    </p>
                )}
            </div>

            {disabledReason ? (
                <p className="border-t border-slate-200/80 p-4 text-center text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    {disabledReason}
                </p>
            ) : (
                <form
                    onSubmit={(event) => {
                        event.preventDefault();
                        void send();
                    }}
                    className="flex items-end gap-2 border-t border-slate-200/80 p-3 dark:border-slate-800"
                >
                    <textarea
                        rows={1}
                        value={draft}
                        maxLength={2000}
                        aria-label="Nhập tin nhắn"
                        placeholder="Nhập tin nhắn..."
                        title="Enter để gửi, Shift+Enter để xuống dòng"
                        onChange={(event) => {
                            setDraft(event.target.value);
                            typing.type();
                        }}
                        onKeyDown={(event) => {
                            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                                event.preventDefault();
                                void send();
                            }
                        }}
                        className="field-sizing-content max-h-32 flex-1 resize-none rounded-xl bg-slate-100 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/50 dark:bg-slate-800"
                    />
                    <button
                        type="submit"
                        aria-label="Gửi"
                        disabled={!draft.trim() || sending}
                        className="cursor-pointer rounded-xl bg-blue-600 p-2.5 text-white hover:bg-blue-500 disabled:opacity-50"
                    >
                        {sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
                    </button>
                </form>
            )}
        </>
    );
}

const dayKey = (value: string) => new Date(value).toDateString();

function DaySeparator({ date }: { date: string }) {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    let label = new Date(date).toLocaleDateString("vi-VN", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
    });
    if (dayKey(date) === new Date().toDateString()) label = "Hôm nay";
    else if (dayKey(date) === yesterday.toDateString()) label = "Hôm qua";
    return (
        <div className="flex items-center gap-3 py-2">
            <span className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
            <span className="text-[11px] font-semibold text-slate-400">{label}</span>
            <span className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
        </div>
    );
}

/** Tin liên tiếp của một người gom thành cụm: ảnh và giờ chỉ hiện ở tin cuối cụm. */
function MessageBubble({
    message,
    mine,
    seen,
    showStatus,
    showName,
    endsCluster,
    onDelete,
}: {
    message: ThreadMessage;
    mine: boolean;
    seen: boolean;
    showStatus: boolean;
    showName: boolean;
    endsCluster: boolean;
    onDelete?: () => void;
}) {
    const sentAt = new Date(message.createdAt);
    return (
        <div className={cn("group flex items-end gap-2", mine && "justify-end", endsCluster && "pb-1.5")}>
            {!mine && (
                <div className="mb-4 w-7 shrink-0 self-end">
                    {endsCluster && (
                        <UserAvatar src={message.senderAvatar} name={message.senderName} size={28} />
                    )}
                </div>
            )}
            <div className={cn("flex min-w-0 max-w-[75%] flex-col", mine ? "items-end" : "items-start")}>
                {showName && !mine && (
                    <span className="px-1 pb-0.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        {message.senderName}
                    </span>
                )}
                <div className={cn("flex items-center gap-1.5", mine && "flex-row-reverse")}>
                    <div
                        title={sentAt.toLocaleString("vi-VN")}
                        className={cn(
                            "whitespace-pre-wrap wrap-anywhere rounded-2xl px-3.5 py-2 text-sm leading-relaxed",
                            mine
                                ? "bg-blue-600 text-white [&_a]:text-white [&_a]:underline"
                                : "border border-slate-200/70 bg-white text-slate-800 dark:border-slate-700/60 dark:bg-slate-800 dark:text-slate-100",
                            endsCluster && (mine ? "rounded-br-md" : "rounded-bl-md"),
                        )}
                    >
                        <PostContent text={message.content} symbols={[]} />
                    </div>
                    {onDelete && (
                        <button
                            type="button"
                            aria-label="Xóa tin nhắn"
                            onClick={onDelete}
                            className="cursor-pointer p-1 text-slate-400 opacity-0 hover:text-rose-500 focus-visible:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100"
                        >
                            <Trash2 size={14} />
                        </button>
                    )}
                </div>
                {endsCluster && (
                    <span className="mt-0.5 flex items-center gap-1 px-1 text-[10px] text-slate-400">
                        {sentAt.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}
                        {mine &&
                            showStatus &&
                            (seen ? <CheckCheck size={12} className="text-blue-500" /> : <Check size={12} />)}
                        {seen && "Đã xem"}
                    </span>
                )}
            </div>
        </div>
    );
}
