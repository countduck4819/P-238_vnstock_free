"use client";

import { useEffect, useState } from "react";

const INDICES = [
    { code: "VNINDEX", source: "VNINDEX", name: "Chỉ số VN-Index", exchange: "HOSE" },
    { code: "HNXINDEX", source: "HNXINDEX", name: "Chỉ số HNX-Index", exchange: "HNX" },
    // TradingView gọi là UPINDEX, vnstock gọi là UPCOMINDEX.
    { code: "UPINDEX", source: "UPCOMINDEX", name: "Chỉ số UPCoM", exchange: "UPCOM" },
    { code: "VN30", source: "VN30", name: "Chỉ số VN30", exchange: "HOSE" },
];

const EMPTY = "—";

export interface MarketIndex {
    code: string;
    name: string;
    exchange: string;
    value: string;
    change: string;
}

/** Chỉ số thị trường phiên gần nhất; chưa có dữ liệu thì hiện "—", không bịa số. */
export function useMarketIndices(): MarketIndex[] {
    const [quotes, setQuotes] = useState<Record<string, { price: number; change: number }>>({});

    useEffect(() => {
        const controller = new AbortController();
        fetch("/api/stocks/overview", { signal: controller.signal })
            .then((res) => (res.ok ? res.json() : null))
            .then((json) => setQuotes(json?.data ?? {}))
            .catch(() => {
                // Giữ "—" khi chưa lấy được dữ liệu.
            });
        return () => controller.abort();
    }, []);

    return INDICES.map(({ source, ...index }) => {
        const quote = quotes[source];
        if (!quote?.price) return { ...index, value: EMPTY, change: EMPTY };
        const change = Number(quote.change);
        return {
            ...index,
            value: Number(quote.price).toLocaleString("vi-VN", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
            }),
            change: `${change > 0 ? "+" : ""}${change.toFixed(2)}%`,
        };
    });
}
