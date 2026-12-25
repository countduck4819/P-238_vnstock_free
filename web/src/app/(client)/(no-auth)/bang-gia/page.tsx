"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight } from "lucide-react";
import { API_BASE } from "@/utils/axiosInstance";
import {
    changeColor,
    formatCompactVnd,
    formatDate,
    formatNumber,
    formatPercent,
} from "@/share/components/market/format";
import { EmptyState, fieldClass, PageShell, Panel } from "@/share/components/market/Panel";
import type { StockQuote } from "@/share/components/market/types";
import WatchButton from "@/share/components/market/WatchButton";
import { cn } from "@/lib/utils";

interface Summary {
    asOf: string | null;
    coverage: number;
    breadth: { up: number; down: number; unchanged: number };
    totalValue: number;
    gainers: StockQuote[];
    losers: StockQuote[];
    mostActive: StockQuote[];
    indices: { symbol: string; price: number; change: number; time: string }[];
}

interface ScreenerResult {
    data: StockQuote[];
    meta: { page: number; total: number; totalPages: number };
    industries: string[];
}

const EMPTY_FILTERS = {
    keyword: "",
    industry: "",
    minPrice: "",
    maxPrice: "",
    minChange: "",
    maxChange: "",
    minVolume: "",
    minRsi: "",
    maxRsi: "",
    aboveMa20: false,
    aboveMa50: false,
    nearHigh52w: false,
};
type Filters = typeof EMPTY_FILTERS;

const NUMBER_FILTERS: { key: keyof Filters; label: string }[] = [
    { key: "minPrice", label: "Giá từ (nghìn đ)" },
    { key: "maxPrice", label: "Giá đến (nghìn đ)" },
    { key: "minChange", label: "Thay đổi từ (%)" },
    { key: "maxChange", label: "Thay đổi đến (%)" },
    { key: "minVolume", label: "Khối lượng từ" },
    { key: "minRsi", label: "RSI từ" },
    { key: "maxRsi", label: "RSI đến" },
];

const FLAG_FILTERS: { key: keyof Filters; label: string }[] = [
    { key: "aboveMa20", label: "Giá trên MA20" },
    { key: "aboveMa50", label: "Giá trên MA50" },
    { key: "nearHigh52w", label: "Gần đỉnh 52 tuần (≤5%)" },
];

const COLUMNS: { key: string; label: string; sortable?: boolean }[] = [
    { key: "price", label: "Giá", sortable: true },
    { key: "change", label: "+/- %", sortable: true },
    { key: "change1m", label: "1 tháng", sortable: true },
    { key: "volume", label: "Khối lượng", sortable: true },
    { key: "value", label: "GTGD", sortable: true },
    { key: "rsi14", label: "RSI(14)", sortable: true },
    { key: "ma20", label: "MA20" },
    { key: "ma50", label: "MA50" },
    { key: "high52w", label: "Đỉnh 52T" },
    { key: "low52w", label: "Đáy 52T" },
];

function toQuery(filters: Filters, sort: string, order: string, page: number) {
    const params = new URLSearchParams({ sort, order, page: String(page), limit: "50" });
    for (const [key, value] of Object.entries(filters)) {
        if (value !== "" && value !== false) params.set(key, String(value));
    }
    return params.toString();
}

export default function PriceBoardPage() {
    const [summary, setSummary] = useState<Summary | null>(null);
    const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
    const [sort, setSort] = useState("value");
    const [order, setOrder] = useState<"asc" | "desc">("desc");
    const [page, setPage] = useState(1);
    const [result, setResult] = useState<ScreenerResult | null>(null);
    const [error, setError] = useState(false);

    useEffect(() => {
        fetch(`${API_BASE}/market/summary`)
            .then((res) => (res.ok ? res.json() : Promise.reject()))
            .then((json) => setSummary(json.data))
            .catch(() => setError(true));
    }, []);

    useEffect(() => {
        const controller = new AbortController();
        // Chờ người dùng gõ xong rồi mới gọi API.
        const timer = setTimeout(() => {
            fetch(`${API_BASE}/market/screener?${toQuery(filters, sort, order, page)}`, {
                signal: controller.signal,
            })
                .then((res) => (res.ok ? res.json() : Promise.reject()))
                .then((json) => {
                    setResult(json);
                    setError(false);
                })
                .catch(() => {
                    if (!controller.signal.aborted) setError(true);
                });
        }, 250);
        return () => {
            clearTimeout(timer);
            controller.abort();
        };
    }, [filters, sort, order, page]);

    const updateFilter = (key: keyof Filters, value: string | boolean) => {
        setFilters((prev) => ({ ...prev, [key]: value }));
        setPage(1);
    };

    const toggleSort = (key: string) => {
        setOrder(sort === key && order === "desc" ? "asc" : "desc");
        setSort(key);
        setPage(1);
    };

    return (
        <PageShell
            title="Bảng giá và bộ lọc cổ phiếu"
            description={
                summary?.asOf
                    ? `Giá đóng cửa phiên ${formatDate(summary.asOf)}, trên ${summary.coverage} mã đã có dữ liệu.`
                    : "Giá đóng cửa của phiên gần nhất."
            }
        >
            {error && (
                <Panel>
                    <EmptyState>Không tải được dữ liệu thị trường. Vui lòng thử lại sau.</EmptyState>
                </Panel>
            )}

            {summary && (
                <>
                    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                        {summary.indices.map((index) => (
                            <Panel key={index.symbol} className="p-4">
                                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                                    {index.symbol}
                                </p>
                                <p className="mt-1 font-mono text-lg font-bold">{formatNumber(index.price)}</p>
                                <p className={cn("font-mono text-sm font-semibold", changeColor(index.change))}>
                                    {formatPercent(index.change)}
                                </p>
                            </Panel>
                        ))}
                        <Panel className="p-4">
                            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Độ rộng</p>
                            <p className="mt-1 flex flex-wrap gap-x-3 font-mono text-lg font-bold">
                                <span className={changeColor(1)}>{summary.breadth.up} tăng</span>
                                <span className={changeColor(0)}>{summary.breadth.unchanged} đứng</span>
                                <span className={changeColor(-1)}>{summary.breadth.down} giảm</span>
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                GTGD ước tính {formatCompactVnd(summary.totalValue)}
                            </p>
                        </Panel>
                    </div>

                    <div className="grid gap-3 md:grid-cols-3">
                        <TopList title="Tăng mạnh nhất" stocks={summary.gainers} />
                        <TopList title="Giảm mạnh nhất" stocks={summary.losers} />
                        <TopList title="Giá trị giao dịch lớn nhất" stocks={summary.mostActive} showValue />
                    </div>
                </>
            )}

            <Panel
                title="Bộ lọc"
                action={
                    <button
                        type="button"
                        onClick={() => {
                            setFilters(EMPTY_FILTERS);
                            setPage(1);
                        }}
                        className="cursor-pointer text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                    >
                        Xóa bộ lọc
                    </button>
                }
            >
                <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-3 lg:grid-cols-5">
                    <FilterField label="Mã hoặc tên">
                        <input
                            value={filters.keyword}
                            maxLength={100}
                            onChange={(event) => updateFilter("keyword", event.target.value)}
                            className={fieldClass}
                        />
                    </FilterField>
                    <FilterField label="Ngành">
                        <select
                            value={filters.industry}
                            onChange={(event) => updateFilter("industry", event.target.value)}
                            className={fieldClass}
                        >
                            <option value="">Tất cả</option>
                            {result?.industries.map((industry) => (
                                <option key={industry}>{industry}</option>
                            ))}
                        </select>
                    </FilterField>
                    {NUMBER_FILTERS.map(({ key, label }) => (
                        <FilterField key={key} label={label}>
                            <input
                                type="number"
                                step="any"
                                value={String(filters[key])}
                                onChange={(event) => updateFilter(key, event.target.value)}
                                className={fieldClass}
                            />
                        </FilterField>
                    ))}
                    <div className="col-span-full flex flex-wrap gap-x-5 gap-y-2">
                        {FLAG_FILTERS.map(({ key, label }) => (
                            <label key={key} className="flex cursor-pointer items-center gap-2 text-sm">
                                <input
                                    type="checkbox"
                                    checked={Boolean(filters[key])}
                                    onChange={(event) => updateFilter(key, event.target.checked)}
                                    className="size-4 accent-indigo-600"
                                />
                                {label}
                            </label>
                        ))}
                    </div>
                </div>
            </Panel>

            <Panel
                title={result ? `${result.meta.total} mã phù hợp` : "Đang tải..."}
                action={
                    result &&
                    result.meta.totalPages > 1 && (
                        <div className="flex items-center gap-2 text-xs">
                            <PageButton label="Trang trước" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                                <ChevronLeft size={16} />
                            </PageButton>
                            Trang {result.meta.page}/{result.meta.totalPages}
                            <PageButton
                                label="Trang sau"
                                disabled={page >= result.meta.totalPages}
                                onClick={() => setPage(page + 1)}
                            >
                                <ChevronRight size={16} />
                            </PageButton>
                        </div>
                    )
                }
            >
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead className="text-xs text-slate-500 dark:text-slate-400">
                            <tr className="border-b border-slate-200/80 dark:border-slate-800">
                                <th className="px-4 py-2 text-left font-semibold">Mã</th>
                                {COLUMNS.map(({ key, label, sortable }) => (
                                    <th
                                        key={key}
                                        aria-sort={
                                            sort !== key ? undefined : order === "asc" ? "ascending" : "descending"
                                        }
                                        className="whitespace-nowrap px-3 py-2 text-right font-semibold"
                                    >
                                        {sortable ? (
                                            <button
                                                type="button"
                                                onClick={() => toggleSort(key)}
                                                className="inline-flex cursor-pointer items-center gap-1 hover:text-indigo-600"
                                            >
                                                {label}
                                                {sort === key &&
                                                    (order === "asc" ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
                                            </button>
                                        ) : (
                                            label
                                        )}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 font-mono dark:divide-slate-800/60">
                            {result?.data.map((stock) => (
                                <tr key={stock.symbol} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                                    <td className="px-4 py-2">
                                        <div className="flex items-center gap-1.5 font-sans">
                                            <WatchButton symbol={stock.symbol} />
                                            <Link href={`/ma-chung-khoan/${stock.symbol}`} className="min-w-0">
                                                <span className="font-bold text-indigo-600 dark:text-indigo-400">
                                                    {stock.symbol}
                                                </span>
                                                <span className="block max-w-56 truncate text-xs text-slate-500 dark:text-slate-400">
                                                    {stock.name}
                                                </span>
                                            </Link>
                                        </div>
                                    </td>
                                    <td className={cn("px-3 text-right font-bold", changeColor(stock.change))}>
                                        {formatNumber(stock.price)}
                                    </td>
                                    <td className={cn("px-3 text-right font-bold", changeColor(stock.change))}>
                                        {formatPercent(stock.change)}
                                    </td>
                                    <td className={cn("px-3 text-right", changeColor(stock.change1m))}>
                                        {formatPercent(stock.change1m)}
                                    </td>
                                    <td className="px-3 text-right">{formatNumber(stock.volume, 0)}</td>
                                    <td className="whitespace-nowrap px-3 text-right">{formatCompactVnd(stock.value)}</td>
                                    <td className="px-3 text-right">{formatNumber(stock.rsi14, 1)}</td>
                                    <td className="px-3 text-right">{formatNumber(stock.ma20)}</td>
                                    <td className="px-3 text-right">{formatNumber(stock.ma50)}</td>
                                    <td className="px-3 text-right">{formatNumber(stock.high52w)}</td>
                                    <td className="px-3 text-right">{formatNumber(stock.low52w)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    {result?.data.length === 0 && <EmptyState>Không có mã nào khớp bộ lọc.</EmptyState>}
                </div>
            </Panel>
        </PageShell>
    );
}

function TopList({ title, stocks, showValue }: { title: string; stocks: StockQuote[]; showValue?: boolean }) {
    return (
        <Panel title={title}>
            {stocks.length === 0 && <EmptyState>Chưa có dữ liệu.</EmptyState>}
            <ul className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {stocks.slice(0, 5).map((stock) => (
                    <li key={stock.symbol}>
                        <Link
                            href={`/ma-chung-khoan/${stock.symbol}`}
                            className="flex items-center justify-between px-4 py-2 text-sm hover:bg-slate-50 dark:hover:bg-slate-800/40"
                        >
                            <span className="font-bold">{stock.symbol}</span>
                            <span className="flex gap-3 font-mono">
                                <span>{showValue ? formatCompactVnd(stock.value) : formatNumber(stock.price)}</span>
                                <span className={cn("w-16 text-right font-semibold", changeColor(stock.change))}>
                                    {formatPercent(stock.change)}
                                </span>
                            </span>
                        </Link>
                    </li>
                ))}
            </ul>
        </Panel>
    );
}

function FilterField({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <label className="block space-y-1 text-xs font-medium text-slate-600 dark:text-slate-300">
            <span>{label}</span>
            {children}
        </label>
    );
}

function PageButton({
    label,
    children,
    ...props
}: { label: string } & React.ComponentProps<"button">) {
    return (
        <button
            type="button"
            aria-label={label}
            className="cursor-pointer rounded-md border border-slate-200 p-1 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700"
            {...props}
        >
            {children}
        </button>
    );
}
