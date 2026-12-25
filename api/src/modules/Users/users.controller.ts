import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { UserRole, UsersServiceToken } from 'src/shared';
import { Roles } from 'src/shared/decorator/roles.decorator';
import { UpdateUserDTO, UserDTO } from './users.dto';
import { UsersService } from './users.services';

/**
 * Quản trị tài khoản, chỉ ADMIN. Người dùng tự đăng ký qua /auth/register và
 * tự sửa hồ sơ qua /auth/profile.
 */
@ApiBearerAuth()
@Controller('/users')
@Roles(UserRole.ADMIN)
export class UsersController {
  constructor(
    @Inject(UsersServiceToken)
    protected usersService: UsersService,
  ) {}

  @Get('query')
  async getAllPagination(@Query() query: Record<string, any>) {
    const { page, limit, ...filters } = query;
    return this.usersService.paginate({}, page, limit, filters);
  }

  @Get()
  getAll() {
    return this.usersService.find();
  }

  @Get('/:id')
  get(@Param('id', ParseIntPipe) id: number) {
    return this.usersService.findOne(id);
  }

  @Post()
  post(@Body() body: UserDTO) {
    return this.usersService.create(body);
  }

  @Put('/:id')
  put(@Param('id', ParseIntPipe) id: number, @Body() body: UpdateUserDTO) {
    return this.usersService.updateOne(id, body);
  }

  @Delete('/:id')
  delete(@Param('id', ParseIntPipe) id: number) {
    return this.usersService.softDelete(id);
  }
}
