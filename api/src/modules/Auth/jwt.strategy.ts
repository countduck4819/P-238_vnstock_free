import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { jwtSecret } from 'src/shared/common/jwt-secret';
import type { AccessTokenPayload } from './session.service';
import { SessionService } from './session.service';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private readonly sessions: SessionService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: jwtSecret(),
    });
  }

  async validate(payload: AccessTokenPayload) {
    const user = await this.sessions.resolve(payload);
    if (!user) {
      throw new UnauthorizedException('Phiên đăng nhập không còn hiệu lực');
    }
    return user;
  }
}
