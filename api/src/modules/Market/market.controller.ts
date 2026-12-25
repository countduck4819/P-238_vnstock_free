import { Controller, Get, Inject, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { MarketServiceToken } from 'src/shared';
import { Public } from 'src/shared/decorator/is-public.decorator';
import { ScreenerQueryDto } from './market.dto';
import { MarketService } from './market.service';

@ApiTags('Market')
@Public()
@Controller('/market')
export class MarketController {
  constructor(
    @Inject(MarketServiceToken)
    private readonly marketService: MarketService,
  ) {}

  /** Chỉ số, độ rộng, top tăng/giảm và giá trị giao dịch của phiên gần nhất. */
  @Get('/summary')
  summary() {
    return this.marketService.getSummary();
  }

  /** Bảng giá kèm bộ lọc cổ phiếu. */
  @Get('/screener')
  screener(@Query() query: ScreenerQueryDto) {
    return this.marketService.screen(query);
  }
}
