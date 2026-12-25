import { Inject, Injectable } from '@nestjs/common';
import { IsNull, Repository } from 'typeorm';
import { NotificationsRepository, NotificationType } from 'src/shared';
import { ok } from 'src/shared/common/response';
import { NotificationEntity } from './notifications.entities';

const PAGE_SIZE = 30;

export interface NewNotification {
  userId: number;
  type: NotificationType;
  title: string;
  body?: string;
  link?: string;
}

@Injectable()
export class NotificationsService {
  constructor(
    @Inject(NotificationsRepository)
    private readonly repo: Repository<NotificationEntity>,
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
      items: items.map(
        ({ id, type, title, body, link, readAt, createdAt }) => ({
          id,
          type,
          title,
          body,
          link,
          readAt,
          createdAt,
        }),
      ),
    });
  }

  create(notification: NewNotification) {
    return this.repo.save(this.repo.create(notification));
  }

  async markRead(userId: number, id?: number) {
    await this.repo.update(
      { userId, readAt: IsNull(), ...(id === undefined ? {} : { id }) },
      { readAt: new Date() },
    );
    return ok('Đã đánh dấu đã đọc', null);
  }
}
