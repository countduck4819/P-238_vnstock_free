"use client";

import { ReactNode, useEffect, useState } from "react";
import { BellOff, Loader2, Search, UsersRound } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAppSelector } from "@/redux/hooks";
import { formatRelativeTime } from "@/share/components/community/formatRelativeTime";
import { useWatch } from "@/share/realtime/RealtimeProvider";
import { searchMembers } from "@/store/community-chat/community-chat.api";
import type { ChatMember } from "@/store/community-chat/community-chat.reducer";
import GroupFormDialog from "../../components/GroupFormDialog";
import AvatarWithPresence from "./AvatarWithPresence";
import { GroupIcon } from "./GroupThread";

export type ChatTarget = { kind: "direct" | "group"; id: number };

const FILTERS = [
    { value: "all", label: "Tất cả" },
    { value: "direct", label: "Cá nhân" },
    { value: "group", label: "Nhóm" },
] as const;

interface ChatEntry extends ChatTarget {
    title: string;
    icon: ReactNode;
    preview: string;
    at: string | null;
    unread: number;
    muted?: boolean;
}

/** Danh sách hội thoại riêng và chat nhóm, tin mới nhất ở trên. */
export default function ChatSidebar({
    viewerId,
    active,
    onSelect,
    onPickMember,
}: {
    viewerId: number;
    active: ChatTarget | null;
    onSelect: (target: ChatTarget) => void;
    onPickMember: (memberId: number) => void;
}) {
    const { conversations, conversationsLoaded, onlineUserIds } = useAppSelector(
        (state) => state.communityChat,
    );
    const { chats, loaded: chatsLoaded } = useAppSelector((state) => state.groupChat);
    const [filter, setFilter] = useState<(typeof FILTERS)[number]["value"]>("all");
    const [keyword, setKeyword] = useState("");
    const term = keyword.trim();
    useWatch({ memberIds: conversations.map((conversation) => conversation.partner.id) });

    const entries: ChatEntry[] = [
        ...conversations.map((conversation) => ({
            kind: "direct" as const,
            id: conversation.id,
            title: conversation.partner.name,
            icon: (
                <AvatarWithPresence
                    member={conversation.partner}
                    online={onlineUserIds.includes(conversation.partner.id)}
                />
            ),
            preview: conversation.lastMessagePreview
                ? `${conversation.lastSenderId === viewerId ? "Bạn: " : ""}${conversation.lastMessagePreview}`
                : "Bắt đầu cuộc trò chuyện",
            at: conversation.lastMessageAt,
            unread: conversation.unreadCount,
        })),
        ...chats.map((chat) => ({
            kind: "group" as const,
            id: chat.id,
            title: chat.name,
            icon: <GroupIcon />,
            preview: chat.lastMessage
                ? `${chat.lastMessage.senderId === viewerId ? "Bạn" : chat.lastMessage.senderName}: ${chat.lastMessage.content}`
                : "Chưa có tin nhắn",
            at: chat.lastMessage?.createdAt ?? null,
            unread: chat.unreadCount,
            muted: chat.chatMuted,
        })),
    ]
        .filter((entry) => filter === "all" || entry.kind === filter)
        .sort((a, b) => (b.at ?? "").localeCompare(a.at ?? ""));
    const isLoading = !conversationsLoaded || !chatsLoaded;

    return (
        <>
            <div className="space-y-2.5 border-b border-slate-200/80 p-3 dark:border-slate-800">
                <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold">Tin nhắn</h2>
                    <GroupFormDialog onSaved={(group) => onSelect({ kind: "group", id: group.id })}>
                        <button
                            type="button"
                            className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
                        >
                            <UsersRound size={14} /> Tạo nhóm chat
                        </button>
                    </GroupFormDialog>
                </div>
                <div className="relative">
                    <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                        type="search"
                        value={keyword}
                        maxLength={100}
                        aria-label="Tìm thành viên"
                        placeholder="Tìm thành viên để nhắn tin..."
                        onChange={(event) => setKeyword(event.target.value)}
                        className="w-full rounded-xl bg-slate-100 py-2 pl-8 pr-3 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/50 dark:bg-slate-800"
                    />
                </div>
                <div className="flex gap-1">
                    {FILTERS.map(({ value, label }) => (
                        <button
                            key={value}
                            type="button"
                            aria-pressed={filter === value}
                            onClick={() => setFilter(value)}
                            className={cn(
                                "cursor-pointer rounded-full px-3 py-1 text-xs font-semibold",
                                filter === value
                                    ? "bg-blue-600 text-white"
                                    : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800",
                            )}
                        >
                            {label}
                        </button>
                    ))}
                </div>
            </div>

            <div className="flex-1 overflow-y-auto">
                {term ? (
                    <MemberResults
                        key={term}
                        term={term}
                        onPick={(memberId) => {
                            setKeyword("");
                            onPickMember(memberId);
                        }}
                    />
                ) : entries.length === 0 ? (
                    isLoading ? (
                        <Spinner />
                    ) : (
                        <Note>Chưa có hội thoại nào. Tìm một thành viên hoặc tạo nhóm chat để bắt đầu.</Note>
                    )
                ) : (
                    entries.map((entry) => (
                        <button
                            key={`${entry.kind}:${entry.id}`}
                            type="button"
                            onClick={() => onSelect({ kind: entry.kind, id: entry.id })}
                            className={cn(
                                "flex w-full cursor-pointer items-center gap-3 px-3 py-2.5 text-left transition-colors",
                                active?.kind === entry.kind && active.id === entry.id
                                    ? "bg-blue-50 dark:bg-blue-950/50"
                                    : "hover:bg-slate-50 dark:hover:bg-slate-800/60",
                            )}
                        >
                            {entry.icon}
                            <span className="min-w-0 flex-1">
                                <span className="flex items-center justify-between gap-2">
                                    <span className="truncate text-sm font-semibold">{entry.title}</span>
                                    {entry.at && (
                                        <span className="shrink-0 text-[10px] text-slate-400">
                                            {formatRelativeTime(entry.at)}
                                        </span>
                                    )}
                                </span>
                                <span className="flex items-center justify-between gap-2">
                                    <span
                                        className={cn(
                                            "truncate text-xs",
                                            entry.unread > 0
                                                ? "font-bold text-slate-900 dark:text-white"
                                                : "text-slate-500 dark:text-slate-400",
                                        )}
                                    >
                                        {entry.preview}
                                    </span>
                                    {entry.muted && (
                                        <BellOff size={12} aria-label="Đã tắt báo" className="shrink-0 text-slate-400" />
                                    )}
                                    {entry.unread > 0 && (
                                        <span
                                            className={cn(
                                                "flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 text-[10px] font-bold text-white",
                                                entry.muted ? "bg-slate-400" : "bg-rose-500",
                                            )}
                                        >
                                            {entry.unread > 99 ? "99+" : entry.unread}
                                        </span>
                                    )}
                                </span>
                            </span>
                        </button>
                    ))
                )}
            </div>
        </>
    );
}

function MemberResults({ term, onPick }: { term: string; onPick: (memberId: number) => void }) {
    const onlineUserIds = useAppSelector((state) => state.communityChat.onlineUserIds);
    const [members, setMembers] = useState<ChatMember[] | null>(null);

    useEffect(() => {
        let active = true;
        const timer = setTimeout(() => {
            searchMembers(term)
                .then((result) => active && setMembers(result))
                .catch(() => active && setMembers([]));
        }, 300);
        return () => {
            active = false;
            clearTimeout(timer);
        };
    }, [term]);

    if (!members) return <Spinner />;
    if (members.length === 0) return <Note>Không tìm thấy thành viên phù hợp</Note>;
    return members.map((member) => (
        <button
            key={member.id}
            type="button"
            onClick={() => onPick(member.id)}
            className="flex w-full cursor-pointer items-center gap-3 px-3 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60"
        >
            <AvatarWithPresence member={member} online={onlineUserIds.includes(member.id)} />
            <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">{member.name}</span>
                <span className="block truncate text-[11px] text-slate-400">{member.badge}</span>
            </span>
        </button>
    ));
}

function Note({ children }: { children: ReactNode }) {
    return <p className="px-6 py-8 text-center text-xs text-slate-400">{children}</p>;
}

function Spinner() {
    return (
        <div className="flex justify-center py-8">
            <Loader2 size={20} className="animate-spin text-blue-600" />
        </div>
    );
}
