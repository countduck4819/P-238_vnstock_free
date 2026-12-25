"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Bell, BellOff, Settings, Users } from "lucide-react";
import { useAppDispatch, useAppSelector } from "@/redux/hooks";
import { groupPath } from "@/share/components/community/types";
import { useRealtime } from "@/share/realtime/RealtimeProvider";
import {
    deleteGroupMessage,
    fetchGroupMessages,
    setGroupChatMuted,
} from "@/store/group-chat/group-chat.api";
import { GroupChat, groupMessageDeleted } from "@/store/group-chat/group-chat.reducer";
import ChatThread from "./ChatThread";

const iconClass =
    "cursor-pointer rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800";

function disabledReason(chat: GroupChat) {
    if (chat.mutedUntil && new Date(chat.mutedUntil) > new Date()) {
        return `Quản trị nhóm đã cấm bạn nhắn tới ${new Date(chat.mutedUntil).toLocaleString("vi-VN")}.`;
    }
    if (chat.onlyManagersChat && !chat.canModerate) return "Chỉ quản trị nhóm được nhắn trong nhóm này.";
    return undefined;
}

/** Phòng chat của một hội nhóm. */
export default function GroupThread({
    chat,
    viewerId,
    onBack,
}: {
    chat: GroupChat;
    viewerId: number;
    onBack: () => void;
}) {
    const dispatch = useAppDispatch();
    const { connected, sendGroupMessage, markGroupRead, setGroupTyping } = useRealtime();
    const thread = useAppSelector((state) => state.groupChat.threads[chat.id]);
    const typingIds = useAppSelector((state) => state.groupChat.typing[chat.id]);
    const messages = thread?.items ?? [];
    const lastId = messages.at(-1)?.id;

    useEffect(() => {
        dispatch(fetchGroupMessages({ groupId: chat.id }));
    }, [dispatch, chat.id, connected]);

    useEffect(() => {
        if (chat.unreadCount > 0 && lastId) markGroupRead(chat.id, lastId);
    }, [chat.id, chat.unreadCount, lastId, markGroupRead]);

    const typers = (typingIds ?? []).map(
        (id) => messages.findLast((message) => message.senderId === id)?.senderName ?? "Một thành viên",
    );
    const typingText =
        typers.length > 2
            ? "Nhiều người đang soạn tin..."
            : typers.length > 0
              ? `${typers.join(" và ")} đang soạn tin...`
              : undefined;

    const remove = async (messageId: number) => {
        if (!window.confirm("Xóa tin nhắn này với mọi người?")) return;
        try {
            await deleteGroupMessage(chat.id, messageId);
            dispatch(groupMessageDeleted({ groupId: chat.id, messageId }));
        } catch {
            // api đã hiện thông báo lỗi.
        }
    };

    return (
        <ChatThread
            header={
                <>
                    <Link href={groupPath(chat.id)} className="flex min-w-0 flex-1 items-center gap-3">
                        <GroupIcon />
                        <span className="min-w-0">
                            <span className="block truncate text-sm font-bold">{chat.name}</span>
                            <span className="block text-[11px] text-slate-400">
                                {chat.membersCount} thành viên
                            </span>
                        </span>
                    </Link>
                    <button
                        type="button"
                        aria-label={chat.chatMuted ? "Bật báo tin nhắn" : "Tắt báo tin nhắn"}
                        title={chat.chatMuted ? "Bật báo tin nhắn" : "Tắt báo tin nhắn"}
                        onClick={() => dispatch(setGroupChatMuted({ groupId: chat.id, muted: !chat.chatMuted }))}
                        className={iconClass}
                    >
                        {chat.chatMuted ? <BellOff size={17} /> : <Bell size={17} />}
                    </button>
                    <Link
                        href={groupPath(chat.id)}
                        aria-label="Thành viên và cài đặt nhóm"
                        title="Thành viên và cài đặt nhóm"
                        className={iconClass}
                    >
                        <Settings size={17} />
                    </Link>
                </>
            }
            messages={messages}
            viewerId={viewerId}
            loaded={!!thread?.loaded}
            loading={!!thread?.loading}
            hasMore={!!thread?.hasMore}
            typingText={typingText}
            showNames
            disabledReason={disabledReason(chat)}
            empty={() => (
                <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                    Chưa có tin nhắn nào trong nhóm.
                </p>
            )}
            canDelete={(message) => message.senderId === viewerId || chat.canModerate}
            onDelete={(message) => remove(message.id)}
            onBack={onBack}
            onLoadOlder={() => dispatch(fetchGroupMessages({ groupId: chat.id, beforeId: messages[0]?.id }))}
            onSend={(content) => sendGroupMessage(chat.id, content)}
            onTyping={(typing) => setGroupTyping(chat.id, typing)}
        />
    );
}

export function GroupIcon() {
    return (
        <span className="flex size-[38px] shrink-0 items-center justify-center rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
            <Users size={18} />
        </span>
    );
}
