import { Module } from '@nestjs/common';
import { DatabaseModule } from 'src/database/database.module';
import { DataSource, EntityTarget, ObjectLiteral } from 'typeorm';
import {
  CommunityPostEntity,
  CommunityCommentEntity,
  CommunityLikeEntity,
  CommunitySaveEntity,
  CommunityConversationEntity,
  CommunityMessageEntity,
  CommunityCommentLikeEntity,
  CommunityFollowEntity,
  CommunityBlockEntity,
  CommunityGroupEntity,
  CommunityGroupMemberEntity,
  CommunityGroupMessageEntity,
  CommunityPollEntity,
  CommunityPollVoteEntity,
  CommunityReportEntity,
} from './community.entities';
import { CommunityController } from './community.controller';
import { CommunityService } from './community.service';
import { CommunityMessagesService } from './community-messages.service';
import { RealtimeModule } from '../Realtime/realtime.module';
import { CommunityGroupChatService } from './community-group-chat.service';
import { CommunityGateway } from './community.gateway';
import { CommunityAccessService } from './community-access.service';
import { CommunityGroupsService } from './community-groups.service';
import { CommunityMembersService } from './community-members.service';
import { CommunityPollsService } from './community-polls.service';
import { CommunityReportsService } from './community-reports.service';
import { CommunitySocialController } from './community-social.controller';
import { MarketModule } from '../Market/market.module';
import { StocksModule } from '../Stocks/stocks.module';
import { AuthModule } from '../Auth/auth.module';
import { NotificationsModule } from '../Notifications/notifications.module';
import { UserModule } from '../Users/users.module';
import {
  DATA_SOURCE,
  CommunityPostRepository,
  CommunityCommentRepository,
  CommunityLikeRepository,
  CommunitySaveRepository,
  CommunityConversationRepository,
  CommunityMessageRepository,
  CommunityCommentLikeRepository,
  CommunityFollowRepository,
  CommunityBlockRepository,
  CommunityGroupRepository,
  CommunityGroupMemberRepository,
  CommunityGroupMessageRepository,
  CommunityPollRepository,
  CommunityPollVoteRepository,
  CommunityReportRepository,
  CommunityServiceToken,
  CommunityMessagesServiceToken,
} from 'src/shared';

const repository = (token: symbol, entity: EntityTarget<ObjectLiteral>) => ({
  provide: token,
  useFactory: (dataSource: DataSource) => dataSource.getRepository(entity),
  inject: [DATA_SOURCE],
});

@Module({
  imports: [
    DatabaseModule,
    AuthModule,
    UserModule,
    NotificationsModule,
    MarketModule,
    StocksModule,
    RealtimeModule,
  ],
  controllers: [CommunityController, CommunitySocialController],
  providers: [
    repository(CommunityPostRepository, CommunityPostEntity),
    repository(CommunityCommentRepository, CommunityCommentEntity),
    repository(CommunityLikeRepository, CommunityLikeEntity),
    repository(CommunitySaveRepository, CommunitySaveEntity),
    repository(CommunityConversationRepository, CommunityConversationEntity),
    repository(CommunityMessageRepository, CommunityMessageEntity),
    repository(CommunityCommentLikeRepository, CommunityCommentLikeEntity),
    repository(CommunityFollowRepository, CommunityFollowEntity),
    repository(CommunityBlockRepository, CommunityBlockEntity),
    repository(CommunityGroupRepository, CommunityGroupEntity),
    repository(CommunityGroupMemberRepository, CommunityGroupMemberEntity),
    repository(CommunityGroupMessageRepository, CommunityGroupMessageEntity),
    repository(CommunityPollRepository, CommunityPollEntity),
    repository(CommunityPollVoteRepository, CommunityPollVoteEntity),
    repository(CommunityReportRepository, CommunityReportEntity),
    CommunityGroupChatService,
    CommunityGateway,
    CommunityAccessService,
    CommunityMembersService,
    CommunityGroupsService,
    CommunityPollsService,
    CommunityReportsService,
    { provide: CommunityServiceToken, useClass: CommunityService },
    {
      provide: CommunityMessagesServiceToken,
      useClass: CommunityMessagesService,
    },
  ],
  exports: [CommunityServiceToken, CommunityMessagesServiceToken],
})
export class CommunityModule {}
