import { ApiProperty } from '@nestjs/swagger';
import {
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { AiStockHistoryReqI } from 'src/shared';

// DTO cho CRUD lịch sử (create/update)
export class AiStockHistoryDto implements AiStockHistoryReqI {
  @ApiProperty({ example: 1 })
  @IsNumber()
  userId: number;

  @ApiProperty({
    example: 'Hôm nay VCB giá bao nhiêu?',
  })
  @IsString()
  @IsNotEmpty()
  question: string;

  @ApiProperty({
    example: '<p>VCB hiện đang giao dịch quanh vùng...</p>',
    required: false,
  })
  @IsString()
  @IsOptional()
  answer: string | null;

  @ApiProperty({
    example: 'VCB',
    required: false,
  })
  @IsString()
  @IsOptional()
  symbol?: string;
}

// DTO cho endpoint /ask
export class AiStockAskDto {
  @ApiProperty({
    example: 'Đánh giá nhanh cổ phiếu VCB giúp tôi?',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000, { message: 'Câu hỏi tối đa 1000 ký tự' })
  question: string;
}
