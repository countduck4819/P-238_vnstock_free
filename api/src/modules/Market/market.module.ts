import { Module } from '@nestjs/common';
import { MarketServiceToken } from 'src/shared';
import { StocksModule } from '../Stocks/stocks.module';
import { MarketController } from './market.controller';
import { MarketService } from './market.service';

@Module({
  imports: [StocksModule],
  controllers: [MarketController],
  providers: [{ provide: MarketServiceToken, useClass: MarketService }],
  exports: [MarketServiceToken],
})
export class MarketModule {}
