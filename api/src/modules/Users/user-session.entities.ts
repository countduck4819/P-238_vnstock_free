import { Column, Entity, Index } from 'typeorm';
import { BaseEntities } from '../Base/base.entities';

/**
 * Một phiên đăng nhập trên một thiết bị. Chỉ lưu SHA-256 của refresh token;
 * token gốc chỉ nằm trong cookie httpOnly của trình duyệt.
 */
@Entity('user_sessions')
export class UserSessionEntity extends BaseEntities {
  @Column({ type: 'int' })
  @Index()
  userId: number;

  @Column({ type: 'varchar', length: 64 })
  tokenHash: string;

  /** Token ngay trước lần xoay gần nhất, để phát hiện token bị dùng lại. */
  @Column({ type: 'varchar', length: 64, nullable: true })
  previousTokenHash?: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  rotatedAt?: Date | null;

  @Column({ type: 'timestamptz' })
  lastUsedAt: Date;

  @Column({ type: 'timestamptz' })
  expiresAt: Date;

  @Column({ type: 'timestamptz', nullable: true })
  revokedAt?: Date | null;

  @Column({ type: 'varchar', length: 300, nullable: true })
  userAgent?: string | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  ip?: string | null;
}
