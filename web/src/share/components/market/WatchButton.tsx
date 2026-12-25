"use client";

import { useRouter } from "next/navigation";
import { Star } from "lucide-react";
import { useAuth } from "@/auth/AuthProvider";
import { useAppDispatch, useAppSelector } from "@/redux/hooks";
import { toggleWatchlist } from "@/store/watchlist/watchlist.api";
import { cn } from "@/lib/utils";

/** Ngôi sao thêm/bỏ mã khỏi danh sách theo dõi. */
export default function WatchButton({ symbol, size = 16 }: { symbol: string; size?: number }) {
    const router = useRouter();
    const dispatch = useAppDispatch();
    const { user } = useAuth();
    const { symbols, pending } = useAppSelector((state) => state.watchlist);
    const watching = symbols.includes(symbol);
    const label = watching ? `Bỏ theo dõi ${symbol}` : `Theo dõi ${symbol}`;

    return (
        <button
            type="button"
            title={label}
            aria-label={label}
            aria-pressed={watching}
            disabled={pending.includes(symbol)}
            onClick={() => {
                if (!user) {
                    router.push("/login");
                    return;
                }
                dispatch(toggleWatchlist({ symbol, watching }));
            }}
            className="cursor-pointer rounded-md p-1 text-slate-400 transition-colors hover:text-amber-500 disabled:opacity-50"
        >
            <Star size={size} className={cn(watching && "fill-amber-400 text-amber-500")} />
        </button>
    );
}
