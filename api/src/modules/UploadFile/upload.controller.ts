import {
  BadRequestException,
  Controller,
  Inject,
  PayloadTooLargeException,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiConsumes } from '@nestjs/swagger';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { FastifyRequest } from 'fastify';
import { UploadToken, UserRole } from 'src/shared';
import { Roles } from 'src/shared/decorator/roles.decorator';
import { detectImageType } from './image-type';
import { UploadService } from './upload.service';

const fileBody = (field: string) => ({
  schema: {
    type: 'object',
    properties: { [field]: { type: 'string', format: 'binary' } },
  },
});

/** Tải ảnh lên Cloudinary; cần đăng nhập và chỉ nhận ảnh JPG/PNG/WebP/GIF. */
@ApiBearerAuth()
@Controller('upload')
@UseGuards(ThrottlerGuard)
@Throttle({ default: { limit: 20, ttl: 60_000 } })
export class UploadController {
  constructor(
    @Inject(UploadToken)
    private readonly uploadService: UploadService,
  ) {}

  @Post('avatar')
  @ApiConsumes('multipart/form-data')
  @ApiBody(fileBody('avatar'))
  async uploadAvatar(@Req() req: FastifyRequest) {
    return this.uploadService.uploadAvatar(await this.readImage(req));
  }

  /** Ảnh đính kèm bài đăng cộng đồng. */
  @Post('image')
  @ApiConsumes('multipart/form-data')
  @ApiBody(fileBody('image'))
  async uploadImage(@Req() req: FastifyRequest) {
    return this.uploadService.uploadFile(
      await this.readImage(req),
      'community',
    );
  }

  @Post('file')
  @Roles(UserRole.ADMIN)
  @ApiConsumes('multipart/form-data')
  @ApiBody(fileBody('file'))
  async uploadFile(@Req() req: FastifyRequest) {
    return this.uploadService.uploadFile(await this.readImage(req));
  }

  private async readImage(req: FastifyRequest): Promise<Buffer> {
    if (!req.isMultipart()) {
      throw new BadRequestException('Không nhận được file');
    }
    const file = await req.file();
    if (!file) throw new BadRequestException('Không nhận được file');

    let buffer: Buffer;
    try {
      buffer = await file.toBuffer();
    } catch {
      throw new PayloadTooLargeException('Ảnh tối đa 5MB');
    }
    if (!detectImageType(buffer)) {
      throw new BadRequestException('Chỉ hỗ trợ ảnh JPG, PNG, WebP hoặc GIF');
    }
    return buffer;
  }
}
