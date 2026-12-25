"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { BellPlus, Trash2 } from "lucide-react";
import { useAppSelector } from "@/redux/hooks";
import { api } from "@/utils/axiosInstance";
import {
    changeColor,
    formatDate,
    formatNumber,
    formatPercent,
} from "@/share/components/market/format";
import { EmptyState, PageShell, Panel, primaryButtonClass } from "@/share/components/market/Panel";
import PriceAlertDialog from "@/share/components/market/PriceAlertDialog";
import type { StockQuote } from "@/share/components/market/types";
import WatchButton from "@/share/components/market/WatchButton";
import { cn } from "@/lib/utils";

interface WatchItem {
    symbol: string;
    name: string;
    quote: StockQuote | null;
}

interface PriceAlert {
    id: number;
    symbol: string;
    direction: "ABOVE" | "BELOW";
    targetPrice: number;
    status: "ACTIVE" | "TRIGGERED";
    triggeredAt: string | null;
    triggeredPrice: number | null;
    currentPrice: number | null;
}

export default function WatchlistPage() {
    const watchedSymbols = useAppSelector((state) => state.watchlist.symbols);
    const [items, setItems] = useState<WatchItem[] | null>(null);
    const [alerts, setAlerts] = useState<PriceAlert[] | null>(null);

    const loadAlerts = useCallback(async () => {
        try {
            const res = await api.get("/price-alerts");
            setAlerts(res.data.data);
        } catch {
            setAlerts((prev) => prev ?? []);
        }
    }, []);

    useEffect(() => {
        let active = true;
        api.get("/watchlist/quotes")
            .then((res) => active && setItems(res.data.data))
            .catch(() => active && setItems((prev) => prev ?? []));
        return () => {
            active = false;
        };
    }, [watchedSymbols]);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- setState chạy sau khi API trả lời
        void loadAlerts();
    }, [loadAlerts]);

    const removeAlert = async (id: number) => {
        try {
            await api.delete(`/price-alerts/${id}`);
            setAlerts((prev) => prev?.filter((alert) => alert.id !== id) ?? null);
        } catch {
            // api đã hiện thông báo lỗi.
        }
    };

    return (
        <PageShell
            title="Danh sách theo dõi"
            description="Các mã bạn quan tâm và cảnh báo giá theo phiên đóng cửa gần nhất."
            action={
                <PriceAlertDialog onCreated={loadAlerts}>
                    <button type="button" className={primaryButtonClass}>
                        <BellPlus size={16} /> Tạo cảnh báo giá
                    </button>
                </PriceAlertDialog>
            }
        >
            <div className="grid items-start gap-4 lg:grid-cols-[2fr_1fr]">
                <Panel title={`Mã theo dõi (${items?.length ?? 0})`}>
                    {items === null && <EmptyState>Đang tải...</EmptyState>}
                    {items?.length === 0 && (
                        <EmptyState>
                            Chưa theo dõi mã nào. Bấm ngôi sao cạnh mã ở{" "}
                            <Link href="/bang-gia" className="font-semibold text-indigo-600 hover:underline">
                                bảng giá
                            </Link>{" "}
                            để thêm.
                        </EmptyState>
                    )}
                    {!!items?.length && (
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead className="text-xs text-slate-500 dark:text-slate-400">
                                    <tr className="border-b border-slate-200/80 dark:border-slate-800">
                                        <th className="px-4 py-2 text-left font-semibold">Mã</th>
                                        <th className="px-3 text-right font-semibold">Giá</th>
                                        <th className="px-3 text-right font-semibold">+/- %</th>
                                        <th className="px-3 text-right font-semibold">1 tháng</th>
                                        <th className="px-3 text-right font-semibold">RSI(14)</th>
                                        <th className="px-4 text-right font-semibold">Phiên</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 font-mono dark:divide-slate-800/60">
                                    {items.map(({ symbol, name, quote }) => (
                                        <tr key={symbol}>
                                            <td className="px-4 py-2 font-sans">
                                                <div className="flex items-center gap-1.5">
                                                    <WatchButton symbol={symbol} />
                                                    <Link href={`/ma-chung-khoan/${symbol}`}>
                                                        <span className="font-bold text-indigo-600 dark:text-indigo-400">
                                                            {symbol}
                                                        </span>
                                                        <span className="block max-w-64 truncate text-xs text-slate-500 dark:text-slate-400">
                                                            {name}
                                                        </span>
                                                    </Link>
                                                </div>
                                            </td>
                                            <td className={cn("px-3 text-right font-bold", changeColor(quote?.change))}>
                                                {formatNumber(quote?.price)}
                                            </td>
                                            <td className={cn("px-3 text-right font-bold", changeColor(quote?.change))}>
                                                {formatPercent(quote?.change)}
                                            </td>
                                            <td className={cn("px-3 text-right", changeColor(quote?.change1m))}>
                                                {formatPercent(quote?.change1m)}
                                            </td>
                                            <td className="px-3 text-right">{formatNumber(quote?.rsi14, 1)}</td>
                                            <td className="px-4 text-right text-xs text-slate-500">
                                                {formatDate(quote?.time)}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </Panel>

                <Panel title="Cảnh báo giá">
                    {alerts === null && <EmptyState>Đang tải...</EmptyState>}
                    {alerts?.length === 0 && <EmptyState>Chưa có cảnh báo nào.</EmptyState>}
                    <ul className="divide-y divide-slate-100 dark:divide-slate-800/60">
                        {alerts?.map((alert) => (
                            <li key={alert.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                                <div>
                                    <p className="font-semibold">
                                        {alert.symbol} {alert.direction === "ABOVE" ? "≥" : "≤"}{" "}
                                        {formatNumber(alert.targetPrice)}
                                    </p>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                        {alert.status === "TRIGGERED"
                                            ? `Đã chạm ${formatNumber(alert.triggeredPrice)} lúc ${new Date(
                                                  alert.triggeredAt ?? "",
                                              ).toLocaleString("vi-VN")}`
                                            : `Đang chờ, giá hiện tại ${formatNumber(alert.currentPrice)}`}
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    aria-label={`Xóa cảnh báo ${alert.symbol}`}
                                    onClick={() => removeAlert(alert.id)}
                                    className="cursor-pointer rounded-md p-1.5 text-slate-400 hover:text-rose-500"
                                >
                                    <Trash2 size={16} />
                                </button>
                            </li>
                        ))}
                    </ul>
                </Panel>
            </div>
        </PageShell>
    );
}
