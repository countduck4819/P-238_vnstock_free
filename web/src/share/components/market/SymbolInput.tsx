"use client";

import { useEffect, useId } from "react";
import { useAppDispatch, useAppSelector } from "@/redux/hooks";
import { fetchStocks } from "@/store/stock-symbols/stock-symbols.api";
import { fieldClass } from "./Panel";

/** Ô nhập mã có gợi ý theo mã và tên doanh nghiệp. */
export default function SymbolInput({
    value,
    onChange,
}: {
    value: string;
    onChange: (symbol: string) => void;
}) {
    const listId = useId();
    const dispatch = useAppDispatch();
    const stocks = useAppSelector((state) => state.stockSymbols.stocksFullList);

    useEffect(() => {
        if (!stocks?.length) dispatch(fetchStocks());
    }, [dispatch, stocks?.length]);

    // Trình duyệt chậm nếu đổ cả 1.500 mã vào datalist, nên chỉ đưa mã khớp.
    const matches = value
        ? stocks.filter((stock) => stock.symbol.startsWith(value)).slice(0, 20)
        : [];

    return (
        <>
            <input
                required
                list={listId}
                value={value}
                maxLength={12}
                placeholder="FPT"
                autoComplete="off"
                onChange={(event) => onChange(event.target.value.toUpperCase().trim())}
                className={fieldClass}
            />
            <datalist id={listId}>
                {matches.map((stock) => (
                    <option key={stock.symbol} value={stock.symbol}>
                        {stock.org_name}
                    </option>
                ))}
            </datalist>
        </>
    );
}
