import { screenStocks, summarizeMarket } from './market.calc';
import { StockQuote } from './market.types';

const stock = (symbol: string, over: Partial<StockQuote> = {}): StockQuote => ({
  symbol,
  name: `Công ty ${symbol}`,
  industry: 'Ngân hàng',
  price: 20,
  change: 0,
  prevClose: 20,
  high: 20,
  low: 20,
  volume: 1000,
  value: 20_000_000,
  time: '2026-12-24',
  isIndex: false,
  avgVolume20: 1000,
  change1m: 0,
  ma20: 19,
  ma50: 21,
  rsi14: 50,
  high52w: 25,
  low52w: 15,
  ...over,
});

describe('summarizeMarket', () => {
  it('excludes stocks that have not reached the latest session', () => {
    const summary = summarizeMarket([
      stock('AAA', { change: 2 }),
      stock('BBB', { change: -1 }),
      stock('CCC'),
      stock('OLD', { change: 6.9, time: '2026-12-20' }),
    ]);
    expect(summary).toMatchObject({
      asOf: '2026-12-24',
      coverage: 3,
      breadth: { up: 1, down: 1, unchanged: 1 },
      totalValue: 60_000_000,
    });
    expect(summary.gainers.map((s) => s.symbol)).toEqual(['AAA']);
    expect(summary.losers.map((s) => s.symbol)).toEqual(['BBB']);
  });

  it('handles an empty market', () => {
    expect(summarizeMarket([])).toMatchObject({ asOf: null, coverage: 0 });
  });
});

describe('screenStocks', () => {
  const symbols = (list: StockQuote[]) => list.map((s) => s.symbol);

  it('combines filters and drops stocks missing the filtered indicator', () => {
    const list = [
      stock('AAA', { rsi14: 25 }),
      stock('BBB', { rsi14: null }),
      stock('CCC', { rsi14: 25, price: 5 }),
    ];
    expect(symbols(screenStocks(list, { maxRsi: 30, minPrice: 10 }))).toEqual([
      'AAA',
    ]);
  });

  it('applies moving average and 52-week-high flags', () => {
    const list = [stock('AAA'), stock('BBB', { price: 24, ma50: 22 })];
    expect(symbols(screenStocks(list, { aboveMa20: true }))).toHaveLength(2);
    expect(symbols(screenStocks(list, { aboveMa50: true }))).toEqual(['BBB']);
    expect(symbols(screenStocks(list, { nearHigh52w: true }))).toEqual(['BBB']);
  });

  it('matches names without Vietnamese accents', () => {
    const list = [stock('HPG', { name: 'Tập đoàn Hòa Phát' }), stock('VCB')];
    expect(symbols(screenStocks(list, { keyword: 'hoa phat' }))).toEqual([
      'HPG',
    ]);
  });

  it('sorts missing values last in both directions', () => {
    const list = [
      stock('AAA', { rsi14: null }),
      stock('BBB', { rsi14: 70 }),
      stock('CCC', { rsi14: 30 }),
    ];
    expect(
      symbols(screenStocks(list, { sort: 'rsi14', order: 'asc' })),
    ).toEqual(['CCC', 'BBB', 'AAA']);
    expect(
      symbols(screenStocks(list, { sort: 'rsi14', order: 'desc' })),
    ).toEqual(['BBB', 'CCC', 'AAA']);
  });
});
