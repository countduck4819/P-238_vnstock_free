"use client";

import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { useAppSelector } from "@/redux/hooks";
import { selectUnreadTotal } from "@/store/community-chat/community-chat.reducer";
import { selectGroupUnreadTotal } from "@/store/group-chat/group-chat.reducer";

/** Header shortcut to the inbox with the live unread badge. */
export default function MessagesButton() {
    const unread = useAppSelector(selectUnreadTotal) + useAppSelector(selectGroupUnreadTotal);
    return (
        <Link
            href="/cong-dong/tin-nhan"
            aria-label={unread ? `Tin nhắn, ${unread} chưa đọc` : "Tin nhắn"}
            className="relative rounded-xl p-2 text-slate-600 transition-colors hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
        >
            <MessageCircle size={18} />
            {unread > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                    {unread > 9 ? "9+" : unread}
                </span>
            )}
        </Link>
    );
}
