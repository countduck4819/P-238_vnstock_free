import { Module } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { DatabaseModule } from 'src/database/database.module';
import {
  DATA_SOURCE,
  PriceAlertsRepository,
  PriceAlertsServiceToken,
} from 'src/shared';
import { MarketModule } from '../Market/market.module';
import { NotificationsModule } from '../Notifications/notifications.module';
import { PriceAlertsController } from './price-alerts.controller';
import { PriceAlertEntity } from './price-alerts.entities';
import { PriceAlertsService } from './price-alerts.service';

@Module({
  imports: [DatabaseModule, MarketModule, NotificationsModule],
  controllers: [PriceAlertsController],
  providers: [
    {
      provide: PriceAlertsRepository,
      useFactory: (dataSource: DataSource) =>
        dataSource.getRepository(PriceAlertEntity),
      inject: [DATA_SOURCE],
    },
    { provide: PriceAlertsServiceToken, useClass: PriceAlertsService },
  ],
})
export class PriceAlertsModule {}
