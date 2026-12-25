import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { Repository } from 'typeorm';
import { MarketServiceToken, UsersRepository } from 'src/shared';
import { ok } from 'src/shared/common/response';
import { normalizeSymbol } from 'src/shared/common/symbol';
import { MarketService } from '../Market/market.service';
import { UsersEntities } from '../Users/users.entities';

const MAX_SYMBOLS = 100;

/** Danh sách theo dõi, lưu trong cột users.watchList. */
@Injectable()
export class WatchlistService {
  constructor(
    @Inject(UsersRepository)
    private readonly usersRepo: Repository<UsersEntities>,
    @Inject(MarketServiceToken)
    private readonly market: MarketService,
  ) {}

  async getSymbols(userId: number) {
    return ok('Danh sách theo dõi', await this.symbolsOf(userId));
  }

  async getQuotes(userId: number) {
    const symbols = await this.symbolsOf(userId);
    const quotes = await this.market.getQuotesFor(symbols);
    return ok(
      'Danh sách theo dõi',
      symbols.map((symbol) => ({
        symbol,
        ...this.market.stockName(symbol),
        quote: quotes.get(symbol) ?? null,
      })),
    );
  }

  async add(userId: number, rawSymbol: string) {
    const symbol = normalizeSymbol(rawSymbol);
    await this.market.assertStockExists(symbol);
    // Một câu UPDATE duy nhất nên hai tab thêm mã cùng lúc không ghi đè nhau.
    const result = await this.usersRepo
      .createQueryBuilder()
      .update()
      .set({ watchList: () => `"watchList" || to_jsonb(:symbol::text)` })
      .where('id = :userId', { userId, symbol })
      .andWhere(`NOT "watchList" @> to_jsonb(:symbol::text)`)
      .andWhere(`jsonb_array_length("watchList") < :max`, { max: MAX_SYMBOLS })
      .execute();

    const symbols = await this.symbolsOf(userId);
    if (!result.affected && !symbols.includes(symbol)) {
      throw new BadRequestException(
        `Danh sách theo dõi tối đa ${MAX_SYMBOLS} mã`,
      );
    }
    return ok(`Đã theo dõi ${symbol}`, symbols);
  }

  async remove(userId: number, rawSymbol: string) {
    const symbol = normalizeSymbol(rawSymbol);
    await this.usersRepo
      .createQueryBuilder()
      .update()
      .set({ watchList: () => `"watchList" - :symbol::text` })
      .where('id = :userId', { userId, symbol })
      .execute();
    return ok(`Đã bỏ theo dõi ${symbol}`, await this.symbolsOf(userId));
  }

  private async symbolsOf(userId: number): Promise<string[]> {
    const user = await this.usersRepo.findOne({
      where: { id: userId },
      select: { id: true, watchList: true },
    });
    return user?.watchList ?? [];
  }
}
