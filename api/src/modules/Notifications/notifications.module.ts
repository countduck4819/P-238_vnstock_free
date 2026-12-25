import { Module } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { DatabaseModule } from 'src/database/database.module';
import {
  DATA_SOURCE,
  NotificationsRepository,
  NotificationsServiceToken,
} from 'src/shared';
import { RealtimeModule } from '../Realtime/realtime.module';
import { NotificationsController } from './notifications.controller';
import { NotificationEntity } from './notifications.entities';
import { NotificationsService } from './notifications.service';

@Module({
  imports: [DatabaseModule, RealtimeModule],
  controllers: [NotificationsController],
  providers: [
    {
      provide: NotificationsRepository,
      useFactory: (dataSource: DataSource) =>
        dataSource.getRepository(NotificationEntity),
      inject: [DATA_SOURCE],
    },
    { provide: NotificationsServiceToken, useClass: NotificationsService },
  ],
  exports: [NotificationsServiceToken],
})
export class NotificationsModule {}
