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
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { CommunityService } from './community.service';
import { CommunityMessagesService } from './community-messages.service';
import {
  CommunityMessagesServiceToken,
  CommunityServiceToken,
} from 'src/shared';
import { Public } from 'src/shared/decorator/is-public.decorator';
import { CurrentUser } from 'src/shared/decorator/current-user.decorator';
import type { AuthUser } from 'src/shared/decorator/current-user.decorator';
import {
  CreateCommunityCommentDto,
  CreateCommunityPostDto,
  GetCommunityPostsQueryDto,
  GetMessagesQueryDto,
  SearchMembersQueryDto,
  SendMessageDto,
  StartConversationDto,
  UpdateCommunityPostDto,
} from './community.dto';

@ApiTags('Community')
@ApiBearerAuth()
@Controller('/community')
export class CommunityController {
  constructor(
    @Inject(CommunityServiceToken)
    private readonly communityService: CommunityService,
    @Inject(CommunityMessagesServiceToken)
    private readonly messagesService: CommunityMessagesService,
  ) {}

  // ---- Bài đăng -----------------------------------------------------------

  @Public()
  @Get('/posts')
  getPosts(
    @Query() query: GetCommunityPostsQueryDto,
    @CurrentUser() user?: AuthUser,
  ) {
    return this.communityService.getPosts(query, user);
  }

  @Public()
  @Get('/trending-symbols')
  trendingSymbols() {
    return this.communityService.trendingSymbols();
  }

  @Public()
  @Get('/posts/:id')
  getPost(
    @Param('id', ParseIntPipe) postId: number,
    @CurrentUser() user?: AuthUser,
  ) {
    return this.communityService.getPost(postId, user);
  }

  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('/posts')
  createPost(
    @Body() dto: CreateCommunityPostDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.communityService.createPost(dto, user);
  }

  @Put('/posts/:id')
  updatePost(
    @Param('id', ParseIntPipe) postId: number,
    @Body() dto: UpdateCommunityPostDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.communityService.updatePost(postId, dto, user);
  }

  @Delete('/posts/:id')
  deletePost(
    @Param('id', ParseIntPipe) postId: number,
    @CurrentUser() user: AuthUser,
  ) {
    return this.communityService.deletePost(postId, user);
  }

  @Post('/posts/:id/like')
  toggleLike(
    @Param('id', ParseIntPipe) postId: number,
    @CurrentUser() user: AuthUser,
  ) {
    return this.communityService.toggleLike(postId, user);
  }

  @Post('/posts/:id/save')
  toggleSave(
    @Param('id', ParseIntPipe) postId: number,
    @CurrentUser() user: AuthUser,
  ) {
    return this.communityService.toggleSave(postId, user);
  }

  // ---- Bình luận ----------------------------------------------------------

  @Public()
  @Get('/posts/:id/comments')
  getComments(
    @Param('id', ParseIntPipe) postId: number,
    @CurrentUser() user?: AuthUser,
  ) {
    return this.communityService.getComments(postId, user);
  }

  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post('/posts/:id/comments')
  addComment(
    @Param('id', ParseIntPipe) postId: number,
    @Body() dto: CreateCommunityCommentDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.communityService.addComment(postId, dto, user);
  }

  @Post('/comments/:id/like')
  toggleCommentLike(
    @Param('id', ParseIntPipe) commentId: number,
    @CurrentUser() user: AuthUser,
  ) {
    return this.communityService.toggleCommentLike(commentId, user);
  }

  @Delete('/comments/:id')
  deleteComment(
    @Param('id', ParseIntPipe) commentId: number,
    @CurrentUser() user: AuthUser,
  ) {
    return this.communityService.deleteComment(commentId, user);
  }

  // ---- Members ----------------------------------------------------------

  @Get('/members')
  searchMembers(
    @Query() query: SearchMembersQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.messagesService.searchMembers(user.id, query.keyword);
  }

  // ---- Direct messages --------------------------------------------------

  @Get('/conversations')
  listConversations(@CurrentUser() user: AuthUser) {
    return this.messagesService.listConversations(user.id);
  }

  @Post('/conversations')
  startConversation(
    @Body() dto: StartConversationDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.messagesService.startConversation(user.id, dto.recipientId);
  }

  @Get('/conversations/:id/messages')
  getMessages(
    @Param('id', ParseIntPipe) conversationId: number,
    @Query() query: GetMessagesQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.messagesService.getMessages(user.id, conversationId, query);
  }

  @UseGuards(ThrottlerGuard)
  @Post('/conversations/:id/messages')
  sendMessage(
    @Param('id', ParseIntPipe) conversationId: number,
    @Body() dto: SendMessageDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.messagesService.sendMessage(
      user.id,
      conversationId,
      dto.content,
    );
  }

  @Post('/conversations/:id/read')
  markRead(
    @Param('id', ParseIntPipe) conversationId: number,
    @CurrentUser() user: AuthUser,
  ) {
    return this.messagesService.markRead(user.id, conversationId);
  }
}
