import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Inject,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';

import { AiStockService } from './ai-stock.service';
import { AiStockServiceToken, UserRole } from 'src/shared';
import { Roles } from 'src/shared/decorator/roles.decorator';
import { AiStockAskDto, AiStockHistoryDto } from './ai-stock.dto';
import { CurrentUser } from 'src/shared/decorator/current-user.decorator';
import type { AuthUser } from 'src/shared/decorator/current-user.decorator';

@ApiBearerAuth()
@Controller('/ai-stock')
@Roles(UserRole.ADMIN)
export class AiStockController {
  constructor(
    @Inject(AiStockServiceToken)
    protected aiStockService: AiStockService,
  ) {}

  // CRUD history dùng BaseServices

  // Lấy danh sách lịch sử
  @Get()
  getAll(@Query() condition: Record<string, any>) {
    return this.aiStockService.find(condition);
  }

  // Lấy chi tiết 1 lịch sử
  @Get(':id')
  get(@Param('id') id: number) {
    return this.aiStockService.findOne(id);
  }

  // Tạo bản ghi history (ít dùng, chủ yếu để debug)
  @Post()
  create(@Body() dto: AiStockHistoryDto) {
    return this.aiStockService.create(dto);
  }

  // Cập nhật history
  @Put(':id')
  update(@Param('id') id: number, @Body() dto: AiStockHistoryDto) {
    return this.aiStockService.updateOne(id, dto);
  }

  // Xóa mềm history
  @Delete(':id')
  remove(@Param('id') id: number) {
    return this.aiStockService.softDelete(id);
  }

  // Endpoint chính: hỏi AI
  // userId luôn lấy từ token: nếu tin client, ai cũng đọc được ngữ cảnh chat
  // của người khác thông qua câu trả lời.
  @Post('/ask')
  @Roles(UserRole.USER)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  ask(@Body() dto: AiStockAskDto, @CurrentUser() user: AuthUser) {
    return this.aiStockService.askStockAi({
      userId: user.id,
      question: dto.question,
    });
  }

  // Lịch sử chat chỉ trả cho chính chủ (hoặc admin), không cho xem của người khác.
  @Get('history/:userId')
  @Roles(UserRole.USER)
  async getHistory(
    @Param('userId', ParseIntPipe) userId: number,
    @CurrentUser() user: AuthUser,
  ) {
    if (user?.id !== userId && user?.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Không có quyền xem lịch sử chat này');
    }
    return this.aiStockService.getHistoryByUser(userId);
  }
}
