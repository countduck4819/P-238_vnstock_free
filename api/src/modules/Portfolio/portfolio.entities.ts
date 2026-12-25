import { Column, Entity, Index } from 'typeorm';
import { TradeSide } from 'src/shared';
import { BaseEntities } from '../Base/base.entities';

@Entity('portfolio_transactions')
export class PortfolioTransactionEntity extends BaseEntities {
  @Column({ type: 'int' })
  @Index()
  userId: number;

  @Column({ type: 'varchar', length: 12 })
  symbol: string;

  @Column({ type: 'enum', enum: TradeSide })
  side: TradeSide;

  @Column({ type: 'int' })
  quantity: number;

  /** Đồng/cổ phiếu, số nguyên để không sai số khi cộng dồn. */
  @Column({ type: 'int' })
  priceVnd: number;

  /** Phí và thuế (đồng). */
  @Column({ type: 'int', default: 0 })
  feeVnd: number;

  /** Ngày giao dịch YYYY-MM-DD. */
  @Column({ type: 'date' })
  tradedOn: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  note?: string | null;
}
