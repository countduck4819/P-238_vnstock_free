import { Module } from '@nestjs/common';
import { DataSource, EntityTarget, ObjectLiteral } from 'typeorm';
import { DatabaseModule } from 'src/database/database.module';
import {
  DATA_SOURCE,
  PasswordResetsRepository,
  UsersRepository,
  UserSessionsRepository,
  UsersServiceToken,
} from 'src/shared';
import { RealtimeModule } from '../Realtime/realtime.module';
import { PasswordResetEntity } from './password-reset.entities';
import { UserSessionEntity } from './user-session.entities';
import { UsersController } from './users.controller';
import { UsersEntities } from './users.entities';
import { UsersService } from './users.services';

const repository = (token: symbol, entity: EntityTarget<ObjectLiteral>) => ({
  provide: token,
  useFactory: (dataSource: DataSource) => dataSource.getRepository(entity),
  inject: [DATA_SOURCE],
});

@Module({
  imports: [DatabaseModule, RealtimeModule],
  controllers: [UsersController],
  providers: [
    repository(UsersRepository, UsersEntities),
    repository(UserSessionsRepository, UserSessionEntity),
    repository(PasswordResetsRepository, PasswordResetEntity),
    { provide: UsersServiceToken, useClass: UsersService },
  ],
  exports: [
    UsersRepository,
    UserSessionsRepository,
    PasswordResetsRepository,
    UsersServiceToken,
  ],
})
export class UserModule {}
