import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { IsNull, Repository } from 'typeorm';
import { CommunityReportRepository, CommunityServiceToken } from 'src/shared';
import { ok } from 'src/shared/common/response';
import { AuthUser } from 'src/shared/decorator/current-user.decorator';
import { CreateReportDto } from './community.dto';
import {
  CommunityCommentEntity,
  CommunityPostEntity,
  CommunityReportEntity,
} from './community.entities';
import { CommunityService } from './community.service';

/** Báo cáo nội dung vi phạm và xử lý của quản trị viên. */
@Injectable()
export class CommunityReportsService {
  constructor(
    @Inject(CommunityReportRepository)
    private readonly reportRepo: Repository<CommunityReportEntity>,
    @Inject(CommunityServiceToken)
    private readonly community: CommunityService,
  ) {}

  async create(dto: CreateReportDto, viewer: AuthUser) {
    await this.community.findReadablePost(dto.postId, viewer);
    if (dto.commentId) {
      const comment = await this.community.findComment(dto.commentId);
      if (comment.postId !== dto.postId) {
        throw new NotFoundException('Bình luận không tồn tại');
      }
    }
    const target = {
      postId: dto.postId,
      commentId: dto.commentId ?? IsNull(),
      reporterId: viewer.id,
      resolvedAt: IsNull(),
    };
    if (!(await this.reportRepo.existsBy(target))) {
      await this.reportRepo.save({
        postId: dto.postId,
        commentId: dto.commentId ?? null,
        reporterId: viewer.id,
        reason: dto.reason,
      });
    }
    return ok('Đã gửi báo cáo, cảm ơn bạn', null);
  }

  async listOpen() {
    const reports = await this.reportRepo.find({
      where: { resolvedAt: IsNull() },
      order: { id: 'DESC' },
      take: 100,
    });
    const manager = this.reportRepo.manager;
    const views = await Promise.all(
      reports.map(async (report) => {
        const target = report.commentId
          ? await manager.findOneBy(CommunityCommentEntity, {
              id: report.commentId,
            })
          : await manager.findOneBy(CommunityPostEntity, { id: report.postId });
        return {
          id: report.id,
          postId: report.postId,
          commentId: report.commentId ?? null,
          reason: report.reason,
          createdAt: report.createdAt,
          authorName: target?.authorName ?? null,
          // null khi tác giả đã tự xóa nội dung.
          content: target?.content.slice(0, 500) ?? null,
        };
      }),
    );
    return ok('Báo cáo chờ xử lý', views);
  }

  /** Xử lý mọi báo cáo đang mở của cùng một nội dung trong một lần. */
  async resolve(reportId: number, remove: boolean, viewer: AuthUser) {
    const report = await this.reportRepo.findOneBy({ id: reportId });
    if (!report) throw new NotFoundException('Báo cáo không tồn tại');
    if (remove) {
      const removal = report.commentId
        ? this.community.deleteComment(report.commentId, viewer)
        : this.community.deletePost(report.postId, viewer);
      await removal.catch((error) => {
        // Tác giả đã xóa trước đó thì chỉ còn việc đóng báo cáo.
        if (!(error instanceof NotFoundException)) throw error;
      });
    }
    await this.reportRepo.update(
      {
        postId: report.postId,
        commentId: report.commentId ?? IsNull(),
        resolvedAt: IsNull(),
      },
      { resolvedAt: new Date() },
    );
    return ok(remove ? 'Đã gỡ nội dung' : 'Đã bỏ qua báo cáo', null);
  }
}
