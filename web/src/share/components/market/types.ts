/** Một mã trong phiên đã đóng gần nhất; giá tính bằng nghìn đồng. */
export interface StockQuote {
    symbol: string;
    name: string;
    industry: string;
    price: number;
    change: number;
    prevClose: number;
    volume: number;
    /** Giá trị giao dịch ước tính (đồng). */
    value: number;
    time: string;
    change1m: number | null;
    ma20: number | null;
    ma50: number | null;
    rsi14: number | null;
    high52w: number | null;
    low52w: number | null;
}
