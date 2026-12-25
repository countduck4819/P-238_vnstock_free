import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { Roles } from 'src/shared/decorator/roles.decorator';
import { Public } from 'src/shared/decorator/is-public.decorator';
import { PremiumOrdersServiceToken, UserRole } from 'src/shared';

import { UpdatePremiumOrderStatusDto } from './premium-orders.dto';
import { PremiumOrdersService } from './premium-orders.service';

@ApiBearerAuth()
@Controller('/premium-orders')
export class PremiumOrdersController {
  constructor(
    @Inject(PremiumOrdersServiceToken)
    protected readonly service: PremiumOrdersService,
  ) {}

  /** Danh sách */
  @Get()
  @Roles(UserRole.ADMIN)
  getAll(@Query() query: Record<string, any>) {
    return this.service.findPaginated(query);
  }

  /** Giá gói đang bán, để trang nâng cấp hiện đúng số tiền sẽ thu. */
  @Public()
  @Get('/price')
  price() {
    return this.service.getPrice();
  }

  /** Chi tiết */
  @Get(':id')
  @Roles(UserRole.ADMIN)
  get(@Param('id') id: number) {
    return this.service.findOne(id);
  }

  /** Tạo order + trả link thanh toán PayOS */
  @Post()
  @Roles(UserRole.USER)
  create(@Req() req: any) {
    return this.service.createPremiumOrder(req.user.id);
  }

  /** Webhook */
  @Post('/webhook')
  @Public()
  webhook(@Body() body: any) {
    // Lỗi hệ thống trả 5xx để PayOS gửi lại webhook thay vì mất thanh toán.
    return this.service.handleWebhook(body);
  }

  @Put(':id')
  @Roles(UserRole.ADMIN)
  update(@Param('id') id: number, @Body() dto: UpdatePremiumOrderStatusDto) {
    return this.service.updatePremiumOrder(id, dto);
  }

  @Delete(':id')
  @Roles(UserRole.ADMIN)
  delete(@Param('id') id: number) {
    return this.service.deletePremiumOrder(id);
  }
}
