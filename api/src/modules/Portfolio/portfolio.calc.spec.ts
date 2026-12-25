import { TradeSide } from 'src/shared';
import { buildPositions, OversoldError, Trade } from './portfolio.calc';

let nextId = 1;
const trade = (
  side: TradeSide,
  quantity: number,
  priceVnd: number,
  tradedOn: string,
  feeVnd = 0,
): Trade => ({
  id: nextId++,
  symbol: 'FPT',
  side,
  quantity,
  priceVnd,
  feeVnd,
  tradedOn,
});
const { BUY, SELL } = TradeSide;

describe('buildPositions', () => {
  it('averages cost including buy fees and realizes pnl net of sell fees', () => {
    const [position] = buildPositions([
      trade(BUY, 100, 100_000, '2026-01-05', 15_000),
      trade(BUY, 100, 120_000, '2026-01-06', 18_000),
      trade(SELL, 50, 130_000, '2026-01-07', 16_250),
    ]);
    // Giá vốn: 22.033.000 / 200 = 110.165; bán 50 -> vốn 5.508.250
    expect(position.quantity).toBe(150);
    expect(position.cost).toBeCloseTo(16_524_750, 4);
    expect(position.realizedPnl).toBeCloseTo(975_500, 4);
  });

  it('orders by trade date, not by entry order', () => {
    const [position] = buildPositions([
      trade(SELL, 100, 110_000, '2026-02-02'),
      trade(BUY, 100, 100_000, '2026-02-01'),
    ]);
    expect(position).toMatchObject({
      quantity: 0,
      cost: 0,
      realizedPnl: 1_000_000,
    });
  });

  it('rejects selling more than held at that date', () => {
    expect(() =>
      buildPositions([
        trade(BUY, 100, 100_000, '2026-02-05'),
        trade(SELL, 100, 110_000, '2026-02-04'),
      ]),
    ).toThrow(OversoldError);
  });

  it('starts a fresh cost basis after the position is closed', () => {
    const [position] = buildPositions([
      trade(BUY, 3, 100_001, '2026-01-01'),
      trade(SELL, 1, 90_000, '2026-01-02'),
      trade(SELL, 2, 90_000, '2026-01-03'),
      trade(BUY, 10, 50_000, '2026-01-04'),
    ]);
    expect(position.quantity).toBe(10);
    expect(position.cost).toBe(500_000);
  });
});
