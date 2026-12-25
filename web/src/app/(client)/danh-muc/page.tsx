"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "react-toastify";
import { api } from "@/utils/axiosInstance";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog";
import {
    changeColor,
    formatDate,
    formatNumber,
    formatPercent,
    formatSignedVnd,
    formatVnd,
} from "@/share/components/market/format";
import {
    EmptyState,
    fieldClass,
    PageShell,
    Panel,
    primaryButtonClass,
} from "@/share/components/market/Panel";
import SymbolInput from "@/share/components/market/SymbolInput";
import { cn } from "@/lib/utils";

interface Holding {
    symbol: string;
    name: string;
    quantity: number;
    avgCostVnd: number;
    cost: number;
    marketPriceVnd: number | null;
    dayChange: number | null;
    priceDate: string | null;
    marketValue: number | null;
    unrealizedPnl: number | null;
}

interface Portfolio {
    holdings: Holding[];
    summary: {
        cost: number;
        pricedCost: number;
        marketValue: number;
        unrealizedPnl: number;
        realizedPnl: number;
        missingPrices: number;
    };
}

interface Transaction {
    id: number;
    symbol: string;
    side: "BUY" | "SELL";
    quantity: number;
    priceVnd: number;
    feeVnd: number;
    tradedOn: string;
    note?: string | null;
}

const ratio = (part: number | null, whole: number) =>
    part === null || whole <= 0 ? null : (part / whole) * 100;

export default function PortfolioPage() {
    const [portfolio, setPortfolio] = useState<Portfolio | null>(null);
    const [transactions, setTransactions] = useState<Transaction[]>([]);
    const [failed, setFailed] = useState(false);

    const load = useCallback(async () => {
        try {
            const [overview, history] = await Promise.all([
                api.get("/portfolio"),
                api.get("/portfolio/transactions"),
            ]);
            setPortfolio(overview.data.data);
            setTransactions(history.data.data);
            setFailed(false);
        } catch {
            setFailed(true);
        }
    }, []);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- setState chạy sau khi API trả lời
        void load();
    }, [load]);

    const remove = async (transaction: Transaction) => {
        const label = `${transaction.side === "BUY" ? "mua" : "bán"} ${transaction.quantity} ${transaction.symbol}`;
        if (!window.confirm(`Xóa lệnh ${label}?`)) return;
        try {
            await api.delete(`/portfolio/transactions/${transaction.id}`);
            await load();
        } catch {
            // api đã hiện thông báo lỗi.
        }
    };

    const summary = portfolio?.summary;
    return (
        <PageShell
            title="Danh mục đầu tư"
            description="Giá vốn bình quân gồm phí mua. Chưa tính cổ tức và chia tách cổ phiếu."
            action={<TransactionDialog onSaved={load} />}
        >
            {failed && !portfolio && (
                <Panel>
                    <EmptyState>Không tải được danh mục. Vui lòng thử lại sau.</EmptyState>
                </Panel>
            )}

            {summary && (
                <>
                    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                        <Stat label="Giá trị thị trường" value={formatVnd(summary.marketValue)} />
                        <Stat label="Tổng giá vốn" value={formatVnd(summary.cost)} />
                        <Stat
                            label="Lãi/lỗ tạm tính"
                            value={formatSignedVnd(summary.unrealizedPnl)}
                            hint={formatPercent(ratio(summary.unrealizedPnl, summary.pricedCost))}
                            tone={summary.unrealizedPnl}
                        />
                        <Stat
                            label="Lãi/lỗ đã chốt"
                            value={formatSignedVnd(summary.realizedPnl)}
                            tone={summary.realizedPnl}
                        />
                    </div>
                    {summary.missingPrices > 0 && (
                        <p className="text-sm text-amber-600 dark:text-amber-400">
                            {summary.missingPrices} mã chưa có giá nên chưa được cộng vào giá trị thị trường và lãi/lỗ
                            tạm tính. Dữ liệu đang được tải, hãy mở lại trang sau ít phút.
                        </p>
                    )}
                </>
            )}

            <Panel title="Đang nắm giữ">
                {portfolio?.holdings.length === 0 && (
                    <EmptyState>Danh mục trống. Thêm lệnh mua đầu tiên để bắt đầu.</EmptyState>
                )}
                {!!portfolio?.holdings.length && (
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead className="text-xs text-slate-500 dark:text-slate-400">
                                <tr className="border-b border-slate-200/80 dark:border-slate-800">
                                    <th className="px-4 py-2 text-left font-semibold">Mã</th>
                                    <th className="px-3 text-right font-semibold">Khối lượng</th>
                                    <th className="px-3 text-right font-semibold">Giá vốn</th>
                                    <th className="px-3 text-right font-semibold">Giá đóng cửa</th>
                                    <th className="px-3 text-right font-semibold">Giá trị</th>
                                    <th className="px-4 text-right font-semibold">Lãi/lỗ</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 font-mono dark:divide-slate-800/60">
                                {portfolio.holdings.map((holding) => (
                                    <tr key={holding.symbol}>
                                        <td className="px-4 py-2 font-sans">
                                            <Link href={`/ma-chung-khoan/${holding.symbol}`}>
                                                <span className="font-bold text-indigo-600 dark:text-indigo-400">
                                                    {holding.symbol}
                                                </span>
                                                <span className="block max-w-64 truncate text-xs text-slate-500 dark:text-slate-400">
                                                    {holding.name}
                                                </span>
                                            </Link>
                                        </td>
                                        <td className="px-3 text-right">{formatNumber(holding.quantity, 0)}</td>
                                        <td className="px-3 text-right">{formatVnd(holding.avgCostVnd)}</td>
                                        <td className="px-3 text-right">
                                            {formatVnd(holding.marketPriceVnd)}
                                            <span className={cn("block text-xs", changeColor(holding.dayChange))}>
                                                {formatPercent(holding.dayChange)}
                                            </span>
                                        </td>
                                        <td className="px-3 text-right">{formatVnd(holding.marketValue)}</td>
                                        <td className={cn("px-4 text-right font-bold", changeColor(holding.unrealizedPnl))}>
                                            {formatSignedVnd(holding.unrealizedPnl)}
                                            <span className="block text-xs">
                                                {formatPercent(ratio(holding.unrealizedPnl, holding.cost))}
                                            </span>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </Panel>

            <Panel title="Lịch sử giao dịch">
                {transactions.length === 0 && <EmptyState>Chưa có giao dịch.</EmptyState>}
                <ul className="divide-y divide-slate-100 dark:divide-slate-800/60">
                    {transactions.map((item) => (
                        <li key={item.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                            <div>
                                <p>
                                    <span className={cn("font-bold", changeColor(item.side === "BUY" ? 1 : -1))}>
                                        {item.side === "BUY" ? "Mua" : "Bán"}
                                    </span>{" "}
                                    <span className="font-bold">{item.symbol}</span>{" "}
                                    <span className="font-mono">
                                        {formatNumber(item.quantity, 0)} × {formatVnd(item.priceVnd)}
                                    </span>
                                </p>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    {formatDate(item.tradedOn)}, phí và thuế {formatVnd(item.feeVnd)}
                                    {item.note ? `, ${item.note}` : ""}
                                </p>
                            </div>
                            <button
                                type="button"
                                aria-label={`Xóa giao dịch ${item.symbol}`}
                                onClick={() => remove(item)}
                                className="cursor-pointer rounded-md p-1.5 text-slate-400 hover:text-rose-500"
                            >
                                <Trash2 size={16} />
                            </button>
                        </li>
                    ))}
                </ul>
            </Panel>
        </PageShell>
    );
}

function Stat({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: number }) {
    return (
        <Panel className="p-4">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">{label}</p>
            <p className={cn("mt-1 font-mono text-base font-bold sm:text-lg", tone !== undefined && changeColor(tone))}>
                {value}
            </p>
            {hint && <p className={cn("font-mono text-xs", tone !== undefined && changeColor(tone))}>{hint}</p>}
        </Panel>
    );
}

const todayInVietnam = () =>
    new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());

const emptyForm = () => ({
    symbol: "",
    side: "BUY",
    quantity: "",
    price: "",
    fee: "",
    tradedOn: todayInVietnam(),
    note: "",
});

function TransactionDialog({ onSaved }: { onSaved: () => Promise<void> }) {
    const [open, setOpen] = useState(false);
    const [form, setForm] = useState(emptyForm);
    const [saving, setSaving] = useState(false);
    const update = (key: keyof typeof form, value: string) =>
        setForm((prev) => ({ ...prev, [key]: value }));

    const submit = async (event: FormEvent) => {
        event.preventDefault();
        setSaving(true);
        try {
            await api.post("/portfolio/transactions", {
                symbol: form.symbol,
                side: form.side,
                quantity: Number(form.quantity),
                // Nhập theo nghìn đồng như bảng giá, lưu theo đồng.
                priceVnd: Math.round(Number(form.price) * 1000),
                feeVnd: Number(form.fee || 0),
                tradedOn: form.tradedOn,
                note: form.note || undefined,
            });
            toast.success("Đã ghi nhận giao dịch");
            setOpen(false);
            setForm(emptyForm());
            await onSaved();
        } catch {
            // api đã hiện thông báo lỗi.
        } finally {
            setSaving(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <button type="button" className={primaryButtonClass}>
                    <Plus size={16} /> Thêm giao dịch
                </button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>Thêm giao dịch</DialogTitle>
                    <DialogDescription>Sổ ghi chép cá nhân, không đặt lệnh thật trên sàn.</DialogDescription>
                </DialogHeader>
                <form onSubmit={submit} className="grid grid-cols-2 gap-3 text-sm">
                    <Field label="Mã cổ phiếu">
                        <SymbolInput value={form.symbol} onChange={(value) => update("symbol", value)} />
                    </Field>
                    <Field label="Loại lệnh">
                        <select
                            value={form.side}
                            onChange={(event) => update("side", event.target.value)}
                            className={fieldClass}
                        >
                            <option value="BUY">Mua</option>
                            <option value="SELL">Bán</option>
                        </select>
                    </Field>
                    <Field label="Khối lượng">
                        <input
                            required
                            type="number"
                            min="1"
                            step="1"
                            value={form.quantity}
                            onChange={(event) => update("quantity", event.target.value)}
                            className={fieldClass}
                        />
                    </Field>
                    <Field label="Giá (nghìn đồng)">
                        <input
                            required
                            type="number"
                            min="0.001"
                            step="0.001"
                            value={form.price}
                            onChange={(event) => update("price", event.target.value)}
                            className={fieldClass}
                        />
                    </Field>
                    <Field label="Phí và thuế (đồng)">
                        <input
                            type="number"
                            min="0"
                            step="1"
                            value={form.fee}
                            placeholder="0"
                            onChange={(event) => update("fee", event.target.value)}
                            className={fieldClass}
                        />
                    </Field>
                    <Field label="Ngày giao dịch">
                        <input
                            required
                            type="date"
                            max={todayInVietnam()}
                            value={form.tradedOn}
                            onChange={(event) => update("tradedOn", event.target.value)}
                            className={fieldClass}
                        />
                    </Field>
                    <div className="col-span-2">
                        <Field label="Ghi chú">
                            <input
                                value={form.note}
                                maxLength={255}
                                onChange={(event) => update("note", event.target.value)}
                                className={fieldClass}
                            />
                        </Field>
                    </div>
                    <button type="submit" disabled={saving} className={cn(primaryButtonClass, "col-span-2")}>
                        {saving ? "Đang lưu..." : "Lưu giao dịch"}
                    </button>
                </form>
            </DialogContent>
        </Dialog>
    );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <label className="block space-y-1">
            <span>{label}</span>
            {children}
        </label>
    );
}
