import { TradeSide } from 'src/shared';

export interface Trade {
  id: number;
  symbol: string;
  side: TradeSide;
  quantity: number;
  priceVnd: number;
  feeVnd: number;
  tradedOn: string;
}

export interface Position {
  symbol: string;
  quantity: number;
  /** Tổng giá vốn còn lại (đồng), gồm phí mua. */
  cost: number;
  /** Lãi/lỗ đã chốt (đồng), sau phí và thuế bán. */
  realizedPnl: number;
}

export class OversoldError extends Error {
  constructor(
    readonly symbol: string,
    readonly tradedOn: string,
    readonly available: number,
  ) {
    super(`Bán quá số lượng đang nắm giữ: ${symbol} ngày ${tradedOn}`);
  }
}

/**
 * Tính vị thế theo giá vốn bình quân gia quyền, duyệt theo ngày giao dịch.
 * Cùng ngày thì tính mua trước bán, rồi theo thứ tự nhập.
 */
export function buildPositions(trades: Trade[]): Position[] {
  const ordered = [...trades].sort(
    (a, b) =>
      a.tradedOn.localeCompare(b.tradedOn) ||
      Number(a.side === TradeSide.SELL) - Number(b.side === TradeSide.SELL) ||
      a.id - b.id,
  );
  const positions = new Map<string, Position>();
  for (const trade of ordered) {
    const position = positions.get(trade.symbol) ?? {
      symbol: trade.symbol,
      quantity: 0,
      cost: 0,
      realizedPnl: 0,
    };
    positions.set(trade.symbol, position);

    const amount = trade.quantity * trade.priceVnd;
    if (trade.side === TradeSide.BUY) {
      position.quantity += trade.quantity;
      position.cost += amount + trade.feeVnd;
      continue;
    }
    if (trade.quantity > position.quantity) {
      throw new OversoldError(trade.symbol, trade.tradedOn, position.quantity);
    }
    const soldCost = (position.cost * trade.quantity) / position.quantity;
    position.realizedPnl += amount - trade.feeVnd - soldCost;
    position.quantity -= trade.quantity;
    // Bán hết thì đặt đúng 0, không để lại sai số dấu phẩy động.
    position.cost = position.quantity === 0 ? 0 : position.cost - soldCost;
  }
  return [...positions.values()];
}
