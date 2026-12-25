"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { api, API_BASE, getCookie } from "@/utils/axiosInstance";
import { cn } from "@/lib/utils";
import { useRealtime, useServerEvent } from "@/share/realtime/RealtimeProvider";
import { ServerEvent } from "@/share/realtime/socket";

/** Thông báo mới tới qua socket; tải lại định kỳ chỉ để phòng khi mất kết nối. */
const POLL_INTERVAL_MS = 5 * 60_000;
const MAX_ITEMS = 30;

interface NotificationItem {
    id: number;
    title: string;
    body?: string | null;
    link?: string | null;
    readAt?: string | null;
    createdAt: string;
}

/** Chuông thông báo: cảnh báo giá, tương tác và hội nhóm, hiện ngay khi có. */
export default function NotificationBell() {
    const router = useRouter();
    const [open, setOpen] = useState(false);
    const [items, setItems] = useState<NotificationItem[]>([]);
    const [unread, setUnread] = useState(0);
    const { connected } = useRealtime();

    useServerEvent<NotificationItem>(ServerEvent.NOTIFICATION_NEW, (item) => {
        setItems((prev) => [item, ...prev.filter(({ id }) => id !== item.id)].slice(0, MAX_ITEMS));
        setUnread((prev) => prev + 1);
    });

    const load = useCallback(async () => {
        const token = getCookie("accessToken");
        if (!token || document.hidden) return;
        try {
            // Dùng fetch thay vì api: tải nền thất bại không nên bật toast lỗi.
            const res = await fetch(`${API_BASE}/notifications`, {
                headers: { Authorization: `Bearer ${token}` },
            });
            if (!res.ok) return;
            const { data } = await res.json();
            setItems(data.items);
            setUnread(data.unread);
        } catch {
            // Lần sau thử lại.
        }
    }, []);

    useEffect(() => {
        const first = setTimeout(load, 0);
        const timer = setInterval(load, POLL_INTERVAL_MS);
        return () => {
            clearTimeout(first);
            clearInterval(timer);
        };
    }, [load, connected]);

    const handleOpenChange = async (next: boolean) => {
        setOpen(next);
        if (!next || unread === 0) return;
        try {
            await api.post("/notifications/read");
            setUnread(0);
        } catch {
            // api đã hiện thông báo lỗi.
        }
    };

    return (
        <Popover open={open} onOpenChange={handleOpenChange}>
            <PopoverTrigger asChild>
                <button
                    type="button"
                    aria-label={unread ? `Thông báo, ${unread} chưa đọc` : "Thông báo"}
                    className="relative cursor-pointer rounded-xl p-2 text-slate-600 transition-colors hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                    <Bell size={18} />
                    {unread > 0 && (
                        <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                            {unread > 9 ? "9+" : unread}
                        </span>
                    )}
                </button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-80 overflow-hidden rounded-2xl p-0">
                <p className="border-b px-4 py-3 text-sm font-bold">Thông báo</p>
                <div className="max-h-96 divide-y overflow-y-auto">
                    {items.length === 0 && (
                        <p className="px-4 py-8 text-center text-sm text-slate-500">Chưa có thông báo</p>
                    )}
                    {items.map((item) => (
                        <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                                setOpen(false);
                                if (item.link) router.push(item.link);
                            }}
                            className={cn(
                                "block w-full cursor-pointer px-4 py-3 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/60",
                                !item.readAt && "bg-indigo-50/60 dark:bg-indigo-950/30",
                            )}
                        >
                            <p className="text-sm font-semibold">{item.title}</p>
                            {item.body && (
                                <p className="mt-0.5 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                                    {item.body}
                                </p>
                            )}
                            <p className="mt-1 text-[11px] text-slate-400">
                                {new Date(item.createdAt).toLocaleString("vi-VN")}
                            </p>
                        </button>
                    ))}
                </div>
            </PopoverContent>
        </Popover>
    );
}
