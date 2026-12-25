import { TrendingDown, TrendingUp } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Stance } from "@/store/community/community.reducer";

/** Nhãn tâm lý của người viết; bài không gắn nhãn thì không hiện gì. */
export default function SentimentBadge({ stance }: { stance: Stance }) {
    if (stance !== "BUY" && stance !== "SELL") return null;
    const positive = stance === "BUY";
    const Icon = positive ? TrendingUp : TrendingDown;
    return (
        <span
            className={cn(
                "inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold",
                positive
                    ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                    : "bg-rose-500/10 text-rose-600 dark:text-rose-400",
            )}
        >
            <Icon size={12} /> {positive ? "Tích cực" : "Tiêu cực"}
        </span>
    );
}
