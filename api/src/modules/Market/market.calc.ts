import { ScreenerQueryDto } from './market.dto';
import { StockQuote } from './market.types';

const NEAR_HIGH_RATIO = 0.95;

const removeTones = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase();

/** Phiên mới nhất có trong dữ liệu; "" khi chưa có mã nào. */
export const latestSession = (stocks: StockQuote[]): string =>
  stocks.reduce((max, { time }) => (time > max ? time : max), '');

/** Độ rộng và các bảng xếp hạng của những mã có giá ở phiên mới nhất. */
export function summarizeMarket(stocks: StockQuote[], top = 10) {
  const asOf = latestSession(stocks);
  // Mã chưa cập nhật tới phiên mới nhất mà đưa vào xếp hạng sẽ gây sai lệch.
  const current = stocks.filter((stock) => stock.time === asOf);
  const rank = (
    list: StockQuote[],
    score: (stock: StockQuote) => number,
  ): StockQuote[] =>
    [...list].sort((a, b) => score(b) - score(a)).slice(0, top);

  const up = current.filter((stock) => stock.change > 0);
  const down = current.filter((stock) => stock.change < 0);
  return {
    asOf: asOf || null,
    coverage: current.length,
    breadth: {
      up: up.length,
      down: down.length,
      unchanged: current.length - up.length - down.length,
    },
    totalValue: current.reduce((sum, stock) => sum + stock.value, 0),
    gainers: rank(up, (stock) => stock.change),
    losers: rank(down, (stock) => -stock.change),
    mostActive: rank(current, (stock) => stock.value),
  };
}

/** Lọc và sắp xếp; mã thiếu chỉ báo đang lọc bị loại, không coi như bằng 0. */
export function screenStocks(
  stocks: StockQuote[],
  query: ScreenerQueryDto,
): StockQuote[] {
  const inRange = (value: number | null, min?: number, max?: number) =>
    (min === undefined && max === undefined) ||
    (value !== null &&
      (min === undefined || value >= min) &&
      (max === undefined || value <= max));
  const above = (price: number, level: number | null) =>
    level !== null && price > level;
  const keyword = removeTones(query.keyword?.trim() ?? '');

  const sort = query.sort ?? 'value';
  const direction = query.order === 'asc' ? 1 : -1;

  return stocks
    .filter(
      (stock) =>
        (!keyword ||
          stock.symbol.toLowerCase().includes(keyword) ||
          removeTones(stock.name).includes(keyword)) &&
        (!query.industry || stock.industry === query.industry) &&
        inRange(stock.price, query.minPrice, query.maxPrice) &&
        inRange(stock.change, query.minChange, query.maxChange) &&
        inRange(stock.volume, query.minVolume) &&
        inRange(stock.rsi14, query.minRsi, query.maxRsi) &&
        (!query.aboveMa20 || above(stock.price, stock.ma20)) &&
        (!query.aboveMa50 || above(stock.price, stock.ma50)) &&
        (!query.nearHigh52w ||
          (stock.high52w !== null &&
            stock.price >= stock.high52w * NEAR_HIGH_RATIO)),
    )
    .sort((a, b) => {
      const left = a[sort];
      const right = b[sort];
      // Thiếu dữ liệu luôn xuống cuối, bất kể chiều sắp xếp.
      if (left === null || right === null) {
        return Number(left === null) - Number(right === null);
      }
      const diff =
        typeof left === 'string'
          ? left.localeCompare(String(right))
          : left - Number(right);
      return diff * direction || a.symbol.localeCompare(b.symbol);
    });
}
