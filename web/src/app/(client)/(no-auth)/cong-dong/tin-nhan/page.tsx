"use client";

import { Suspense, useCallback, useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, MessageCircle, Wifi, WifiOff } from "lucide-react";
import { useAuth } from "@/auth/AuthProvider";
import { cn } from "@/lib/utils";
import { useAppDispatch, useAppSelector } from "@/redux/hooks";
import { useRealtime } from "@/share/realtime/RealtimeProvider";
import { openConversation } from "@/store/community-chat/community-chat.api";
import ChatSidebar, { ChatTarget } from "./components/ChatSidebar";
import DirectThread from "./components/DirectThread";
import GroupThread from "./components/GroupThread";

const PATH = "/cong-dong/tin-nhan";

export default function MessagesPage() {
    return (
        <Suspense>
            <Messenger />
        </Suspense>
    );
}

function Messenger() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const dispatch = useAppDispatch();
    const { user, loading: authLoading } = useAuth();
    const { connected } = useRealtime();
    const { conversations, onlineUserIds } = useAppSelector((state) => state.communityChat);
    const chats = useAppSelector((state) => state.groupChat.chats);

    // ?c= hội thoại riêng, ?g= chat nhóm, ?userId= mở hội thoại với một người.
    const conversation = conversations.find((item) => item.id === Number(searchParams.get("c")));
    const chat = chats.find((item) => item.id === Number(searchParams.get("g")));
    const recipientId = Number(searchParams.get("userId")) || null;
    const isOpen = !!conversation || !!chat;

    const select = useCallback(
        ({ kind, id }: ChatTarget) => router.replace(`${PATH}?${kind === "group" ? "g" : "c"}=${id}`),
        [router],
    );

    useEffect(() => {
        if (!recipientId || !user?.id) return;
        dispatch(openConversation(recipientId))
            .unwrap()
            .then(({ id }) => select({ kind: "direct", id }))
            .catch(() => router.replace(PATH));
    }, [dispatch, recipientId, user?.id, select, router]);

    if (!user) {
        if (authLoading) return null;
        return (
            <div className="flex min-h-[70vh] flex-col items-center justify-center gap-3 px-4 text-center">
                <MessageCircle size={40} className="text-blue-500" />
                <p className="font-semibold">Đăng nhập để nhắn tin với các nhà đầu tư khác</p>
                <Link
                    href="/login"
                    className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500"
                >
                    Đăng nhập
                </Link>
            </div>
        );
    }

    let active: ChatTarget | null = null;
    if (chat) active = { kind: "group", id: chat.id };
    else if (conversation) active = { kind: "direct", id: conversation.id };
    const close = () => router.replace(PATH);

    return (
        <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
            <div className="mx-auto max-w-[1200px] sm:p-4">
                <div
                    className={cn(
                        "items-center justify-between px-4 py-3 sm:px-0 sm:pt-0",
                        isOpen ? "hidden md:flex" : "flex",
                    )}
                >
                    <Link
                        href="/cong-dong"
                        className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-blue-600 dark:text-slate-300"
                    >
                        <ArrowLeft size={16} /> Cộng đồng
                    </Link>
                    <span
                        className={cn(
                            "inline-flex items-center gap-1 text-[11px] font-semibold",
                            connected ? "text-emerald-600" : "text-amber-600",
                        )}
                    >
                        {connected ? <Wifi size={13} /> : <WifiOff size={13} />}
                        {connected ? "Trực tuyến" : "Đang kết nối lại..."}
                    </span>
                </div>

                <div
                    className={cn(
                        "grid grid-cols-1 overflow-hidden border-y border-slate-200/80 bg-white shadow-sm sm:h-[calc(100dvh-8.5rem)] sm:rounded-2xl sm:border md:grid-cols-[320px_1fr] dark:border-slate-800 dark:bg-slate-900",
                        isOpen ? "h-[calc(100dvh-4.1rem-1px)]" : "h-[calc(100dvh-7.2rem)]",
                    )}
                >
                    <aside
                        className={cn(
                            "min-h-0 flex-col border-r border-slate-200/80 dark:border-slate-800",
                            isOpen ? "hidden md:flex" : "flex",
                        )}
                    >
                        <ChatSidebar
                            viewerId={user.id}
                            active={active}
                            onSelect={select}
                            onPickMember={(memberId) => router.replace(`${PATH}?userId=${memberId}`)}
                        />
                    </aside>

                    <section className={cn("min-h-0 min-w-0 flex-col", isOpen ? "flex" : "hidden md:flex")}>
                        {chat ? (
                            <GroupThread key={`g${chat.id}`} chat={chat} viewerId={user.id} onBack={close} />
                        ) : conversation ? (
                            <DirectThread
                                key={`c${conversation.id}`}
                                conversation={conversation}
                                viewerId={user.id}
                                online={onlineUserIds.includes(conversation.partner.id)}
                                onBack={close}
                            />
                        ) : (
                            <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center text-slate-400">
                                <MessageCircle size={40} className="text-slate-300 dark:text-slate-700" />
                                <p className="text-sm font-semibold">Chọn một hội thoại để bắt đầu nhắn tin</p>
                            </div>
                        )}
                    </section>
                </div>
            </div>
        </div>
    );
}
