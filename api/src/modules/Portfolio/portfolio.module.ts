import { Module } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { DatabaseModule } from 'src/database/database.module';
import {
  DATA_SOURCE,
  PortfolioRepository,
  PortfolioServiceToken,
} from 'src/shared';
import { MarketModule } from '../Market/market.module';
import { PortfolioController } from './portfolio.controller';
import { PortfolioTransactionEntity } from './portfolio.entities';
import { PortfolioService } from './portfolio.service';

@Module({
  imports: [DatabaseModule, MarketModule],
  controllers: [PortfolioController],
  providers: [
    {
      provide: PortfolioRepository,
      useFactory: (dataSource: DataSource) =>
        dataSource.getRepository(PortfolioTransactionEntity),
      inject: [DATA_SOURCE],
    },
    { provide: PortfolioServiceToken, useClass: PortfolioService },
  ],
})
export class PortfolioModule {}
