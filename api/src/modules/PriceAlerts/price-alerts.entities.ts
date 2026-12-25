import { Column, Entity, Index } from 'typeorm';
import { PriceAlertDirection, PriceAlertStatus } from 'src/shared';
import { BaseEntities } from '../Base/base.entities';

@Entity('price_alerts')
export class PriceAlertEntity extends BaseEntities {
  @Column({ type: 'int' })
  @Index()
  userId: number;

  @Column({ type: 'varchar', length: 12 })
  symbol: string;

  @Column({ type: 'enum', enum: PriceAlertDirection })
  direction: PriceAlertDirection;

  /** Nghìn đồng, cùng đơn vị với dữ liệu giá. */
  @Column({ type: 'float' })
  targetPrice: number;

  @Column({
    type: 'enum',
    enum: PriceAlertStatus,
    default: PriceAlertStatus.ACTIVE,
  })
  @Index()
  status: PriceAlertStatus;

  @Column({ type: 'timestamptz', nullable: true })
  triggeredAt?: Date | null;

  @Column({ type: 'float', nullable: true })
  triggeredPrice?: number | null;
}
