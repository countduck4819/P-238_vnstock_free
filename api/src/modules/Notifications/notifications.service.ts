import { Inject, Injectable } from '@nestjs/common';
import { IsNull, Repository } from 'typeorm';
import { NotificationsRepository, NotificationType } from 'src/shared';
import { ok } from 'src/shared/common/response';
import { ServerEvent } from '../Realtime/realtime.events';
import { RealtimeService } from '../Realtime/realtime.service';
import { NotificationEntity } from './notifications.entities';

const PAGE_SIZE = 30;

export interface NewNotification {
  userId: number;
  type: NotificationType;
  title: string;
  body?: string;
  link?: string;
}

const toView = ({
  id,
  type,
  title,
  body,
  link,
  readAt,
  createdAt,
}: NotificationEntity) => ({
  id,
  type,
  title,
  body: body ?? null,
  link: link ?? null,
  readAt: readAt ?? null,
  createdAt,
});

@Injectable()
export class NotificationsService {
  constructor(
    @Inject(NotificationsRepository)
    private readonly repo: Repository<NotificationEntity>,
    private readonly realtime: RealtimeService,
  ) {}

  async list(userId: number) {
    const [items, unread] = await Promise.all([
      this.repo.find({
        where: { userId },
        order: { id: 'DESC' },
        take: PAGE_SIZE,
      }),
      this.repo.countBy({ userId, readAt: IsNull() }),
    ]);
    return ok('Danh sách thông báo', {
      unread,
      items: items.map(toView),
    });
  }

  /** Lưu và đẩy ngay lên chuông của người nhận nếu họ đang mở trang. */
  async create(notification: NewNotification) {
    const saved = await this.repo.save(this.repo.create(notification));
    this.realtime.emitToUsers(
      [saved.userId],
      ServerEvent.NOTIFICATION_NEW,
      toView(saved),
    );
  }

  /**
   * Bỏ qua khi đang có thông báo giống hệt chưa đọc, để bấm thích rồi bỏ thích
   * nhiều lần không làm ngập chuông của người nhận.
   */
  async createOnce(notification: NewNotification) {
    const { userId, type, title, link } = notification;
    const pending = await this.repo.existsBy({
      userId,
      type,
      title,
      link: link ?? IsNull(),
      // Hai bình luận khác nội dung là hai việc khác nhau.
      body: notification.body ?? IsNull(),
      readAt: IsNull(),
    });
    if (!pending) await this.create(notification);
  }

  async markRead(userId: number, id?: number) {
    await this.repo.update(
      { userId, readAt: IsNull(), ...(id === undefined ? {} : { id }) },
      { readAt: new Date() },
    );
    return ok('Đã đánh dấu đã đọc', null);
  }
}
