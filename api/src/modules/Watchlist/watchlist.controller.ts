import { Controller, Delete, Get, Inject, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { WatchlistServiceToken } from 'src/shared';
import type { AuthUser } from 'src/shared/decorator/current-user.decorator';
import { CurrentUser } from 'src/shared/decorator/current-user.decorator';
import { WatchlistService } from './watchlist.service';

@ApiTags('Watchlist')
@ApiBearerAuth()
@Controller('/watchlist')
export class WatchlistController {
  constructor(
    @Inject(WatchlistServiceToken)
    private readonly watchlistService: WatchlistService,
  ) {}

  @Get()
  symbols(@CurrentUser() user: AuthUser) {
    return this.watchlistService.getSymbols(user.id);
  }

  @Get('/quotes')
  quotes(@CurrentUser() user: AuthUser) {
    return this.watchlistService.getQuotes(user.id);
  }

  @Post('/:symbol')
  add(@CurrentUser() user: AuthUser, @Param('symbol') symbol: string) {
    return this.watchlistService.add(user.id, symbol);
  }

  @Delete('/:symbol')
  remove(@CurrentUser() user: AuthUser, @Param('symbol') symbol: string) {
    return this.watchlistService.remove(user.id, symbol);
  }
}
