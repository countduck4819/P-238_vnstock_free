import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  ParseIntPipe,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PriceAlertsServiceToken } from 'src/shared';
import type { AuthUser } from 'src/shared/decorator/current-user.decorator';
import { CurrentUser } from 'src/shared/decorator/current-user.decorator';
import { CreatePriceAlertDto } from './price-alerts.dto';
import { PriceAlertsService } from './price-alerts.service';

@ApiTags('Price alerts')
@ApiBearerAuth()
@Controller('/price-alerts')
export class PriceAlertsController {
  constructor(
    @Inject(PriceAlertsServiceToken)
    private readonly priceAlertsService: PriceAlertsService,
  ) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.priceAlertsService.list(user.id);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreatePriceAlertDto) {
    return this.priceAlertsService.create(user.id, dto);
  }

  @Delete('/:id')
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.priceAlertsService.remove(user.id, id);
  }
}
