import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { TradeSide } from 'src/shared';

export class CreateTransactionDto {
  @ApiProperty({ example: 'FPT' })
  @IsString()
  symbol: string;

  @ApiProperty({ enum: TradeSide })
  @IsEnum(TradeSide, { message: 'Loại giao dịch không hợp lệ' })
  side: TradeSide;

  @ApiProperty({ example: 100 })
  @IsInt({ message: 'Khối lượng phải là số nguyên' })
  @Min(1, { message: 'Khối lượng phải lớn hơn 0' })
  @Max(1_000_000_000, { message: 'Khối lượng quá lớn' })
  quantity: number;

  @ApiProperty({ example: 135500, description: 'Đồng/cổ phiếu' })
  @IsInt({ message: 'Giá phải là số nguyên (đồng/cổ phiếu)' })
  @Min(1, { message: 'Giá phải lớn hơn 0' })
  @Max(100_000_000, { message: 'Giá quá lớn' })
  priceVnd: number;

  @ApiPropertyOptional({ example: 20000, description: 'Phí + thuế (đồng)' })
  @IsOptional()
  @IsInt({ message: 'Phí phải là số nguyên (đồng)' })
  @Min(0, { message: 'Phí không được âm' })
  @Max(2_000_000_000, { message: 'Phí quá lớn' })
  feeVnd?: number;

  @ApiProperty({ example: '2026-12-25' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Ngày giao dịch không hợp lệ' })
  @IsISO8601({ strict: true }, { message: 'Ngày giao dịch không hợp lệ' })
  tradedOn: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255, { message: 'Ghi chú tối đa 255 ký tự' })
  note?: string;
}
