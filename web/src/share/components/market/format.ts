const EMPTY = "—";

const number = (digits: number) =>
    new Intl.NumberFormat("vi-VN", {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
    });

const isMissing = (value?: number | null): value is null | undefined =>
    value === null || value === undefined || !Number.isFinite(value);

export const formatNumber = (value?: number | null, digits = 2) =>
    isMissing(value) ? EMPTY : number(digits).format(value);

export const formatPercent = (value?: number | null) =>
    isMissing(value) ? EMPTY : `${value > 0 ? "+" : ""}${number(2).format(value)}%`;

export const formatVnd = (value?: number | null) =>
    isMissing(value) ? EMPTY : `${number(0).format(value)} đ`;

export const formatSignedVnd = (value?: number | null) =>
    isMissing(value) ? EMPTY : `${value > 0 ? "+" : ""}${formatVnd(value)}`;

/** Rút gọn số tiền lớn: 1.234 tỷ, 56 triệu. */
export const formatCompactVnd = (value?: number | null) => {
    if (isMissing(value)) return EMPTY;
    if (Math.abs(value) >= 1e9) return `${number(1).format(value / 1e9)} tỷ`;
    if (Math.abs(value) >= 1e6) return `${number(0).format(value / 1e6)} triệu`;
    return formatVnd(value);
};

/** "2026-12-24" -> "24/12/2026", không qua Date để tránh lệch múi giờ. */
export const formatDate = (value?: string | null) =>
    value ? value.slice(0, 10).split("-").reverse().join("/") : EMPTY;

export const changeColor = (value?: number | null) => {
    if (isMissing(value)) return "text-slate-400";
    if (value > 0) return "text-emerald-600 dark:text-emerald-400";
    if (value < 0) return "text-rose-600 dark:text-rose-400";
    return "text-amber-600 dark:text-amber-400";
};
