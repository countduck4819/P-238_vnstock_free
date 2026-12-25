import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export const SCREENER_SORTS = [
  'symbol',
  'price',
  'change',
  'change1m',
  'volume',
  'value',
  'rsi14',
] as const;

/** Trường số tùy chọn trong query string. */
function OptionalNumber(): PropertyDecorator {
  return (target, key) => {
    ApiPropertyOptional({ type: Number })(target, key);
    IsOptional()(target, key);
    Type(() => Number)(target, key);
    IsNumber()(target, key);
  };
}

function OptionalFlag(): PropertyDecorator {
  return (target, key) => {
    ApiPropertyOptional({ type: Boolean })(target, key);
    IsOptional()(target, key);
    Transform(({ value }: { value: unknown }) =>
      value === 'true' ? true : value === 'false' ? false : value,
    )(target, key);
    IsBoolean()(target, key);
  };
}

export class ScreenerQueryDto {
  @ApiPropertyOptional({ description: 'Mã hoặc tên doanh nghiệp' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  keyword?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  industry?: string;

  @OptionalNumber() minPrice?: number;
  @OptionalNumber() maxPrice?: number;
  @OptionalNumber() minChange?: number;
  @OptionalNumber() maxChange?: number;
  @OptionalNumber() minVolume?: number;
  @OptionalNumber() minRsi?: number;
  @OptionalNumber() maxRsi?: number;

  /** Giá đóng cửa nằm trên MA20 / MA50. */
  @OptionalFlag() aboveMa20?: boolean;
  @OptionalFlag() aboveMa50?: boolean;
  /** Cách đỉnh 52 tuần không quá 5%. */
  @OptionalFlag() nearHigh52w?: boolean;

  @ApiPropertyOptional({ enum: SCREENER_SORTS, default: 'value' })
  @IsOptional()
  @IsIn(SCREENER_SORTS)
  sort?: (typeof SCREENER_SORTS)[number];

  @ApiPropertyOptional({ enum: ['asc', 'desc'], default: 'desc' })
  @IsOptional()
  @IsIn(['asc', 'desc'])
  order?: 'asc' | 'desc';

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}
