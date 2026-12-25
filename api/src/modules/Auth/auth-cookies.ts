import type { FastifyReply } from 'fastify';
import {
  ACCESS_TOKEN_SECONDS,
  IssuedTokens,
  REFRESH_TOKEN_SECONDS,
} from './session.service';

export const REFRESH_COOKIE = 'refreshToken';
const ACCESS_COOKIE = 'accessToken';
/** Cờ (không nhạy cảm) cho frontend biết còn phiên để thử làm mới. */
const SESSION_FLAG_COOKIE = 'hasSession';

const baseOptions = () => ({
  path: '/',
  sameSite: 'lax' as const,
  secure: (process.env.DOMAIN_WEB ?? '').startsWith('https://'),
});

/** Access token đọc được bằng JS (15 phút); refresh token luôn httpOnly. */
export function setAuthCookies(reply: FastifyReply, tokens: IssuedTokens) {
  reply.setCookie(ACCESS_COOKIE, tokens.accessToken, {
    ...baseOptions(),
    maxAge: ACCESS_TOKEN_SECONDS,
  });
  if (!tokens.refreshToken) return;
  reply.setCookie(REFRESH_COOKIE, tokens.refreshToken, {
    ...baseOptions(),
    httpOnly: true,
    maxAge: REFRESH_TOKEN_SECONDS,
  });
  reply.setCookie(SESSION_FLAG_COOKIE, '1', {
    ...baseOptions(),
    maxAge: REFRESH_TOKEN_SECONDS,
  });
}

export function clearAuthCookies(reply: FastifyReply) {
  for (const name of [ACCESS_COOKIE, REFRESH_COOKIE, SESSION_FLAG_COOKIE]) {
    reply.clearCookie(name, baseOptions());
  }
}
