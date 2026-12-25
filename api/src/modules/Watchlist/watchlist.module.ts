import { Module } from '@nestjs/common';
import { WatchlistServiceToken } from 'src/shared';
import { MarketModule } from '../Market/market.module';
import { UserModule } from '../Users/users.module';
import { WatchlistController } from './watchlist.controller';
import { WatchlistService } from './watchlist.service';

@Module({
  imports: [MarketModule, UserModule],
  controllers: [WatchlistController],
  providers: [{ provide: WatchlistServiceToken, useClass: WatchlistService }],
})
export class WatchlistModule {}
