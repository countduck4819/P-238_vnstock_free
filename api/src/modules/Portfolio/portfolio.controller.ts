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
import { PortfolioServiceToken } from 'src/shared';
import type { AuthUser } from 'src/shared/decorator/current-user.decorator';
import { CurrentUser } from 'src/shared/decorator/current-user.decorator';
import { CreateTransactionDto } from './portfolio.dto';
import { PortfolioService } from './portfolio.service';

@ApiTags('Portfolio')
@ApiBearerAuth()
@Controller('/portfolio')
export class PortfolioController {
  constructor(
    @Inject(PortfolioServiceToken)
    private readonly portfolioService: PortfolioService,
  ) {}

  @Get()
  portfolio(@CurrentUser() user: AuthUser) {
    return this.portfolioService.getPortfolio(user.id);
  }

  @Get('/transactions')
  transactions(@CurrentUser() user: AuthUser) {
    return this.portfolioService.listTransactions(user.id);
  }

  @Post('/transactions')
  add(@CurrentUser() user: AuthUser, @Body() dto: CreateTransactionDto) {
    return this.portfolioService.addTransaction(user.id, dto);
  }

  @Delete('/transactions/:id')
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.portfolioService.removeTransaction(user.id, id);
  }
}
