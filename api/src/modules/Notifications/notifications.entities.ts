import { Column, Entity, Index } from 'typeorm';
import { NotificationType } from 'src/shared';
import { BaseEntities } from '../Base/base.entities';

@Entity('notifications')
@Index(['userId', 'id'])
export class NotificationEntity extends BaseEntities {
  @Column({ type: 'int' })
  userId: number;

  @Column({ type: 'varchar', length: 30 })
  type: NotificationType;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  body?: string | null;

  /** Đường dẫn nội bộ trên web, ví dụ /ma-chung-khoan/FPT. */
  @Column({ type: 'varchar', length: 255, nullable: true })
  link?: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  readAt?: Date | null;
}
