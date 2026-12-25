import { ApiProperty, OmitType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { CommunityPostKind, GroupRole } from 'src/shared';

export const POST_STANCES = ['BUY', 'SELL', 'HOLD', 'ANALYSIS'] as const;
const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

// Author identity is never accepted from the client: it is resolved from the
// access token on the server.
export const POST_FEEDS = [
  'latest',
  'popular',
  'following',
  'watchlist',
  'saved',
] as const;

const emptyToUndefined = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() || undefined : value;

export class CreateCommunityPostDto {
  @ApiProperty({ required: false, enum: CommunityPostKind })
  @IsOptional()
  @IsEnum(CommunityPostKind, { message: 'Loại bài không hợp lệ' })
  kind?: CommunityPostKind;

  @ApiProperty({ required: false, description: 'Bắt buộc với Bài viết' })
  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(255, { message: 'Tiêu đề tối đa 255 ký tự' })
  title?: string;

  @ApiProperty({
    required: true,
    description: 'Gõ $MÃ hoặc @MÃ để gắn cổ phiếu',
  })
  @Transform(trim)
  @IsNotEmpty({ message: 'Nội dung không được để trống' })
  @IsString()
  @MaxLength(20000, { message: 'Nội dung tối đa 20.000 ký tự' })
  content: string;

  @ApiProperty({ required: false, description: 'Mã gắn thêm ngoài nội dung' })
  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(20)
  symbol?: string;

  @ApiProperty({ required: false, enum: POST_STANCES })
  @IsOptional()
  @IsIn(POST_STANCES)
  stance?: (typeof POST_STANCES)[number];

  @ApiProperty({ required: false })
  @IsOptional()
  @IsNumber()
  @Min(0)
  targetPrice?: number;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsNumber()
  @Min(0)
  stopLossPrice?: number;

  @ApiProperty({ required: false })
  @IsOptional()
  @Transform(emptyToUndefined)
  @IsUrl(
    { protocols: ['https'], require_protocol: true },
    { message: 'Địa chỉ ảnh không hợp lệ' },
  )
  @MaxLength(2000)
  imageUrl?: string;

  @ApiProperty({ required: false, description: 'Đăng trong hội nhóm' })
  @IsOptional()
  @IsInt()
  @Min(1)
  groupId?: number;
}

/** Sửa bài: không đổi được loại bài và hội nhóm. */
export class UpdateCommunityPostDto extends OmitType(CreateCommunityPostDto, [
  'kind',
  'groupId',
] as const) {}

export class CreateCommunityCommentDto {
  @ApiProperty({ required: true })
  @Transform(trim)
  @IsNotEmpty({ message: 'Bình luận không được để trống' })
  @IsString()
  @MaxLength(2000, { message: 'Bình luận tối đa 2.000 ký tự' })
  content: string;

  @ApiProperty({ required: false, description: 'Bình luận được trả lời' })
  @IsOptional()
  @IsInt()
  @Min(1)
  parentId?: number;
}

export class PageQueryDto {
  @ApiProperty({ required: false, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  page?: number;

  @ApiProperty({ required: false, default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;
}

export class GetCommunityPostsQueryDto extends PageQueryDto {
  @ApiProperty({ required: false, enum: POST_FEEDS, default: 'latest' })
  @IsOptional()
  @IsIn(POST_FEEDS)
  feed?: (typeof POST_FEEDS)[number];

  @ApiProperty({ required: false, enum: CommunityPostKind })
  @IsOptional()
  @IsEnum(CommunityPostKind)
  kind?: CommunityPostKind;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  symbol?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  keyword?: string;

  @ApiProperty({ required: false, description: 'Bài của thành viên này' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  authorId?: number;

  @ApiProperty({
    required: false,
    description:
      'Lấy bài cũ hơn bài có id này. Riêng feed popular phân trang bằng page',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  beforeId?: number;

  @ApiProperty({ required: false, description: 'Bài trong hội nhóm này' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  groupId?: number;
}

export class SaveGroupDto {
  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MinLength(3, { message: 'Tên nhóm tối thiểu 3 ký tự' })
  @MaxLength(100, { message: 'Tên nhóm tối đa 100 ký tự' })
  name: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(1000, { message: 'Mô tả tối đa 1.000 ký tự' })
  description?: string;

  @ApiProperty({ required: false, default: false })
  @IsOptional()
  @IsBoolean()
  isPrivate?: boolean;

  @ApiProperty({
    required: false,
    default: false,
    description: 'Chỉ chủ nhóm và quản trị nhóm được nhắn trong phòng chat',
  })
  @IsOptional()
  @IsBoolean()
  onlyManagersChat?: boolean;
}

export class UpdateGroupMemberDto {
  @ApiProperty({ required: false, enum: GroupRole })
  @IsOptional()
  @IsEnum(GroupRole)
  role?: GroupRole;

  @ApiProperty({
    required: false,
    description: 'Số phút cấm nhắn tin và đăng bài; 0 = bỏ cấm',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(30 * 24 * 60, { message: 'Cấm nhắn tối đa 30 ngày' })
  muteMinutes?: number;
}

export class TransferGroupDto {
  @ApiProperty({ description: 'Thành viên trở thành chủ nhóm mới' })
  @IsInt()
  @Min(1)
  userId: number;
}

export class ChatMuteDto {
  @ApiProperty()
  @IsBoolean()
  muted: boolean;
}

export class ReadGroupChatDto {
  @ApiProperty({ description: 'Tin nhắn mới nhất đã xem' })
  @IsInt()
  @Min(1)
  messageId: number;
}

export class ListGroupsQueryDto extends PageQueryDto {
  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  keyword?: string;

  @ApiProperty({ required: false, description: 'Nhóm của thành viên này' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  memberId?: number;
}

export class CreatePollDto {
  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MinLength(5, { message: 'Câu hỏi tối thiểu 5 ký tự' })
  @MaxLength(300, { message: 'Câu hỏi tối đa 300 ký tự' })
  question: string;

  @ApiProperty({ type: [String] })
  @Transform(({ value }: { value: unknown }) =>
    Array.isArray(value)
      ? value.map((item) => (typeof item === 'string' ? item.trim() : item))
      : value,
  )
  @IsArray()
  @ArrayMinSize(2, { message: 'Cần ít nhất 2 lựa chọn' })
  @ArrayMaxSize(6, { message: 'Tối đa 6 lựa chọn' })
  @ArrayUnique({ message: 'Các lựa chọn không được trùng nhau' })
  @IsString({ each: true })
  @IsNotEmpty({ each: true, message: 'Lựa chọn không được để trống' })
  @MaxLength(100, { each: true, message: 'Lựa chọn tối đa 100 ký tự' })
  options: string[];

  @ApiProperty({ description: 'Số ngày mở bình chọn', default: 7 })
  @IsInt()
  @Min(1)
  @Max(30, { message: 'Khảo sát mở tối đa 30 ngày' })
  days: number;
}

export class VotePollDto {
  @ApiProperty({ description: 'Vị trí lựa chọn, bắt đầu từ 0' })
  @IsInt()
  @Min(0)
  option: number;
}

export class CreateReportDto {
  @ApiProperty()
  @IsInt()
  @Min(1)
  postId: number;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsInt()
  @Min(1)
  commentId?: number;

  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MinLength(3, { message: 'Vui lòng nêu lý do' })
  @MaxLength(500, { message: 'Lý do tối đa 500 ký tự' })
  reason: string;
}

export class ResolveReportDto {
  @ApiProperty({ description: 'true = gỡ nội dung, false = giữ lại' })
  @IsBoolean()
  remove: boolean;
}

export class StartConversationDto {
  @ApiProperty({ required: true })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  recipientId: number;
}

export class SendMessageDto {
  @ApiProperty({ required: true })
  @Transform(trim)
  @IsNotEmpty()
  @IsString()
  @MaxLength(2000)
  content: string;
}

export class GetMessagesQueryDto {
  @ApiProperty({
    required: false,
    description: 'Lấy các tin nhắn cũ hơn tin nhắn có id này',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  beforeId?: number;

  @ApiProperty({ required: false, default: 30 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

export class SearchMembersQueryDto {
  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  keyword?: string;
}
