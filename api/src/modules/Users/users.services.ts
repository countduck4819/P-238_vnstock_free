import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import {
  EntityManager,
  FindOptionsWhere,
  IsNull,
  Raw,
  Repository,
} from 'typeorm';
import {
  UsersRepository,
  UserSessionsRepository,
  UsersServiceI,
} from 'src/shared';
import { ok } from 'src/shared/common/response';
import { filterObjectColumnPublic } from 'src/shared/common/util';
import { BaseServices } from '../Base/base.services';
import { RealtimeService } from '../Realtime/realtime.service';
import { UserSessionEntity } from './user-session.entities';
import { UsersEntities } from './users.entities';

const BCRYPT_ROUNDS = 12;

export const hashPassword = (password: string) =>
  bcrypt.hash(password, BCRYPT_ROUNDS);

const sameEmail = (email: string): FindOptionsWhere<UsersEntities> => ({
  email: Raw((column) => `LOWER(${column}) = :email`, {
    email: email.toLowerCase(),
  }),
});

@Injectable()
export class UsersService
  extends BaseServices<UsersEntities>
  implements UsersServiceI
{
  protected privateColumns = ['password'];

  constructor(
    @Inject(UsersRepository)
    repository: Repository<UsersEntities>,
    @Inject(UserSessionsRepository)
    private readonly sessionRepository: Repository<UserSessionEntity>,
    private readonly realtime: RealtimeService,
  ) {
    super(repository);
  }

  /** Bản ghi kèm hash mật khẩu, chỉ dùng nội bộ để xác thực. */
  findByEmailWithPassword(email: string) {
    return this.findWithPassword(sameEmail(email));
  }

  findByIdWithPassword(id: number) {
    return this.findWithPassword({ id });
  }

  toPublic(user: UsersEntities) {
    return filterObjectColumnPublic(this.getPublishPropertyNameColumn(), user);
  }

  /**
   * Tạo tài khoản; `password` bỏ trống khi đăng ký qua Google/Facebook. Khóa
   * theo email trong transaction để hai request song song không tạo trùng.
   */
  async register(data: Partial<UsersEntities>): Promise<UsersEntities> {
    const email = (data.email ?? '').trim().toLowerCase();
    const password = data.password ? await hashPassword(data.password) : '';
    return this.repository.manager.transaction(async (manager) => {
      await this.assertEmailAvailable(manager, email);
      return manager.save(
        manager.create(UsersEntities, { ...data, email, password }),
      );
    });
  }

  async create(dataReq: any) {
    const user = await this.register(dataReq);
    return ok('Tạo tài khoản user thành công!', [this.toPublic(user)]) as any;
  }

  async updateOne(id: number, dataReq: any) {
    const changes = Object.fromEntries(
      Object.entries(this.convertDatabaseNameToProperty(dataReq)).filter(
        ([key, value]) => key !== 'id' && value !== undefined,
      ),
    ) as Partial<UsersEntities>;
    if (changes.password) {
      changes.password = await hashPassword(changes.password);
    }

    await this.repository.manager.transaction(async (manager) => {
      if (changes.email) {
        await this.assertEmailAvailable(manager, changes.email, id);
      }
      const exists = await manager.existsBy(UsersEntities, {
        id,
        active: true,
      });
      if (!exists) throw new NotFoundException('Không tìm thấy user');
      if (Object.keys(changes).length > 0) {
        await manager.update(UsersEntities, id, changes as any);
      }
    });
    if (changes.password) await this.revokeSessions(id);

    const user = await this.repository.findOneByOrFail({ id });
    return ok('Cập nhật tài khoản thành công', [this.toPublic(user)]) as any;
  }

  async softDelete(id: number) {
    const result = await super.softDelete(id);
    await this.revokeSessions(id);
    return result;
  }

  private revokeSessions(userId: number) {
    return this.sessionRepository.update(
      { userId, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );
    this.realtime.disconnectUser(userId);
  }

  private async assertEmailAvailable(
    manager: EntityManager,
    email: string,
    exceptId?: number,
  ) {
    await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
      `users:${email.toLowerCase()}`,
    ]);
    const existing = await manager.findOne(UsersEntities, {
      where: sameEmail(email),
      select: { id: true },
    });
    if (existing && existing.id !== exceptId) {
      throw new BadRequestException('Email đã tồn tại');
    }
  }

  private findWithPassword(where: FindOptionsWhere<UsersEntities>) {
    return this.repository
      .createQueryBuilder('user')
      .addSelect('user.password')
      .where(where)
      .andWhere('user.active = true')
      .orderBy('user.id', 'ASC')
      .getOne();
  }
}
