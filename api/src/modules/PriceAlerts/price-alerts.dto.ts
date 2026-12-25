import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsNumber, IsString, Max, Min } from 'class-validator';
import { PriceAlertDirection } from 'src/shared';

export class CreatePriceAlertDto {
  @ApiProperty({ example: 'FPT' })
  @IsString()
  symbol: string;

  @ApiProperty({ enum: PriceAlertDirection })
  @IsEnum(PriceAlertDirection, { message: 'Điều kiện cảnh báo không hợp lệ' })
  direction: PriceAlertDirection;

  @ApiProperty({ example: 135.5, description: 'Nghìn đồng' })
  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'Giá phải là số, tối đa 2 chữ số thập phân' },
  )
  @Min(0.01, { message: 'Giá phải lớn hơn 0' })
  @Max(100_000, { message: 'Giá quá lớn (đơn vị là nghìn đồng)' })
  targetPrice: number;
}
