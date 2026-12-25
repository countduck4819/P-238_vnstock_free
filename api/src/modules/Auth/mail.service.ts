import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { createTransport, Transporter } from 'nodemailer';

/** Gửi email qua SMTP; chưa cấu hình SMTP_HOST thì chỉ tính năng email bị tắt. */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transporter: Transporter | null;

  constructor() {
    const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } = process.env;
    const port = Number(SMTP_PORT) || 587;
    this.transporter = SMTP_HOST
      ? createTransport({
          host: SMTP_HOST,
          port,
          secure: port === 465,
          auth: SMTP_USER ? { user: SMTP_USER, pass: SMTP_PASS } : undefined,
        })
      : null;
  }

  assertConfigured() {
    if (!this.transporter) {
      throw new ServiceUnavailableException(
        'Máy chủ chưa cấu hình gửi email. Vui lòng liên hệ quản trị viên.',
      );
    }
  }

  /** Không ném lỗi để thời gian phản hồi không tiết lộ email có tồn tại. */
  async sendPasswordReset(to: string, link: string) {
    try {
      await this.transporter?.sendMail({
        from: process.env.MAIL_FROM || process.env.SMTP_USER,
        to,
        subject: 'Đặt lại mật khẩu FinSight',
        text:
          'Bạn vừa yêu cầu đặt lại mật khẩu FinSight.\n\n' +
          `Mở liên kết sau trong 30 phút để đặt mật khẩu mới:\n${link}\n\n` +
          'Nếu không phải bạn yêu cầu, hãy bỏ qua email này.',
      });
    } catch (error) {
      this.logger.error(`Gửi email thất bại: ${(error as Error).message}`);
    }
  }
}
