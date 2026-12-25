import {
  ExecutionContext,
  Injectable,
  ServiceUnavailableException,
  Type,
  UnauthorizedException,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { randomBytes, timingSafeEqual } from 'crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';

export type OAuthProvider = 'google' | 'facebook';

export const isOAuthConfigured = (provider: OAuthProvider): boolean => {
  const prefix = provider.toUpperCase();
  return Boolean(
    process.env[`${prefix}_CLIENT_ID`] &&
    process.env[`${prefix}_CLIENT_SECRET`],
  );
};

const STATE_COOKIE = 'oauthState';

const sameValue = (a: string, b: string) =>
  a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/**
 * Guard OAuth kèm tham số `state` chống CSRF đăng nhập: giá trị ngẫu nhiên lưu
 * trong cookie httpOnly và phải khớp khi nhà cung cấp gọi lại.
 */
function createOAuthGuard(provider: OAuthProvider): Type<any> {
  @Injectable()
  class OAuthGuard extends AuthGuard(provider) {
    canActivate(context: ExecutionContext) {
      if (!isOAuthConfigured(provider)) {
        throw new ServiceUnavailableException(
          `Đăng nhập bằng ${provider} chưa được cấu hình.`,
        );
      }
      const request = context.switchToHttp().getRequest<FastifyRequest>();
      if (this.isCallback(request)) {
        const expected = request.cookies?.[STATE_COOKIE] ?? '';
        const received = String(
          (request.query as { state?: string }).state ?? '',
        );
        if (!expected || !sameValue(expected, received)) {
          throw new UnauthorizedException(
            'Phiên đăng nhập liên kết không hợp lệ, vui lòng thử lại.',
          );
        }
      }
      return super.canActivate(context);
    }

    getAuthenticateOptions(context: ExecutionContext) {
      const http = context.switchToHttp();
      if (this.isCallback(http.getRequest<FastifyRequest>())) return {};
      const state = randomBytes(24).toString('base64url');
      http
        .getResponse<FastifyReply>()
        .raw.appendHeader(
          'Set-Cookie',
          `${STATE_COOKIE}=${state}; Path=/api/auth; HttpOnly; SameSite=Lax; Max-Age=600${
            (process.env.DOMAIN_WEB ?? '').startsWith('https://')
              ? '; Secure'
              : ''
          }`,
        );
      return { state };
    }

    private isCallback(request: FastifyRequest) {
      return request.url.split('?')[0].endsWith('/callback');
    }
  }
  return OAuthGuard;
}

export const GoogleAuthGuard = createOAuthGuard('google');
export const FacebookAuthGuard = createOAuthGuard('facebook');
