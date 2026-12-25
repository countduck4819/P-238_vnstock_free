/**
 * Một dòng trong /api/stocks/overview của python_data: phiên đã đóng gần nhất.
 * Giá cổ phiếu tính bằng nghìn đồng, chỉ số tính bằng điểm.
 */
export interface Quote {
  price: number;
  change: number;
  prevClose: number;
  high: number;
  low: number;
  volume: number;
  time: string;
  isIndex: boolean;
  avgVolume20: number | null;
  change1m: number | null;
  ma20: number | null;
  ma50: number | null;
  rsi14: number | null;
  high52w: number | null;
  low52w: number | null;
}

/** Chỉ số thị trường: gắn được vào bài đăng dù không có trong bảng stocks. */
export const INDEX_SYMBOLS = ['VNINDEX', 'VN30', 'HNXINDEX', 'UPCOMINDEX'];

export type QuoteMap = Record<string, Quote>;

export interface StockQuote extends Quote {
  symbol: string;
  name: string;
  industry: string;
  /** Giá trị giao dịch ước tính (VND) = giá đóng cửa × khối lượng. */
  value: number;
}
