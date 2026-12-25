import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  ParseIntPipe,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { NotificationsServiceToken } from 'src/shared';
import type { AuthUser } from 'src/shared/decorator/current-user.decorator';
import { CurrentUser } from 'src/shared/decorator/current-user.decorator';
import { NotificationsService } from './notifications.service';

@ApiTags('Notifications')
@ApiBearerAuth()
@Controller('/notifications')
export class NotificationsController {
  constructor(
    @Inject(NotificationsServiceToken)
    private readonly notificationsService: NotificationsService,
  ) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.notificationsService.list(user.id);
  }

  @HttpCode(HttpStatus.OK)
  @Post('/read')
  markAllRead(@CurrentUser() user: AuthUser) {
    return this.notificationsService.markRead(user.id);
  }

  @HttpCode(HttpStatus.OK)
  @Post('/:id/read')
  markRead(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.notificationsService.markRead(user.id, id);
  }
}
