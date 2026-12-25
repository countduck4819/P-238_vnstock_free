import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { randomBytes } from 'crypto';
import { IsNull, MoreThan, Repository } from 'typeorm';
import {
  HttpStatusCode,
  PasswordResetsRepository,
  ResponseCode,
  UsersRepository,
  UsersServiceToken,
} from 'src/shared';
import { AuthUser } from 'src/shared/decorator/current-user.decorator';
import { ok } from 'src/shared/common/response';
import { PasswordResetEntity } from '../Users/password-reset.entities';
import { UsersEntities } from '../Users/users.entities';
import { hashPassword, UsersService } from '../Users/users.services';
import {
  ChangePasswordDTO,
  LoginDTO,
  RegisterDTO,
  UpdateProfileDTO,
} from './auth.dto';
import { MailService } from './mail.service';
import {
  ClientMeta,
  IssuedTokens,
  SessionService,
  sha256,
} from './session.service';

const RESET_TOKEN_MS = 30 * 60 * 1000;

export interface SocialProfile {
  email?: string;
  name?: string;
  avatar?: string;
}

const unauthorized = (message: string) => ({
  status: HttpStatusCode.UNAUTHORIZED,
  code: ResponseCode.ERROR,
  message,
  data: null,
});

@Injectable()
export class AuthService {
  /** So sánh giả khi email không tồn tại để thời gian phản hồi như nhau. */
  private readonly dummyHash = hashPassword(randomBytes(16).toString('hex'));

  constructor(
    @Inject(UsersRepository)
    private readonly userRepository: Repository<UsersEntities>,
    @Inject(PasswordResetsRepository)
    private readonly resetRepository: Repository<PasswordResetEntity>,
    @Inject(UsersServiceToken)
    private readonly usersService: UsersService,
    private readonly sessions: SessionService,
    private readonly mail: MailService,
  ) {}

  async loginWithPassword(dto: LoginDTO, meta: ClientMeta) {
    const user = await this.usersService.findByEmailWithPassword(dto.email);
    const matches = await bcrypt.compare(
      dto.password,
      user?.password || (await this.dummyHash),
    );
    if (!user?.password || !matches) {
      return {
        response: unauthorized('Email hoặc mật khẩu không đúng'),
        tokens: null,
      };
    }
    return this.signIn(user.id, meta, 'Đăng nhập thành công');
  }

  async register(dto: RegisterDTO, meta: ClientMeta) {
    const user = await this.usersService.register(dto);
    return this.signIn(user.id, meta, 'Tạo tài khoản thành công');
  }

  async socialLogin(profile: SocialProfile, meta: ClientMeta) {
    const email = profile.email?.trim().toLowerCase();
    if (!email) {
      throw new BadRequestException('Tài khoản liên kết không cung cấp email');
    }
    const existing = await this.usersService.findByEmailWithPassword(email);
    const user =
      existing ??
      (await this.usersService.register({
        email,
        username: email.slice(0, 50),
        fullName: profile.name?.slice(0, 100),
        avatar: profile.avatar,
      }));
    return this.signIn(user.id, meta, 'Đăng nhập thành công');
  }

  async refreshToken(refreshToken: string | undefined) {
    try {
      const rotated = await this.sessions.rotate(refreshToken ?? '');
      const tokens: IssuedTokens = {
        accessToken: rotated.accessToken,
        refreshToken: rotated.refreshToken,
      };
      return {
        response: ok('Làm mới token thành công', {
          user: await this.publicUser(rotated.id),
          tokens: { accessToken: tokens.accessToken },
        }),
        tokens,
      };
    } catch (error) {
      if (!(error instanceof UnauthorizedException)) throw error;
      return {
        response: unauthorized(
          'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại',
        ),
        tokens: null,
      };
    }
  }

  async logout(refreshToken: string | undefined, user?: AuthUser) {
    if (refreshToken) await this.sessions.revokeByRefreshToken(refreshToken);
    if (user) await this.sessions.revoke(user.id, user.sessionId);
    return ok('Đăng xuất thành công', null);
  }

  async me(user: AuthUser) {
    return ok('Lấy user thành công!', [await this.publicUser(user.id)]);
  }

  async updateProfile(user: AuthUser, dto: UpdateProfileDTO) {
    if (Object.values(dto).some((value) => value !== undefined)) {
      await this.userRepository.update(user.id, dto);
    }
    return ok('Cập nhật hồ sơ thành công', [await this.publicUser(user.id)]);
  }

  async changePassword(authUser: AuthUser, dto: ChangePasswordDTO) {
    const user = await this.usersService.findByIdWithPassword(authUser.id);
    if (!user) throw new NotFoundException('Tài khoản không tồn tại');
    if (
      user.password &&
      !(await bcrypt.compare(dto.currentPassword ?? '', user.password))
    ) {
      throw new BadRequestException('Mật khẩu hiện tại không đúng');
    }
    await this.userRepository.update(user.id, {
      password: await hashPassword(dto.newPassword),
    });
    await this.sessions.revokeAll(user.id, authUser.sessionId);
    return ok('Đổi mật khẩu thành công. Các thiết bị khác đã đăng xuất.', null);
  }

  async forgotPassword(email: string) {
    this.mail.assertConfigured();
    const user = await this.usersService.findByEmailWithPassword(email);
    if (user) void this.issueResetLink(user);
    return ok(
      'Nếu email đã đăng ký, bạn sẽ nhận được liên kết đặt lại mật khẩu.',
      null,
    );
  }

  async resetPassword(token: string, newPassword: string) {
    const tokenHash = sha256(token);
    const reset = await this.resetRepository.findOne({
      where: { tokenHash, usedAt: IsNull(), expiresAt: MoreThan(new Date()) },
    });
    // UPDATE có điều kiện để hai request song song không dùng chung một token.
    const claimed =
      reset &&
      (await this.resetRepository.update(
        { id: reset.id, usedAt: IsNull() },
        { usedAt: new Date() },
      ));
    if (!reset || !claimed?.affected) {
      throw new BadRequestException(
        'Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn',
      );
    }

    const { userId } = reset;
    await this.userRepository.update(
      { id: userId, active: true },
      { password: await hashPassword(newPassword) },
    );
    await this.resetRepository.update(
      { userId, usedAt: IsNull() },
      { usedAt: new Date() },
    );
    await this.sessions.revokeAll(userId);
    return ok('Đặt lại mật khẩu thành công, vui lòng đăng nhập', null);
  }

  async listSessions(user: AuthUser) {
    const sessions = await this.sessions.list(user.id);
    return ok(
      'Danh sách phiên đăng nhập',
      sessions.map((session) => ({
        id: session.id,
        userAgent: session.userAgent,
        ip: session.ip,
        createdAt: session.createdAt,
        lastUsedAt: session.lastUsedAt,
        current: session.id === user.sessionId,
      })),
    );
  }

  async revokeSession(user: AuthUser, sessionId: number) {
    if (!(await this.sessions.revoke(user.id, sessionId))) {
      throw new NotFoundException('Phiên đăng nhập không tồn tại');
    }
    return ok('Đã đăng xuất thiết bị', null);
  }

  async revokeOtherSessions(user: AuthUser) {
    await this.sessions.revokeAll(user.id, user.sessionId);
    return ok('Đã đăng xuất các thiết bị khác', null);
  }

  private async signIn(userId: number, meta: ClientMeta, message: string) {
    const tokens = await this.sessions.create(userId, meta);
    return {
      response: ok(message, {
        user: await this.publicUser(userId),
        tokens: { accessToken: tokens.accessToken },
      }),
      tokens,
    };
  }

  private async publicUser(userId: number) {
    const user = await this.usersService.findByIdWithPassword(userId);
    if (!user) throw new NotFoundException('Tài khoản không tồn tại');
    return {
      ...this.usersService.toPublic(user),
      hasPassword: Boolean(user.password),
    };
  }

  private async issueResetLink(user: UsersEntities) {
    const token = randomBytes(32).toString('base64url');
    await this.resetRepository.save({
      userId: user.id,
      tokenHash: sha256(token),
      expiresAt: new Date(Date.now() + RESET_TOKEN_MS),
    });
    const web = (process.env.DOMAIN_WEB || 'http://localhost:3000').replace(
      /\/+$/,
      '',
    );
    // Token nằm sau dấu # nên không vào log máy chủ hay header Referer.
    await this.mail.sendPasswordReset(
      user.email,
      `${web}/reset-password#token=${token}`,
    );
  }
}
