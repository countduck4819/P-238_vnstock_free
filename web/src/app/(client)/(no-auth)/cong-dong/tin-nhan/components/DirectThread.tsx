"use client";

import { useEffect, useMemo } from "react";
import Link from "next/link";
import { useAppDispatch, useAppSelector } from "@/redux/hooks";
import { memberPath } from "@/share/components/community/types";
import UserAvatar from "@/share/components/UserAvatar";
import { useRealtime } from "@/share/realtime/RealtimeProvider";
import { fetchMessages } from "@/store/community-chat/community-chat.api";
import type { Conversation } from "@/store/community-chat/community-chat.reducer";
import AvatarWithPresence from "./AvatarWithPresence";
import ChatThread from "./ChatThread";

const QUICK_GREETINGS = ["Chào bạn 👋", "Bạn đang theo dõi mã nào?", "Cho mình hỏi về nhận định của bạn"];

/** Tin nhắn riêng giữa hai người. */
export default function DirectThread({
    conversation,
    viewerId,
    online,
    onBack,
}: {
    conversation: Conversation;
    viewerId: number;
    online: boolean;
    onBack: () => void;
}) {
    const dispatch = useAppDispatch();
    const { connected, sendMessage, markRead, setTyping } = useRealtime();
    const thread = useAppSelector((state) => state.communityChat.threads[conversation.id]);
    const isTyping = useAppSelector((state) => state.communityChat.typing[conversation.id]);
    const { id, partner, unreadCount } = conversation;

    // Tải khi mở và tải lại mỗi lần nối lại, để không sót tin lúc mất mạng.
    useEffect(() => {
        dispatch(fetchMessages({ conversationId: id }));
    }, [dispatch, id, connected]);

    // Opening the conversation, or receiving while it is open, marks it read.
    useEffect(() => {
        if (unreadCount > 0) markRead(id);
    }, [id, unreadCount, markRead]);

    const messages = useMemo(
        () =>
            (thread?.items ?? []).map((message) => ({
                ...message,
                senderName: partner.name,
                senderAvatar: partner.avatar,
            })),
        [thread?.items, partner.name, partner.avatar],
    );

    return (
        <ChatThread
            header={
                <Link href={memberPath(partner.id)} className="flex min-w-0 items-center gap-3">
                    <AvatarWithPresence member={partner} online={online} />
                    <span className="min-w-0">
                        <span className="block truncate text-sm font-bold">{partner.name}</span>
                        <span className="block text-[11px] text-slate-400">
                            {online ? "Đang hoạt động" : partner.badge}
                        </span>
                    </span>
                </Link>
            }
            messages={messages}
            viewerId={viewerId}
            loaded={!!thread?.loaded}
            loading={!!thread?.loading}
            hasMore={!!thread?.hasMore}
            typingText={isTyping ? `${partner.name} đang soạn tin...` : undefined}
            seenId={thread?.items.findLast((message) => message.senderId === viewerId && message.readAt)?.id}
            empty={(fillDraft) => (
                <div className="flex flex-col items-center gap-2 py-10 text-center">
                    <UserAvatar src={partner.avatar} name={partner.name} size={64} />
                    <p className="text-sm font-bold">{partner.name}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Hãy gửi lời chào đầu tiên</p>
                    <div className="mt-1 flex flex-wrap justify-center gap-2">
                        {QUICK_GREETINGS.map((text) => (
                            <button
                                key={text}
                                type="button"
                                onClick={() => fillDraft(text)}
                                className="cursor-pointer rounded-full border border-blue-200 px-3 py-1.5 text-xs font-semibold text-blue-600 hover:bg-blue-50 dark:border-blue-900 dark:text-blue-400 dark:hover:bg-blue-950/50"
                            >
                                {text}
                            </button>
                        ))}
                    </div>
                </div>
            )}
            onBack={onBack}
            onLoadOlder={() =>
                dispatch(fetchMessages({ conversationId: id, beforeId: messages[0]?.id }))
            }
            onSend={(content) => sendMessage(id, content)}
            onTyping={(typing) => setTyping(id, typing)}
        />
    );
}
