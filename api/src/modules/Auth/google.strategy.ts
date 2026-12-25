import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Profile, Strategy, VerifyCallback } from 'passport-google-oauth20';
import type { SocialProfile } from './auth.services';

@Injectable()
export class GoogleStrategy extends PassportStrategy(Strategy, 'google') {
  constructor() {
    super({
      // OAuth là tùy chọn: thiếu cấu hình thì GoogleAuthGuard từ chối request,
      // các phần còn lại của API vẫn chạy bình thường.
      clientID: process.env.GOOGLE_CLIENT_ID || 'google-oauth-disabled',
      clientSecret: process.env.GOOGLE_CLIENT_SECRET || 'google-oauth-disabled',
      callbackURL:
        process.env.GOOGLE_CALLBACK_URL ||
        'http://localhost:8000/api/auth/google/callback',
      scope: ['email', 'profile'],
    });
  }

  validate(
    _accessToken: string,
    _refreshToken: string,
    profile: Profile,
    done: VerifyCallback,
  ) {
    const user: SocialProfile = {
      email: profile.emails?.[0]?.value,
      name: profile.displayName,
      avatar: profile.photos?.[0]?.value,
    };
    done(null, user);
  }
}
