import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { DatabaseModule } from 'src/database/database.module';
import {
  AuthServiceToken,
  JwtAuthGuardToken,
  JwtStrategyToken,
} from 'src/shared';
import { jwtSecret } from 'src/shared/common/jwt-secret';
import { UserModule } from '../Users/users.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.services';
import { FacebookStrategy } from './facebook.strategy';
import { GoogleStrategy } from './google.strategy';
import { JwtAuthGuard } from './jwt-auth.guard';
import { JwtStrategy } from './jwt.strategy';
import { MailService } from './mail.service';
import { RealtimeModule } from '../Realtime/realtime.module';
import { SessionService } from './session.service';

@Module({
  imports: [
    DatabaseModule,
    UserModule,
    RealtimeModule,
    PassportModule.register({ session: false }),
    JwtModule.registerAsync({
      useFactory: () => ({ secret: jwtSecret() }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    { provide: AuthServiceToken, useClass: AuthService },
    { provide: JwtStrategyToken, useClass: JwtStrategy },
    { provide: JwtAuthGuardToken, useClass: JwtAuthGuard },
    SessionService,
    MailService,
    GoogleStrategy,
    FacebookStrategy,
  ],
  exports: [
    JwtStrategyToken,
    JwtAuthGuardToken,
    AuthServiceToken,
    SessionService,
  ],
})
export class AuthModule {}
