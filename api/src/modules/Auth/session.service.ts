import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomBytes } from 'crypto';
import { IsNull, MoreThan, Not, Repository } from 'typeorm';
import { UsersRepository, UserSessionsRepository } from 'src/shared';
import { AuthUser } from 'src/shared/decorator/current-user.decorator';
import { RealtimeService } from '../Realtime/realtime.service';
import { UserSessionEntity } from '../Users/user-session.entities';
import { UsersEntities } from '../Users/users.entities';

export const ACCESS_TOKEN_SECONDS = 15 * 60;
export const REFRESH_TOKEN_SECONDS = 7 * 24 * 60 * 60;
/**
 * Nhiều tab có thể làm mới cùng lúc bằng cùng một refresh token. Trong khoảng
 * này token vừa bị xoay vẫn đổi được access token; sau đó coi là bị đánh cắp.
 */
const ROTATION_GRACE_MS = 60 * 1000;

export interface ClientMeta {
  userAgent?: string;
  ip?: string;
}

export interface IssuedTokens {
  accessToken: string;
  /** Không có khi token đã được một request song song xoay trước đó. */
  refreshToken?: string;
}

export interface AccessTokenPayload {
  sub: number;
  sid: number;
}

export const sha256 = (value: string) =>
  createHash('sha256').update(value).digest('hex');

@Injectable()
export class SessionService {
  constructor(
    @Inject(UserSessionsRepository)
    private readonly sessionRepo: Repository<UserSessionEntity>,
    @Inject(UsersRepository)
    private readonly usersRepo: Repository<UsersEntities>,
    private readonly jwtService: JwtService,
    private readonly realtime: RealtimeService,
  ) {}

  async create(userId: number, meta: ClientMeta = {}): Promise<IssuedTokens> {
    const secret = randomBytes(32).toString('base64url');
    const session = await this.sessionRepo.save(
      this.sessionRepo.create({
        userId,
        tokenHash: sha256(secret),
        lastUsedAt: new Date(),
        expiresAt: this.newExpiry(),
        userAgent: meta.userAgent?.slice(0, 300) ?? null,
        ip: meta.ip?.slice(0, 64) ?? null,
      }),
    );
    return {
      accessToken: await this.signAccessToken(userId, session.id),
      refreshToken: `${session.id}.${secret}`,
    };
  }

  /** Đổi refresh token lấy cặp token mới và vô hiệu hóa token cũ. */
  async rotate(refreshToken: string): Promise<IssuedTokens & AuthUser> {
    const match = /^(\d{1,10})\.([\w-]{43})$/.exec(refreshToken ?? '');
    const sessionId = Number(match?.[1]);
    if (!match || sessionId > 2_147_483_647) throw new UnauthorizedException();
    const currentHash = sha256(match[2]);

    const user = await this.resolve({ sid: sessionId });
    if (!user) throw new UnauthorizedException();

    const secret = randomBytes(32).toString('base64url');
    // Điều kiện tokenHash trong WHERE đảm bảo chỉ một request song song thắng.
    const rotated = await this.sessionRepo.update(
      { id: sessionId, tokenHash: currentHash, revokedAt: IsNull() },
      {
        tokenHash: sha256(secret),
        previousTokenHash: currentHash,
        rotatedAt: new Date(),
        lastUsedAt: new Date(),
        expiresAt: this.newExpiry(),
      },
    );
    const accessToken = await this.signAccessToken(user.id, sessionId);
    if (rotated.affected) {
      return { ...user, accessToken, refreshToken: `${sessionId}.${secret}` };
    }

    const session = await this.sessionRepo.findOneBy({ id: sessionId });
    if (!session || session.previousTokenHash !== currentHash) {
      throw new UnauthorizedException();
    }
    const rotatedAt = session.rotatedAt?.getTime() ?? 0;
    if (Date.now() - rotatedAt > ROTATION_GRACE_MS) {
      await this.revoke(user.id, sessionId);
      throw new UnauthorizedException();
    }
    return { ...user, accessToken };
  }

  /**
   * Người dùng của một phiên còn hiệu lực. Vai trò và loại tài khoản luôn đọc
   * từ DB nên khóa tài khoản, đổi quyền hay nâng cấp Premium có tác dụng ngay.
   */
  async resolve(
    payload: Partial<AccessTokenPayload>,
  ): Promise<AuthUser | null> {
    if (!Number.isInteger(payload?.sid)) return null;
    // Chạy ở mọi request đã đăng nhập nên gộp phiên và tài khoản vào một truy vấn.
    const qb = this.usersRepo
      .createQueryBuilder('user')
      .innerJoin(
        UserSessionEntity,
        'session',
        `session.userId = user.id AND session.id = :sessionId
         AND session.revokedAt IS NULL AND session.expiresAt > :now`,
        { sessionId: payload.sid, now: new Date() },
      )
      .select(['user.id', 'user.email', 'user.role', 'user.accountType'])
      .where('user.active = true');
    if (payload.sub !== undefined) {
      qb.andWhere('user.id = :userId', { userId: payload.sub });
    }
    const user = await qb.getOne();
    if (!user) return null;
    return {
      id: user.id,
      email: user.email,
      role: user.role!,
      accountType: user.accountType!,
      sessionId: payload.sid!,
    };
  }

  async verifyAccessToken(token: string): Promise<AuthUser | null> {
    try {
      return await this.resolve(
        await this.jwtService.verifyAsync<AccessTokenPayload>(token),
      );
    } catch {
      return null;
    }
  }

  list(userId: number) {
    return this.sessionRepo.find({
      where: { userId, revokedAt: IsNull(), expiresAt: MoreThan(new Date()) },
      order: { lastUsedAt: 'DESC' },
    });
  }

  /** Thu hồi theo chính refresh token, dùng khi access token đã hết hạn. */
  async revokeByRefreshToken(refreshToken: string) {
    const match = /^(\d{1,10})\.([\w-]{43})$/.exec(refreshToken);
    if (!match || Number(match[1]) > 2_147_483_647) return;
    const result = await this.sessionRepo.update(
      {
        id: Number(match[1]),
        tokenHash: sha256(match[2]),
        revokedAt: IsNull(),
      },
      { revokedAt: new Date() },
    );
    if (result.affected) this.realtime.disconnectSession(Number(match[1]));
  }

  async revoke(userId: number, sessionId: number): Promise<boolean> {
    const result = await this.sessionRepo.update(
      { id: sessionId, userId, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );
    // Socket đang mở không tự kiểm tra lại phiên nên phải ngắt ngay.
    this.realtime.disconnectSession(sessionId);
    return Boolean(result.affected);
  }

  async revokeAll(userId: number, exceptSessionId?: number) {
    await this.sessionRepo.update(
      {
        userId,
        revokedAt: IsNull(),
        ...(exceptSessionId ? { id: Not(exceptSessionId) } : {}),
      },
      { revokedAt: new Date() },
    );
    this.realtime.disconnectUser(userId, exceptSessionId);
  }

  private signAccessToken(userId: number, sessionId: number) {
    const payload: AccessTokenPayload = { sub: userId, sid: sessionId };
    return this.jwtService.signAsync(payload, {
      expiresIn: ACCESS_TOKEN_SECONDS,
    });
  }

  private newExpiry() {
    return new Date(Date.now() + REFRESH_TOKEN_SECONDS * 1000);
  }
}
