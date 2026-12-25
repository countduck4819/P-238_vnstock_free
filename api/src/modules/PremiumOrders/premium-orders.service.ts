import {
  Inject,
  Injectable,
  Logger,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { randomInt } from 'crypto';
import { Repository } from 'typeorm';
import { parsePaging } from 'src/shared/common/pagination';
import { BaseServices } from '../Base/base.services';
import { UsersEntities } from '../Users/users.entities';
import { PremiumOrderEntity } from './premium-orders.entities';

import {
  BaseResDataI,
  HttpStatusCode,
  ResponseCode,
  UsersRepository,
  AccountType,
  PremiumOrderStatus,
  PremiumOrdersRepository,
} from 'src/shared';

import {
  UpdatePremiumOrderStatusDto,
} from './premium-orders.dto';
import { PremiumOrderResI } from 'src/shared/type/premium-orders';
import { PayOS, type Webhook, type WebhookData } from '@payos/node';

import { ok } from 'src/shared/common/response';

@Injectable()
export class PremiumOrdersService
  extends BaseServices<PremiumOrderEntity>
  implements OnModuleInit
{
  private readonly logger = new Logger(PremiumOrdersService.name);
  private readonly payOS: PayOS | null;

  constructor(
    @Inject(PremiumOrdersRepository)
    protected readonly orderRepo: Repository<PremiumOrderEntity>,

    @Inject(UsersRepository)
    protected readonly userRepo: Repository<any>,
  ) {
    super(orderRepo);

    const { PAYOS_CLIENT_ID, PAYOS_API_KEY, PAYOS_CHECKSUM_KEY } = process.env;
    this.payOS =
      PAYOS_CLIENT_ID && PAYOS_API_KEY && PAYOS_CHECKSUM_KEY
        ? new PayOS({
            clientId: PAYOS_CLIENT_ID,
            apiKey: PAYOS_API_KEY,
            checksumKey: PAYOS_CHECKSUM_KEY,
          })
        : null;
    if (!this.payOS) {
      this.logger.warn(
        'PayOS credentials are absent; Premium payment is unavailable but the API remains online.',
      );
    }
  }

  private requirePayOS(): PayOS {
    if (!this.payOS) {
      throw new ServiceUnavailableException(
        'Premium payment is not configured for this deployment.',
      );
    }
    return this.payOS;
  }

  /** Mã đơn duy nhất: thời gian (ms) + 3 số ngẫu nhiên, vừa giới hạn của PayOS. */
  private generateOrderCode() {
    return `${Date.now()}${String(randomInt(1000)).padStart(3, '0')}`;
  }

  /** Giá luôn lấy từ cấu hình máy chủ, không bao giờ từ client. */
  private premiumPrice(): number {
    const price = Number(process.env.PREMIUM_PRICE);
    if (!Number.isInteger(price) || price <= 0) {
      throw new ServiceUnavailableException('Chưa cấu hình giá gói Premium.');
    }
    return price;
  }

  getPrice() {
    return ok('Giá gói Premium', { price: this.premiumPrice() });
  }

  async createPremiumOrder(userId: number) {
    try {
      const payOS = this.requirePayOS();
      const orderCode = this.generateOrderCode();
      const user = await this.userRepo.findOne({
        where: { id: userId },
      });

      if (!user) {
        return {
          status: HttpStatusCode.NOT_FOUND,
          code: ResponseCode.ERROR,
          message: 'Không tìm thấy user',
          data: null,
        };
      }

      if (user.accountType === AccountType.PREMIUM) {
        return {
          status: HttpStatusCode.BAD_REQUEST,
          code: ResponseCode.ERROR,
          message: 'Tài khoản đã là hội viên Premium',
          data: null,
        };
      }

      const amount = this.premiumPrice();

      const order = await this.orderRepo.save({
        orderCode,
        userId,
        amount: amount,
        status: PremiumOrderStatus.PENDING,
      });

      const body = {
        orderCode: Number(orderCode),
        amount: amount,
        // PayOS giới hạn 25 ký tự nên không dùng họ tên.
        description: `Premium ${user.id}`,
        returnUrl: `${process.env.DOMAIN_WEB}/payment/success`,
        cancelUrl: `${process.env.DOMAIN_WEB}/payment/cancel`,
      };

      const payLink = await payOS.paymentRequests.create(body);

      return {
        status: HttpStatusCode.OK,
        code: ResponseCode.SUCCESS,
        message: 'Tạo hóa đơn Premium thành công',
        data: { payLink, order },
      };
    } catch (e) {
      this.logger.error('Lỗi khi tạo hóa đơn Premium:', e);
      return {
        status: HttpStatusCode.INTERNAL_ERROR,
        code: ResponseCode.ERROR,
        message: (e as Error).message,
        data: null,
      };
    }
  }

  async findPaginated(
    query: Record<string, any>,
  ): Promise<BaseResDataI<PremiumOrderResI[] | null>> {
    try {
      const { page, limit } = parsePaging(query.page, query.limit);

      const { page: _p, limit: _l, search, ...condition } = query;

      const qb = this.orderRepo
        .createQueryBuilder('order')
        .leftJoin('order.user', 'user')
        .addSelect([
          'user.id',
          'user.username',
          'user.fullName',
          'user.email',
          'user.accountType',
        ])
        .orderBy('order.id', 'DESC')
        .skip((page - 1) * limit)
        .take(limit);

      if (condition.status) {
        qb.andWhere('order.status = :status', { status: condition.status });
      }

      if (condition.fullName?.trim()) {
        qb.andWhere('user.fullName ILIKE :fullName', {
          fullName: `%${condition.fullName.trim()}%`,
        });
      }

      if (condition.orderCode) {
        qb.andWhere('order.orderCode ILIKE :orderCode', {
          orderCode: `%${condition.orderCode}%`,
        });
      }

      const [data, total] = await qb.getManyAndCount();

      return {
        status: HttpStatusCode.OK,
        code: ResponseCode.SUCCESS,
        message: 'Lấy danh sách hóa đơn Premium thành công',
        data: data as any,
        meta: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      };
    } catch (error) {
      this.logger.error('Lỗi findPaginated Premium Order:', error);
      return {
        status: HttpStatusCode.INTERNAL_ERROR,
        code: ResponseCode.ERROR,
        message: (error as Error).message,
        data: null,
      };
    }
  }

  // async handleWebhook(body: any) {
  //   console.log('web hook chayj chuwa')
  //   try {
  //     const verified = this.payOS.webhooks.verify(body);
  //     if (!verified) return { ok: false };
  //   } catch (error) {
  //     this.logger.error('Lỗi verify webhook:', error);
  //     return { ok: false };
  //   }

  //   const { data } = body;
  //   const { orderCode, amount, status, transactionId, paymentMethod } = data;

  //   let internalStatus: PremiumOrderStatus;

  //   if (status === 'PAID') internalStatus = PremiumOrderStatus.PAID;
  //   else if (status === 'CANCELLED') internalStatus = PremiumOrderStatus.CANCEL;
  //   else return { ok: true };

  //   const order = await this.orderRepo.findOne({ where: { orderCode } });
  //   if (!order) return { ok: false };

  //   if (+(order?.amount || Number(process.env.PREMIUM_PRICE)) !== +amount) {
  //     this.logger.error(
  //       `Số tiền không khớp: DB=${order.amount} vs PayOS=${amount}`,
  //     );
  //     return { ok: false };
  //   }

  //   if (order.status === PremiumOrderStatus.PAID) {
  //     return { ok: true };
  //   }

  //   await this.orderRepo.update(
  //     { id: order.id },
  //     {
  //       status: internalStatus,
  //       transactionId,
  //       paymentMethod,
  //     },
  //   );

  //   if (internalStatus === PremiumOrderStatus.PAID) {
  //     await this.userRepo.update(order.userId, {
  //       accountType: AccountType.PREMIUM,
  //     });
  //   }

  //   return { ok: true };
  // }
  async handleWebhook(body: Webhook) {
    let data: WebhookData;
    try {
      data = await this.requirePayOS().webhooks.verify(body);
    } catch (error) {
      this.logger.warn(`Webhook bị từ chối: ${(error as Error).message}`);
      return { ok: false, error: 'Invalid webhook signature' };
    }

    // Chữ ký chỉ bao phủ `data`, nên trạng thái đọc từ data.code thay vì
    // trường `success` bên ngoài.
    const paid = data.code === '00';
    const orderCode = String(data.orderCode);

    // Cập nhật đơn và nâng cấp tài khoản cùng thành công hoặc cùng thất bại;
    // khóa hàng để webhook gửi lặp không xử lý hai lần.
    return this.orderRepo.manager.transaction(async (manager) => {
      const order = await manager
        .createQueryBuilder(PremiumOrderEntity, 'premiumOrder')
        .setLock('pessimistic_write')
        .where('premiumOrder.orderCode = :orderCode', { orderCode })
        .getOne();
      if (!order) return { ok: false, error: 'Order not found' };
      if (order.status === PremiumOrderStatus.PAID) {
        return { ok: true, message: 'Already processed' };
      }
      if (Number(order.amount) !== Number(data.amount)) {
        this.logger.error(
          `Đơn ${orderCode} lệch số tiền: DB=${order.amount}, PayOS=${data.amount}`,
        );
        return { ok: false, error: 'Amount mismatch' };
      }

      const status = paid ? PremiumOrderStatus.PAID : PremiumOrderStatus.CANCEL;
      await manager.update(PremiumOrderEntity, order.id, {
        status,
        transactionId: data.reference,
        paymentMethod: data.counterAccountBankName || 'BANK_TRANSFER',
      });
      if (paid) {
        await manager.update(UsersEntities, order.userId, {
          accountType: AccountType.PREMIUM,
        });
      }
      this.logger.log(`Đơn ${orderCode} chuyển sang ${status}`);
      return {
        ok: true,
        message: 'Webhook processed successfully',
        orderCode,
        status,
      };
    });
  }

  async onModuleInit() {
    this.logger.log('PremiumOrdersService initialized.');
  }

  async updatePremiumOrder(
    id: number,
    dto: UpdatePremiumOrderStatusDto,
  ): Promise<BaseResDataI<any>> {
    try {
      const order = await this.orderRepo.findOne({ where: { id } });
      if (!order) {
        return {
          status: HttpStatusCode.NOT_FOUND,
          code: ResponseCode.ERROR,
          message: 'Không tìm thấy hóa đơn',
          data: null,
        };
      }

      await this.orderRepo.update({ id }, dto);

      const updated = await this.orderRepo.findOne({ where: { id } });

      return {
        status: HttpStatusCode.OK,
        code: ResponseCode.SUCCESS,
        message: 'Cập nhật hóa đơn thành công',
        data: updated,
      };
    } catch (error) {
      this.logger.error('Lỗi update Premium Order:', error);
      return {
        status: HttpStatusCode.INTERNAL_ERROR,
        code: ResponseCode.ERROR,
        message: (error as Error).message,
        data: null,
      };
    }
  }

  async deletePremiumOrder(id: number): Promise<BaseResDataI<any>> {
    try {
      const order = await this.orderRepo.findOne({ where: { id } });
      if (!order) {
        return {
          status: HttpStatusCode.NOT_FOUND,
          code: ResponseCode.ERROR,
          message: 'Không tìm thấy hóa đơn',
          data: null,
        };
      }

      await this.orderRepo.delete(id);

      return {
        status: HttpStatusCode.OK,
        code: ResponseCode.SUCCESS,
        message: 'Xóa hóa đơn thành công',
        data: { id },
      };
    } catch (error) {
      this.logger.error('Lỗi delete Premium Order:', error);
      return {
        status: HttpStatusCode.INTERNAL_ERROR,
        code: ResponseCode.ERROR,
        message: (error as Error).message,
        data: null,
      };
    }
  }
}
