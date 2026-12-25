import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EntityManager, Repository } from 'typeorm';
import { MarketServiceToken, PortfolioRepository } from 'src/shared';
import { ok } from 'src/shared/common/response';
import { normalizeSymbol } from 'src/shared/common/symbol';
import { MarketService } from '../Market/market.service';
import { buildPositions, OversoldError } from './portfolio.calc';
import { CreateTransactionDto } from './portfolio.dto';
import { PortfolioTransactionEntity } from './portfolio.entities';

const MAX_TRANSACTIONS = 5000;

const todayInVietnam = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(
    new Date(),
  );

@Injectable()
export class PortfolioService {
  constructor(
    @Inject(PortfolioRepository)
    private readonly repo: Repository<PortfolioTransactionEntity>,
    @Inject(MarketServiceToken)
    private readonly market: MarketService,
  ) {}

  async getPortfolio(userId: number) {
    const positions = buildPositions(await this.repo.findBy({ userId }));
    const open = positions.filter((position) => position.quantity > 0);
    const quotes = await this.market.getQuotesFor(open.map((p) => p.symbol));

    const holdings = open
      .map(({ symbol, quantity, cost }) => {
        const quote = quotes.get(symbol);
        // Thiếu giá thì để null, không giả định bằng giá vốn hay 0.
        const marketValue = quote
          ? Math.round(quote.price * 1000 * quantity)
          : null;
        return {
          symbol,
          name: this.market.stockName(symbol).name,
          quantity,
          avgCostVnd: Math.round(cost / quantity),
          cost: Math.round(cost),
          marketPriceVnd: quote ? Math.round(quote.price * 1000) : null,
          dayChange: quote?.change ?? null,
          priceDate: quote?.time ?? null,
          marketValue,
          unrealizedPnl:
            marketValue === null ? null : marketValue - Math.round(cost),
        };
      })
      .sort((a, b) => (b.marketValue ?? b.cost) - (a.marketValue ?? a.cost));

    const priced = holdings.filter((holding) => holding.marketValue !== null);
    const sum = (values: (number | null)[]) =>
      values.reduce<number>((total, value) => total + (value ?? 0), 0);
    return ok('Danh mục đầu tư', {
      holdings,
      summary: {
        cost: sum(holdings.map((holding) => holding.cost)),
        // Hai số dưới chỉ gồm mã đã có giá; giao diện báo rõ số mã còn thiếu.
        pricedCost: sum(priced.map((holding) => holding.cost)),
        marketValue: sum(priced.map((holding) => holding.marketValue)),
        unrealizedPnl: sum(priced.map((holding) => holding.unrealizedPnl)),
        realizedPnl: Math.round(
          sum(positions.map((position) => position.realizedPnl)),
        ),
        missingPrices: holdings.length - priced.length,
      },
    });
  }

  async listTransactions(userId: number) {
    const transactions = await this.repo.find({
      where: { userId },
      order: { tradedOn: 'DESC', id: 'DESC' },
      take: 500,
    });
    return ok(
      'Lịch sử giao dịch',
      transactions.map(
        ({ id, symbol, side, quantity, priceVnd, feeVnd, tradedOn, note }) => ({
          id,
          symbol,
          side,
          quantity,
          priceVnd,
          feeVnd,
          tradedOn,
          note,
        }),
      ),
    );
  }

  async addTransaction(userId: number, dto: CreateTransactionDto) {
    const symbol = normalizeSymbol(dto.symbol);
    await this.market.assertStockExists(symbol);
    if (dto.tradedOn > todayInVietnam()) {
      throw new BadRequestException('Ngày giao dịch không được ở tương lai');
    }
    const id = await this.changeLedger(userId, async (manager) => {
      if (
        (await manager.countBy(PortfolioTransactionEntity, { userId })) >=
        MAX_TRANSACTIONS
      ) {
        throw new BadRequestException(`Tối đa ${MAX_TRANSACTIONS} giao dịch`);
      }
      const saved = await manager.save(
        manager.create(PortfolioTransactionEntity, { ...dto, symbol, userId }),
      );
      return saved.id;
    });
    return ok('Đã ghi nhận giao dịch', { id });
  }

  async removeTransaction(userId: number, id: number) {
    await this.changeLedger(userId, async (manager) => {
      const result = await manager.delete(PortfolioTransactionEntity, {
        id,
        userId,
      });
      if (!result.affected) {
        throw new NotFoundException('Giao dịch không tồn tại');
      }
    });
    return ok('Đã xóa giao dịch', null);
  }

  /**
   * Thay đổi sổ lệnh rồi kiểm tra lại toàn bộ: thêm hay xóa một lệnh cũ cũng
   * có thể khiến lệnh bán sau đó vượt số đang có. Khóa theo người dùng để hai
   * request song song không cùng qua được bước kiểm tra.
   */
  private changeLedger<T>(
    userId: number,
    change: (manager: EntityManager) => Promise<T>,
  ): Promise<T> {
    return this.repo.manager.transaction(async (manager) => {
      await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
        `portfolio:${userId}`,
      ]);
      const result = await change(manager);
      try {
        buildPositions(
          await manager.findBy(PortfolioTransactionEntity, { userId }),
        );
      } catch (error) {
        if (!(error instanceof OversoldError)) throw error;
        throw new BadRequestException(
          `Lệnh bán ${error.symbol} ngày ${error.tradedOn} vượt số đang nắm giữ (${error.available} cổ phiếu)`,
        );
      }
      return result;
    });
  }
}
