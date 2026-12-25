import { Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { In, Repository } from 'typeorm';
import { StocksRepository } from 'src/shared';
import { parsePaging } from 'src/shared/common/pagination';
import { pythonApiUrl } from 'src/shared/common/python-api';
import { ok } from 'src/shared/common/response';
import { StockEntity } from '../Stocks/stocks.entities';
import { screenStocks, summarizeMarket } from './market.calc';
import { ScreenerQueryDto } from './market.dto';
import { Quote, QuoteMap, StockQuote } from './market.types';

const QUOTES_TTL_MS = 15_000;
const NAMES_TTL_MS = 10 * 60_000;
/** Số mã chưa có giá được tải nền mỗi lượt, để không vượt quota vnstock free. */
const MAX_WARM_PER_CALL = 5;

const optionalNumber = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

function toQuote(raw: any): Quote | null {
  const price = optionalNumber(raw?.price);
  const change = optionalNumber(raw?.change);
  if (price === null || price <= 0 || change === null) return null;
  return {
    price,
    change,
    prevClose: optionalNumber(raw.prevClose) ?? price / (1 + change / 100),
    high: optionalNumber(raw.high) ?? price,
    low: optionalNumber(raw.low) ?? price,
    volume: optionalNumber(raw.volume) ?? 0,
    time: String(raw.time ?? '').slice(0, 10),
    isIndex: raw.isIndex === true,
    avgVolume20: optionalNumber(raw.avgVolume20),
    change1m: optionalNumber(raw.change1m),
    ma20: optionalNumber(raw.ma20),
    ma50: optionalNumber(raw.ma50),
    rsi14: optionalNumber(raw.rsi14),
    high52w: optionalNumber(raw.high52w),
    low52w: optionalNumber(raw.low52w),
  };
}

@Injectable()
export class MarketService {
  private readonly logger = new Logger(MarketService.name);
  private quotes: QuoteMap = {};
  private quotesLoadedAt = 0;
  private loadingQuotes: Promise<QuoteMap> | null = null;
  private names = new Map<string, { name: string; industry: string }>();
  private namesLoadedAt = 0;
  private readonly warming = new Set<string>();

  constructor(
    @Inject(StocksRepository)
    private readonly stockRepo: Repository<StockEntity>,
  ) {}

  /** Giá phiên gần nhất của mọi mã đã có dữ liệu; giữ bản cũ khi Python lỗi. */
  async getQuotes(): Promise<QuoteMap> {
    if (Date.now() - this.quotesLoadedAt < QUOTES_TTL_MS) return this.quotes;
    this.loadingQuotes ??= this.fetchQuotes().finally(() => {
      this.loadingQuotes = null;
    });
    return this.loadingQuotes;
  }

  /** Giá theo danh sách mã; mã chưa có dữ liệu được tải nền cho lần sau. */
  async getQuotesFor(
    symbols: string[],
  ): Promise<Map<string, StockQuote | null>> {
    const [quotes] = await Promise.all([this.getQuotes(), this.loadNames()]);
    const missing = symbols.filter((symbol) => !quotes[symbol]);
    void this.warm(missing.slice(0, MAX_WARM_PER_CALL));
    return new Map(
      symbols.map((symbol) => [
        symbol,
        quotes[symbol] ? this.toStockQuote(symbol, quotes[symbol]) : null,
      ]),
    );
  }

  async assertStockExists(symbol: string) {
    if (!(await this.stockRepo.existsBy({ code: In([symbol]) }))) {
      throw new NotFoundException(`Không tìm thấy mã ${symbol}`);
    }
  }

  stockName(symbol: string) {
    return this.names.get(symbol) ?? { name: symbol, industry: '' };
  }

  async getSummary() {
    const [stocks, quotes] = await Promise.all([
      this.stockQuotes(),
      this.getQuotes(),
    ]);
    const indices = Object.entries(quotes)
      .filter(([, quote]) => quote.isIndex)
      .map(([symbol, quote]) => ({ symbol, ...quote }));
    return ok('Tổng quan thị trường', { ...summarizeMarket(stocks), indices });
  }

  async screen(query: ScreenerQueryDto) {
    const all = await this.stockQuotes();
    const matched = screenStocks(all, query);
    const { page, limit } = parsePaging(query.page, query.limit, 50);
    return {
      ...ok(
        'Kết quả lọc cổ phiếu',
        matched.slice((page - 1) * limit, page * limit),
      ),
      meta: {
        page,
        limit,
        total: matched.length,
        totalPages: Math.ceil(matched.length / limit),
      },
      industries: [
        ...new Set(all.map((stock) => stock.industry).filter(Boolean)),
      ].sort((a, b) => a.localeCompare(b, 'vi')),
    };
  }

  private async stockQuotes(): Promise<StockQuote[]> {
    const [quotes] = await Promise.all([this.getQuotes(), this.loadNames()]);
    return Object.entries(quotes)
      .filter(([, quote]) => !quote.isIndex)
      .map(([symbol, quote]) => this.toStockQuote(symbol, quote));
  }

  private toStockQuote(symbol: string, quote: Quote): StockQuote {
    return {
      symbol,
      ...this.stockName(symbol),
      ...quote,
      value: Math.round(quote.price * 1000 * quote.volume),
    };
  }

  private async fetchQuotes(): Promise<QuoteMap> {
    try {
      const response = await fetch(pythonApiUrl('/stocks/overview'), {
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const raw = (await response.json()) as Record<string, unknown>;
      const parsed = Object.entries(raw).flatMap(([symbol, value]) => {
        const quote = toQuote(value);
        return quote ? [[symbol, quote] as const] : [];
      });
      this.quotes = Object.fromEntries(parsed);
    } catch (error) {
      this.logger.warn(`Không tải được giá: ${(error as Error).message}`);
    }
    // Kể cả khi lỗi cũng chờ hết TTL, tránh dồn request vào Python đang hỏng.
    this.quotesLoadedAt = Date.now();
    return this.quotes;
  }

  private async loadNames() {
    if (Date.now() - this.namesLoadedAt < NAMES_TTL_MS) return;
    const stocks = await this.stockRepo.find({ relations: ['industry'] });
    this.names = new Map(
      stocks.map((stock) => [
        stock.code.toUpperCase(),
        { name: stock.name, industry: stock.industry?.name ?? '' },
      ]),
    );
    if (stocks.length > 0) this.namesLoadedAt = Date.now();
  }

  private async warm(symbols: string[]) {
    for (const symbol of symbols) {
      if (this.warming.has(symbol)) continue;
      this.warming.add(symbol);
      try {
        await fetch(pythonApiUrl(`/stock/${symbol}`), {
          signal: AbortSignal.timeout(60_000),
        });
      } catch {
        // Lần gọi sau sẽ thử lại.
      } finally {
        this.warming.delete(symbol);
      }
    }
  }
}
