import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Repository } from 'typeorm';
import {
  MarketServiceToken,
  NotificationsServiceToken,
  NotificationType,
  PriceAlertDirection,
  PriceAlertsRepository,
  PriceAlertStatus,
} from 'src/shared';
import { ok } from 'src/shared/common/response';
import { normalizeSymbol } from 'src/shared/common/symbol';
import { MarketService } from '../Market/market.service';
import { NotificationsService } from '../Notifications/notifications.service';
import { CreatePriceAlertDto } from './price-alerts.dto';
import { PriceAlertEntity } from './price-alerts.entities';

const MAX_ACTIVE_ALERTS = 50;

export const isAlertReached = (
  direction: PriceAlertDirection,
  targetPrice: number,
  price: number,
): boolean =>
  direction === PriceAlertDirection.ABOVE
    ? price >= targetPrice
    : price <= targetPrice;

const formatPrice = (price: number) =>
  price.toLocaleString('vi-VN', { maximumFractionDigits: 2 });

/** Cảnh báo giá dựa trên giá đóng cửa phiên gần nhất của python_data. */
@Injectable()
export class PriceAlertsService {
  private readonly logger = new Logger(PriceAlertsService.name);
  private checking = false;

  constructor(
    @Inject(PriceAlertsRepository)
    private readonly repo: Repository<PriceAlertEntity>,
    @Inject(MarketServiceToken)
    private readonly market: MarketService,
    @Inject(NotificationsServiceToken)
    private readonly notifications: NotificationsService,
  ) {}

  async list(userId: number) {
    const alerts = await this.repo.find({
      where: { userId },
      order: { status: 'ASC', id: 'DESC' },
      take: 200,
    });
    const quotes = await this.market.getQuotesFor([
      ...new Set(alerts.map((alert) => alert.symbol)),
    ]);
    return ok(
      'Danh sách cảnh báo giá',
      alerts.map((alert) => ({
        id: alert.id,
        symbol: alert.symbol,
        direction: alert.direction,
        targetPrice: alert.targetPrice,
        status: alert.status,
        createdAt: alert.createdAt,
        triggeredAt: alert.triggeredAt ?? null,
        triggeredPrice: alert.triggeredPrice ?? null,
        currentPrice: quotes.get(alert.symbol)?.price ?? null,
      })),
    );
  }

  async create(userId: number, dto: CreatePriceAlertDto) {
    const symbol = normalizeSymbol(dto.symbol);
    await this.market.assertStockExists(symbol);
    const active = await this.repo.countBy({
      userId,
      status: PriceAlertStatus.ACTIVE,
    });
    if (active >= MAX_ACTIVE_ALERTS) {
      throw new BadRequestException(
        `Tối đa ${MAX_ACTIVE_ALERTS} cảnh báo đang hoạt động`,
      );
    }
    const quote = (await this.market.getQuotesFor([symbol])).get(symbol);
    if (quote && isAlertReached(dto.direction, dto.targetPrice, quote.price)) {
      throw new BadRequestException(
        `${symbol} đang ở ${formatPrice(quote.price)}, đã thỏa điều kiện này`,
      );
    }
    const alert = await this.repo.save(
      this.repo.create({
        userId,
        symbol,
        direction: dto.direction,
        targetPrice: dto.targetPrice,
      }),
    );
    return ok('Đã tạo cảnh báo giá', { id: alert.id });
  }

  async remove(userId: number, id: number) {
    const result = await this.repo.delete({ id, userId });
    if (!result.affected) {
      throw new NotFoundException('Cảnh báo không tồn tại');
    }
    return ok('Đã xóa cảnh báo giá', null);
  }

  @Cron(CronExpression.EVERY_5_MINUTES)
  async checkAlerts() {
    if (this.checking) return;
    this.checking = true;
    try {
      const alerts = await this.repo.findBy({
        status: PriceAlertStatus.ACTIVE,
      });
      if (alerts.length === 0) return;
      const quotes = await this.market.getQuotesFor([
        ...new Set(alerts.map((alert) => alert.symbol)),
      ]);
      for (const alert of alerts) {
        const price = quotes.get(alert.symbol)?.price;
        if (
          price !== undefined &&
          isAlertReached(alert.direction, alert.targetPrice, price)
        ) {
          await this.trigger(alert, price);
        }
      }
    } catch (error) {
      this.logger.error(`Kiểm tra cảnh báo lỗi: ${(error as Error).message}`);
    } finally {
      this.checking = false;
    }
  }

  private async trigger(alert: PriceAlertEntity, price: number) {
    // Điều kiện status trong WHERE đảm bảo mỗi cảnh báo chỉ báo đúng một lần.
    const result = await this.repo.update(
      { id: alert.id, status: PriceAlertStatus.ACTIVE },
      {
        status: PriceAlertStatus.TRIGGERED,
        triggeredAt: new Date(),
        triggeredPrice: price,
      },
    );
    if (!result.affected) return;
    const verb =
      alert.direction === PriceAlertDirection.ABOVE
        ? 'đã tăng tới'
        : 'đã giảm tới';
    await this.notifications.create({
      userId: alert.userId,
      type: NotificationType.PRICE_ALERT,
      title: `${alert.symbol} ${verb} ${formatPrice(price)}`,
      body: `Giá đóng cửa đã chạm mức cảnh báo ${formatPrice(alert.targetPrice)} (nghìn đồng).`,
      link: `/ma-chung-khoan/${alert.symbol}`,
    });
  }
}
