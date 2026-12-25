"use client";

import { FormEvent, ReactNode, useState } from "react";
import { toast } from "react-toastify";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog";
import { api } from "@/utils/axiosInstance";
import { fieldClass, primaryButtonClass } from "./Panel";
import SymbolInput from "./SymbolInput";

/** Tạo cảnh báo giá. Truyền `symbol` để cố định mã đang xem. */
export default function PriceAlertDialog({
    symbol: fixedSymbol,
    onCreated,
    children,
}: {
    symbol?: string;
    onCreated?: () => void;
    children: ReactNode;
}) {
    const [open, setOpen] = useState(false);
    const [symbol, setSymbol] = useState("");
    const [direction, setDirection] = useState("ABOVE");
    const [price, setPrice] = useState("");
    const [saving, setSaving] = useState(false);

    const submit = async (event: FormEvent) => {
        event.preventDefault();
        setSaving(true);
        try {
            await api.post("/price-alerts", {
                symbol: fixedSymbol ?? symbol,
                direction,
                targetPrice: Number(price),
            });
            toast.success("Đã tạo cảnh báo giá");
            setOpen(false);
            setSymbol("");
            setPrice("");
            onCreated?.();
        } catch {
            // api đã hiện thông báo lỗi.
        } finally {
            setSaving(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>{children}</DialogTrigger>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>Tạo cảnh báo giá {fixedSymbol}</DialogTitle>
                    <DialogDescription>
                        Hệ thống so với giá đóng cửa của phiên gần nhất và báo trong mục thông báo.
                    </DialogDescription>
                </DialogHeader>
                <form onSubmit={submit} className="space-y-3">
                    {!fixedSymbol && (
                        <label className="block space-y-1 text-sm">
                            <span>Mã cổ phiếu</span>
                            <SymbolInput value={symbol} onChange={setSymbol} />
                        </label>
                    )}
                    <label className="block space-y-1 text-sm">
                        <span>Điều kiện</span>
                        <select
                            value={direction}
                            onChange={(event) => setDirection(event.target.value)}
                            className={fieldClass}
                        >
                            <option value="ABOVE">Giá tăng tới hoặc vượt</option>
                            <option value="BELOW">Giá giảm tới hoặc thấp hơn</option>
                        </select>
                    </label>
                    <label className="block space-y-1 text-sm">
                        <span>Mức giá (nghìn đồng)</span>
                        <input
                            required
                            type="number"
                            min="0.01"
                            step="0.01"
                            value={price}
                            placeholder="Ví dụ 85.5"
                            onChange={(event) => setPrice(event.target.value)}
                            className={fieldClass}
                        />
                    </label>
                    <button type="submit" disabled={saving} className={`${primaryButtonClass} w-full`}>
                        {saving ? "Đang lưu..." : "Tạo cảnh báo"}
                    </button>
                </form>
            </DialogContent>
        </Dialog>
    );
}
