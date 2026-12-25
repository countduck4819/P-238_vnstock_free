import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy, Profile } from 'passport-facebook';
import type { SocialProfile } from './auth.services';

@Injectable()
export class FacebookStrategy extends PassportStrategy(Strategy, 'facebook') {
  constructor() {
    super({
      clientID: process.env.FACEBOOK_CLIENT_ID || 'facebook-oauth-disabled',
      clientSecret:
        process.env.FACEBOOK_CLIENT_SECRET || 'facebook-oauth-disabled',
      callbackURL:
        process.env.FACEBOOK_CALLBACK_URL ||
        'http://localhost:8000/api/auth/facebook/callback',
      scope: ['email'],
      profileFields: ['id', 'emails', 'name', 'photos'],
    });
  }

  validate(
    _accessToken: string,
    _refreshToken: string,
    profile: Profile,
    done: (error: unknown, user?: SocialProfile) => void,
  ) {
    const { name, emails, photos } = profile;
    done(null, {
      email: emails?.[0]?.value,
      name: [name?.givenName, name?.familyName].filter(Boolean).join(' '),
      avatar: photos?.[0]?.value,
    });
  }
}
