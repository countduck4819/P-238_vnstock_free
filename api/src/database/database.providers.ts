import { AiStockHistoryEntity } from 'src/modules/AiStock/entities/ai-stock-history.entity';
import { IndustryEntity } from 'src/modules/Industries/industries.entities';
import { NewsEntity } from 'src/modules/News/news.entities';
import { PremiumOrderEntity } from 'src/modules/PremiumOrders/premium-orders.entities';
import { StockPredictionEntity } from 'src/modules/StockPrediction/stock-prediction.entities';
import { StockRecommendationEntity } from 'src/modules/StockRecommendation/stock-recommendations.entities';
import { StockEntity } from 'src/modules/Stocks/stocks.entities';
import { UsersEntities } from 'src/modules/Users/users.entities';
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
} from 'src/modules/Community/community.entities';
import { UserSessionEntity } from 'src/modules/Users/user-session.entities';
import { PasswordResetEntity } from 'src/modules/Users/password-reset.entities';
import { PriceAlertEntity } from 'src/modules/PriceAlerts/price-alerts.entities';
import { NotificationEntity } from 'src/modules/Notifications/notifications.entities';
import { PortfolioTransactionEntity } from 'src/modules/Portfolio/portfolio.entities';
import { DATA_SOURCE } from 'src/shared/const';
import { DataSource } from 'typeorm';

export const databaseProviders = [
  {
    provide: DATA_SOURCE,
    useFactory: async () => {
      const dataSource = new DataSource({
        type: 'postgres',
        host: process.env.PGHOST,
        port: Number(process.env.PGPORT),
        username: process.env.POSTGRES_USER,
        password: process.env.POSTGRES_PASSWORD,
        database: process.env.POSTGRES_DB,
        entities: [
          UsersEntities,
          IndustryEntity,
          StockEntity,
          NewsEntity,
          StockRecommendationEntity,
          AiStockHistoryEntity,
          StockPredictionEntity,
          PremiumOrderEntity,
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
          UserSessionEntity,
          PasswordResetEntity,
          PriceAlertEntity,
          NotificationEntity,
          PortfolioTransactionEntity,
        ],
        extra: {
          max: Number(process.env.PG_POOL_MAX ?? 20),
          // Quá tải thì báo lỗi sớm thay vì để request xếp hàng vô hạn.
          connectionTimeoutMillis: 10_000,
        },
        synchronize: process.env.DB_SYNCHRONIZE !== 'false',
        // Log đầy đủ sẽ ghi cả tham số (hash mật khẩu, token, tin nhắn).
        logging: process.env.DB_LOGGING === 'true' ? true : ['error', 'warn'],
      });

      return dataSource.initialize();
    },
  },
];
