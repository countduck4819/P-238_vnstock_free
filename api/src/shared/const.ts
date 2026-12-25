export const DATA_SOURCE = Symbol('DATA_SOURCE');

export const JwtStrategyToken = Symbol('JwtStrategy');
export const JwtAuthGuardToken = Symbol('JwtAuthGuard');

// Users
export const UsersServiceToken = Symbol('UserService');
export const UsersRepository = Symbol('UsersRepository');
export const UserSessionsRepository = Symbol('UserSessionsRepository');
export const PasswordResetsRepository = Symbol('PasswordResetsRepository');

// Auth
export const AuthServiceToken = Symbol('AuthService');

// Roles guard
export const RolesGuardToken = Symbol('RolesGuard');

// Upload file
export const UploadToken = Symbol('Upload file');

// Industry
export const IndustryServiceToken = Symbol('IndustryService');
export const IndustryRepository = Symbol('IndustryRepository');

// Stocks
export const StocksServiceToken = Symbol('StocksService');
export const StocksRepository = Symbol('StocksRepository');

// News
export const NewsRepository = Symbol('NewsRepository');
export const NewsServiceToken = Symbol('NewsServiceToken');

// Stock Recommendations
export const StockRecommendationServiceToken = Symbol(
  'StockRecommendationService',
);
export const StockRecommendationRepository = Symbol(
  'StockRecommendationRepository',
);

export const AiStockServiceToken = Symbol('AiStockServiceToken');
export const AiStockRepository = Symbol('AiStockRepository');

export const StockPredictionRepository = Symbol('STOCK_PREDICTION_REPO');
export const StockPredictionServiceToken = Symbol(
  'STOCK_PREDICTION_SERVICE_TOKEN',
);

export const PremiumOrdersRepository = Symbol('PremiumOrdersRepository');
export const PremiumOrdersServiceToken = Symbol('PremiumOrdersService');

// Community Module
export const CommunityPostRepository = Symbol('CommunityPostRepository');
export const CommunityCommentRepository = Symbol('CommunityCommentRepository');
export const CommunityLikeRepository = Symbol('CommunityLikeRepository');
export const CommunitySaveRepository = Symbol('CommunitySaveRepository');
export const CommunityCommentLikeRepository = Symbol(
  'CommunityCommentLikeRepository',
);
export const CommunityFollowRepository = Symbol('CommunityFollowRepository');
export const CommunityBlockRepository = Symbol('CommunityBlockRepository');
export const CommunityGroupRepository = Symbol('CommunityGroupRepository');
export const CommunityGroupMessageRepository = Symbol(
  'CommunityGroupMessageRepository',
);
export const CommunityGroupMemberRepository = Symbol(
  'CommunityGroupMemberRepository',
);
export const CommunityPollRepository = Symbol('CommunityPollRepository');
export const CommunityPollVoteRepository = Symbol(
  'CommunityPollVoteRepository',
);
export const CommunityReportRepository = Symbol('CommunityReportRepository');
export const CommunityServiceToken = Symbol('CommunityServiceToken');
export const CommunityConversationRepository = Symbol(
  'CommunityConversationRepository',
);
export const CommunityMessageRepository = Symbol('CommunityMessageRepository');
export const CommunityMessagesServiceToken = Symbol(
  'CommunityMessagesServiceToken',
);

// Market, watchlist, alerts, notifications, portfolio
export const MarketServiceToken = Symbol('MarketService');
export const WatchlistServiceToken = Symbol('WatchlistService');
export const PriceAlertsRepository = Symbol('PriceAlertsRepository');
export const PriceAlertsServiceToken = Symbol('PriceAlertsService');
export const NotificationsRepository = Symbol('NotificationsRepository');
export const NotificationsServiceToken = Symbol('NotificationsService');
export const PortfolioRepository = Symbol('PortfolioRepository');
export const PortfolioServiceToken = Symbol('PortfolioService');

// Browser origins allowed to call the API and open the realtime socket.
// Extra origins can be appended with a comma-separated CORS_ORIGINS env var.
export const ALLOWED_ORIGINS: string[] = [
  'http://localhost:3000',
  'http://localhost:8000',
  'http://fireant.io.vn',
  'https://fireant.io.vn',
  'http://c4-app-238.io.vn',
  'https://c4-app-238.io.vn',
  ...(process.env.CORS_ORIGINS ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
];
