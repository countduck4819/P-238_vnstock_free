import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiBody } from '@nestjs/swagger';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { AuthServiceToken } from 'src/shared';
import type { AuthUser } from 'src/shared/decorator/current-user.decorator';
import { CurrentUser } from 'src/shared/decorator/current-user.decorator';
import { Public } from 'src/shared/decorator/is-public.decorator';
import {
  FacebookAuthGuard,
  GoogleAuthGuard,
  isOAuthConfigured,
} from 'src/shared/guard/oauth-guard.guard';
import {
  clearAuthCookies,
  REFRESH_COOKIE,
  setAuthCookies,
} from './auth-cookies';
import {
  ChangePasswordDTO,
  ForgotPasswordDTO,
  LoginDTO,
  RegisterDTO,
  ResetPasswordDTO,
  UpdateProfileDTO,
} from './auth.dto';
import { AuthService, SocialProfile } from './auth.services';
import type { ClientMeta, IssuedTokens } from './session.service';

const MINUTE = 60_000;

const clientMeta = (req: FastifyRequest): ClientMeta => ({
  userAgent: req.headers['user-agent'],
  ip: req.ip,
});

@ApiBearerAuth()
@Controller('/auth')
export class AuthController {
  constructor(
    @Inject(AuthServiceToken)
    private readonly authService: AuthService,
  ) {}

  @Public()
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: MINUTE } })
  @Post('/login')
  async login(
    @Body() dto: LoginDTO,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    return this.withCookies(
      reply,
      await this.authService.loginWithPassword(dto, clientMeta(req)),
    );
  }

  @Public()
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 10 * MINUTE } })
  @Post('/register')
  async register(
    @Body() dto: RegisterDTO,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    return this.withCookies(
      reply,
      await this.authService.register(dto, clientMeta(req)),
    );
  }

  /** Đọc refresh token từ cookie httpOnly; body chỉ dành cho client không phải trình duyệt. */
  @Public()
  @HttpCode(HttpStatus.OK)
  @Post('/refresh-token')
  @ApiBody({
    required: false,
    schema: {
      type: 'object',
      properties: { refreshToken: { type: 'string' } },
    },
  })
  async refreshToken(
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const body = req.body as { refreshToken?: unknown } | null;
    const token =
      req.cookies?.[REFRESH_COOKIE] ??
      (typeof body?.refreshToken === 'string' ? body.refreshToken : undefined);
    const result = await this.authService.refreshToken(token);
    if (!result.tokens) clearAuthCookies(reply);
    return this.withCookies(reply, result);
  }

  /** Public để vẫn đăng xuất được khi access token đã hết hạn. */
  @Public()
  @HttpCode(HttpStatus.OK)
  @Post('/logout')
  logout(
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
    @CurrentUser() user?: AuthUser,
  ) {
    clearAuthCookies(reply);
    return this.authService.logout(req.cookies?.[REFRESH_COOKIE], user);
  }

  @Public()
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 10 * MINUTE } })
  @HttpCode(HttpStatus.OK)
  @Post('/forgot-password')
  forgotPassword(@Body() dto: ForgotPasswordDTO) {
    return this.authService.forgotPassword(dto.email);
  }

  @Public()
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 10 * MINUTE } })
  @HttpCode(HttpStatus.OK)
  @Post('/reset-password')
  resetPassword(@Body() dto: ResetPasswordDTO) {
    return this.authService.resetPassword(dto.token, dto.newPassword);
  }

  /** Các cách đăng nhập liên kết đang bật, để giao diện chỉ hiện nút dùng được. */
  @Public()
  @Get('/providers')
  providers() {
    return {
      google: isOAuthConfigured('google'),
      facebook: isOAuthConfigured('facebook'),
    };
  }

  @Public()
  @UseGuards(GoogleAuthGuard)
  @Get('google')
  googleLogin() {
    // Passport tự chuyển hướng tới Google.
  }

  @Public()
  @UseGuards(GoogleAuthGuard)
  @Get('google/callback')
  googleCallback(@Req() req: FastifyRequest, @Res() reply: FastifyReply) {
    return this.finishSocialLogin(req, reply);
  }

  @Public()
  @UseGuards(FacebookAuthGuard)
  @Get('facebook')
  facebookLogin() {
    // Passport tự chuyển hướng tới Facebook.
  }

  @Public()
  @UseGuards(FacebookAuthGuard)
  @Get('facebook/callback')
  facebookCallback(@Req() req: FastifyRequest, @Res() reply: FastifyReply) {
    return this.finishSocialLogin(req, reply);
  }

  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.authService.me(user);
  }

  @Put('profile')
  updateProfile(@CurrentUser() user: AuthUser, @Body() dto: UpdateProfileDTO) {
    return this.authService.updateProfile(user, dto);
  }

  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: MINUTE } })
  @HttpCode(HttpStatus.OK)
  @Post('change-password')
  changePassword(
    @CurrentUser() user: AuthUser,
    @Body() dto: ChangePasswordDTO,
  ) {
    return this.authService.changePassword(user, dto);
  }

  @Get('sessions')
  listSessions(@CurrentUser() user: AuthUser) {
    return this.authService.listSessions(user);
  }

  @Delete('sessions')
  revokeOtherSessions(@CurrentUser() user: AuthUser) {
    return this.authService.revokeOtherSessions(user);
  }

  @Delete('sessions/:id')
  revokeSession(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) sessionId: number,
  ) {
    return this.authService.revokeSession(user, sessionId);
  }

  private async finishSocialLogin(req: FastifyRequest, reply: FastifyReply) {
    const profile = (req as unknown as { user: SocialProfile }).user;
    const { tokens } = await this.authService.socialLogin(
      profile,
      clientMeta(req),
    );
    setAuthCookies(reply, tokens);
    return reply
      .status(302)
      .header('Location', process.env.DOMAIN_WEB || 'http://localhost:3000')
      .send();
  }

  private withCookies(
    reply: FastifyReply,
    result: { response: object; tokens: IssuedTokens | null },
  ) {
    if (result.tokens) setAuthCookies(reply, result.tokens);
    return result.response;
  }
}
