import { Column, Entity, Index } from 'typeorm';
import { BaseEntities } from '../Base/base.entities';

/** Yêu cầu đặt lại mật khẩu, dùng một lần. Chỉ lưu SHA-256 của token. */
@Entity('password_resets')
export class PasswordResetEntity extends BaseEntities {
  @Column({ type: 'int' })
  @Index()
  userId: number;

  @Column({ type: 'varchar', length: 64, unique: true })
  tokenHash: string;

  @Column({ type: 'timestamptz' })
  expiresAt: Date;

  @Column({ type: 'timestamptz', nullable: true })
  usedAt?: Date | null;
}
