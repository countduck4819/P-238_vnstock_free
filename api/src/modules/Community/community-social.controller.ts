import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { UserRole } from 'src/shared';
import type { AuthUser } from 'src/shared/decorator/current-user.decorator';
import { CurrentUser } from 'src/shared/decorator/current-user.decorator';
import { Public } from 'src/shared/decorator/is-public.decorator';
import { Roles } from 'src/shared/decorator/roles.decorator';
import { CommunityGroupChatService } from './community-group-chat.service';
import { CommunityGroupsService } from './community-groups.service';
import { CommunityMembersService } from './community-members.service';
import { CommunityPollsService } from './community-polls.service';
import { CommunityReportsService } from './community-reports.service';
import {
  ChatMuteDto,
  CreatePollDto,
  CreateReportDto,
  GetMessagesQueryDto,
  ListGroupsQueryDto,
  PageQueryDto,
  ReadGroupChatDto,
  ResolveReportDto,
  SaveGroupDto,
  SendMessageDto,
  TransferGroupDto,
  UpdateGroupMemberDto,
  VotePollDto,
} from './community.dto';

const FEW_PER_HOUR = { default: { limit: 10, ttl: 60 * 60_000 } };

/** Thành viên, hội nhóm, khảo sát và báo cáo vi phạm. */
@ApiTags('Community')
@ApiBearerAuth()
@Controller('/community')
export class CommunitySocialController {
  constructor(
    private readonly members: CommunityMembersService,
    private readonly groups: CommunityGroupsService,
    private readonly groupChat: CommunityGroupChatService,
    private readonly polls: CommunityPollsService,
    private readonly reports: CommunityReportsService,
  ) {}

  // ---- Thành viên ---------------------------------------------------------

  @Public()
  @Get('/top-members')
  topMembers(@CurrentUser() user?: AuthUser) {
    return this.members.topMembers(user);
  }

  @Get('/blocked-members')
  blockedMembers(@CurrentUser() user: AuthUser) {
    return this.members.listBlocked(user);
  }

  @Public()
  @Get('/members/:id')
  profile(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user?: AuthUser,
  ) {
    return this.members.getProfile(id, user);
  }

  @Public()
  @Get('/members/:id/followers')
  followers(
    @Param('id', ParseIntPipe) id: number,
    @Query() query: PageQueryDto,
  ) {
    return this.members.listFollows(id, 'followers', query);
  }

  @Public()
  @Get('/members/:id/following')
  following(
    @Param('id', ParseIntPipe) id: number,
    @Query() query: PageQueryDto,
  ) {
    return this.members.listFollows(id, 'following', query);
  }

  @UseGuards(ThrottlerGuard)
  @Post('/members/:id/follow')
  follow(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser) {
    return this.members.follow(user, id);
  }

  @Delete('/members/:id/follow')
  unfollow(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: AuthUser,
  ) {
    return this.members.unfollow(user, id);
  }

  @Post('/members/:id/block')
  block(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser) {
    return this.members.block(user, id);
  }

  @Delete('/members/:id/block')
  unblock(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: AuthUser,
  ) {
    return this.members.unblock(user, id);
  }

  // ---- Hội nhóm -----------------------------------------------------------

  @Public()
  @Get('/groups')
  listGroups(
    @Query() query: ListGroupsQueryDto,
    @CurrentUser() user?: AuthUser,
  ) {
    return this.groups.list(query, user);
  }

  @UseGuards(ThrottlerGuard)
  @Throttle(FEW_PER_HOUR)
  @Post('/groups')
  createGroup(@Body() dto: SaveGroupDto, @CurrentUser() user: AuthUser) {
    return this.groups.create(dto, user);
  }

  @Get('/group-chats')
  groupChats(@CurrentUser() user: AuthUser) {
    return this.groupChat.listChats(user.id);
  }

  @Get('/groups/:id/messages')
  groupMessages(
    @Param('id', ParseIntPipe) id: number,
    @Query() query: GetMessagesQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.groupChat.getMessages(user.id, id, query);
  }

  @UseGuards(ThrottlerGuard)
  @Post('/groups/:id/messages')
  sendGroupMessage(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SendMessageDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.groupChat.send(user.id, id, dto.content);
  }

  @Delete('/groups/:id/messages/:messageId')
  removeGroupMessage(
    @Param('id', ParseIntPipe) id: number,
    @Param('messageId', ParseIntPipe) messageId: number,
    @CurrentUser() user: AuthUser,
  ) {
    return this.groupChat.remove(id, messageId, user);
  }

  @Post('/groups/:id/read')
  readGroupChat(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ReadGroupChatDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.groupChat.markRead(user.id, id, dto.messageId);
  }

  @Put('/groups/:id/chat-mute')
  muteGroupChat(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ChatMuteDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.groupChat.setChatMuted(user.id, id, dto.muted);
  }

  @UseGuards(ThrottlerGuard)
  @Post('/groups/:id/invites/:userId')
  inviteMember(
    @Param('id', ParseIntPipe) id: number,
    @Param('userId', ParseIntPipe) userId: number,
    @CurrentUser() user: AuthUser,
  ) {
    return this.groups.invite(id, userId, user);
  }

  @Post('/groups/:id/bans/:userId')
  banMember(
    @Param('id', ParseIntPipe) id: number,
    @Param('userId', ParseIntPipe) userId: number,
    @CurrentUser() user: AuthUser,
  ) {
    return this.groups.ban(id, userId, user);
  }

  @Post('/groups/:id/transfer')
  transferGroup(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: TransferGroupDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.groups.transfer(id, dto.userId, user);
  }

  @Put('/groups/:id/members/:userId')
  updateMember(
    @Param('id', ParseIntPipe) id: number,
    @Param('userId', ParseIntPipe) userId: number,
    @Body() dto: UpdateGroupMemberDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.groups.updateMember(id, userId, dto, user);
  }

  @Public()
  @Get('/groups/:id')
  getGroup(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user?: AuthUser,
  ) {
    return this.groups.get(id, user);
  }

  @Put('/groups/:id')
  updateGroup(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SaveGroupDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.groups.update(id, dto, user);
  }

  @Delete('/groups/:id')
  removeGroup(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: AuthUser,
  ) {
    return this.groups.remove(id, user);
  }

  @UseGuards(ThrottlerGuard)
  @Post('/groups/:id/join')
  joinGroup(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: AuthUser,
  ) {
    return this.groups.join(id, user);
  }

  @Delete('/groups/:id/join')
  leaveGroup(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: AuthUser,
  ) {
    return this.groups.leave(id, user);
  }

  @Public()
  @Get('/groups/:id/members')
  groupMembers(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user?: AuthUser,
  ) {
    return this.groups.listMembers(id, user);
  }

  @Post('/groups/:id/members/:userId')
  approveMember(
    @Param('id', ParseIntPipe) id: number,
    @Param('userId', ParseIntPipe) userId: number,
    @CurrentUser() user: AuthUser,
  ) {
    return this.groups.approve(id, userId, user);
  }

  @Delete('/groups/:id/members/:userId')
  removeMember(
    @Param('id', ParseIntPipe) id: number,
    @Param('userId', ParseIntPipe) userId: number,
    @CurrentUser() user: AuthUser,
  ) {
    return this.groups.removeMember(id, userId, user);
  }

  // ---- Khảo sát -----------------------------------------------------------

  @Public()
  @Get('/polls')
  listPolls(@Query() query: PageQueryDto, @CurrentUser() user?: AuthUser) {
    return this.polls.list(query, user);
  }

  @Public()
  @Get('/polls/market')
  marketPoll(@CurrentUser() user?: AuthUser) {
    return this.polls.marketPoll(user);
  }

  @UseGuards(ThrottlerGuard)
  @Throttle(FEW_PER_HOUR)
  @Post('/polls')
  createPoll(@Body() dto: CreatePollDto, @CurrentUser() user: AuthUser) {
    return this.polls.create(dto, user);
  }

  @Post('/polls/:id/vote')
  votePoll(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: VotePollDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.polls.vote(id, dto.option, user);
  }

  @Delete('/polls/:id')
  removePoll(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: AuthUser,
  ) {
    return this.polls.remove(id, user);
  }

  // ---- Báo cáo vi phạm ----------------------------------------------------

  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 20, ttl: 60 * 60_000 } })
  @Post('/reports')
  report(@Body() dto: CreateReportDto, @CurrentUser() user: AuthUser) {
    return this.reports.create(dto, user);
  }

  @Roles(UserRole.ADMIN)
  @Get('/reports')
  openReports() {
    return this.reports.listOpen();
  }

  @Roles(UserRole.ADMIN)
  @Post('/reports/:id/resolve')
  resolveReport(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ResolveReportDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.reports.resolve(id, dto.remove, user);
  }
}
