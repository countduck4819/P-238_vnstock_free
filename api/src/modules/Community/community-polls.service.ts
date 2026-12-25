import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { In, Repository } from 'typeorm';
import {
  CommunityPollRepository,
  CommunityPollVoteRepository,
  UsersRepository,
} from 'src/shared';
import { ok } from 'src/shared/common/response';
import { AuthUser } from 'src/shared/decorator/current-user.decorator';
import { UsersEntities } from '../Users/users.entities';
import { isAdmin } from './community-access.service';
import { MEMBER_COLUMNS, toCommunityMember } from './community-member';
import { CreatePollDto, PageQueryDto } from './community.dto';
import {
  CommunityPollEntity,
  CommunityPollVoteEntity,
} from './community.entities';

const DAY_MS = 24 * 60 * 60 * 1000;
const MARKET_OPTIONS = ['Tăng điểm', 'Giảm điểm', 'Đi ngang'];

const vietnamDate = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(
    new Date(),
  );

/** Khảo sát; mỗi người một phiếu, kết quả chỉ hiện sau khi bầu hoặc đã đóng. */
@Injectable()
export class CommunityPollsService {
  constructor(
    @Inject(CommunityPollRepository)
    private readonly pollRepo: Repository<CommunityPollEntity>,
    @Inject(CommunityPollVoteRepository)
    private readonly voteRepo: Repository<CommunityPollVoteEntity>,
    @Inject(UsersRepository)
    private readonly usersRepo: Repository<UsersEntities>,
  ) {}

  async list(query: PageQueryDto, viewer?: AuthUser) {
    const limit = query.limit ?? 20;
    const [polls, total] = await this.pollRepo.findAndCount({
      order: { id: 'DESC' },
      skip: ((query.page ?? 1) - 1) * limit,
      take: limit,
    });
    return ok('Danh sách khảo sát', {
      polls: await this.toViews(polls, viewer),
      total,
    });
  }

  /** Khảo sát VN-Index trong ngày, tự tạo khi có người mở lần đầu. */
  async marketPoll(viewer?: AuthUser) {
    const today = vietnamDate();
    const systemKey = `VNINDEX:${today}`;
    let poll = await this.pollRepo.findOneBy({ systemKey });
    if (!poll) {
      await this.pollRepo
        .createQueryBuilder()
        .insert()
        .values({
          systemKey,
          question: `Bạn dự đoán VN-Index thế nào? (khảo sát ngày ${today
            .split('-')
            .reverse()
            .join('/')})`,
          options: MARKET_OPTIONS,
          closesAt: new Date(`${today}T23:59:59+07:00`),
        })
        .orIgnore()
        .execute();
      poll = await this.pollRepo.findOneByOrFail({ systemKey });
    }
    const [view] = await this.toViews([poll], viewer);
    return ok('Khảo sát VN-Index', view);
  }

  async create(dto: CreatePollDto, viewer: AuthUser) {
    const poll = await this.pollRepo.save(
      this.pollRepo.create({
        userId: viewer.id,
        question: dto.question,
        options: dto.options,
        closesAt: new Date(Date.now() + dto.days * DAY_MS),
        createdBy: viewer.id,
      }),
    );
    const [view] = await this.toViews([poll], viewer);
    return ok('Đã tạo khảo sát', view);
  }

  async vote(pollId: number, option: number, viewer: AuthUser) {
    const poll = await this.findPoll(pollId);
    if (poll.closesAt.getTime() <= Date.now()) {
      throw new BadRequestException('Khảo sát đã đóng');
    }
    if (option >= poll.options.length) {
      throw new BadRequestException('Lựa chọn không hợp lệ');
    }
    const inserted = await this.voteRepo
      .createQueryBuilder()
      .insert()
      .values({ pollId, userId: viewer.id, optionIndex: option })
      .orIgnore()
      .returning('id')
      .execute();
    if ((inserted.raw as unknown[]).length === 0) {
      throw new BadRequestException('Bạn đã bình chọn khảo sát này');
    }
    const [view] = await this.toViews([poll], viewer);
    return ok('Cảm ơn bạn đã bình chọn', view);
  }

  async remove(pollId: number, viewer: AuthUser) {
    const poll = await this.findPoll(pollId);
    if (poll.userId !== viewer.id && !isAdmin(viewer)) {
      throw new ForbiddenException('Bạn không có quyền xóa khảo sát này');
    }
    await this.pollRepo.softDelete(pollId);
    return ok('Đã xóa khảo sát', null);
  }

  private async findPoll(pollId: number) {
    const poll = await this.pollRepo.findOneBy({ id: pollId });
    if (!poll) throw new NotFoundException('Khảo sát không tồn tại');
    return poll;
  }

  private async toViews(polls: CommunityPollEntity[], viewer?: AuthUser) {
    if (polls.length === 0) return [];
    const ids = polls.map((poll) => poll.id);
    const authorIds = polls.flatMap((poll) =>
      poll.userId ? [poll.userId] : [],
    );
    const [counts, mine, users] = await Promise.all([
      this.voteRepo
        .createQueryBuilder('vote')
        .select('vote.pollId', 'pollId')
        .addSelect('vote.optionIndex', 'optionIndex')
        .addSelect('COUNT(*)::int', 'count')
        .where('vote.pollId IN (:...ids)', { ids })
        .groupBy('vote.pollId')
        .addGroupBy('vote.optionIndex')
        .getRawMany<{ pollId: number; optionIndex: number; count: number }>(),
      viewer
        ? this.voteRepo.findBy({ pollId: In(ids), userId: viewer.id })
        : Promise.resolve<CommunityPollVoteEntity[]>([]),
      authorIds.length
        ? this.usersRepo.find({
            where: { id: In(authorIds) },
            select: MEMBER_COLUMNS,
          })
        : Promise.resolve<UsersEntities[]>([]),
    ]);
    const myVote = new Map(mine.map((vote) => [vote.pollId, vote.optionIndex]));
    const authors = new Map(
      users.map((user) => [user.id, toCommunityMember(user)]),
    );

    return polls.map((poll) => {
      const votes = poll.options.map(
        (_, index) =>
          counts.find(
            (row) => row.pollId === poll.id && row.optionIndex === index,
          )?.count ?? 0,
      );
      const isClosed = poll.closesAt.getTime() <= Date.now();
      const votedOption = myVote.get(poll.id) ?? null;
      const showResults = isClosed || votedOption !== null;
      return {
        id: poll.id,
        question: poll.question,
        author: poll.userId ? (authors.get(poll.userId) ?? null) : null,
        options: poll.options.map((label, index) => ({
          label,
          votes: showResults ? votes[index] : null,
        })),
        totalVotes: votes.reduce((sum, count) => sum + count, 0),
        votedOption,
        isClosed,
        closesAt: poll.closesAt,
        createdAt: poll.createdAt,
        canDelete: Boolean(
          viewer && (viewer.id === poll.userId || isAdmin(viewer)),
        ),
      };
    });
  }
}
