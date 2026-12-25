import { BadRequestException } from '@nestjs/common';

const SYMBOL_PATTERN = /^[A-Z0-9]{2,12}$/;

/** Mã chứng khoán viết hoa; chặn ký tự lạ trước khi ghép vào URL/đường dẫn file. */
export const normalizeSymbol = (value: unknown): string => {
  const symbol = (typeof value === 'string' ? value : '').trim().toUpperCase();
  if (!SYMBOL_PATTERN.test(symbol)) {
    throw new BadRequestException('Mã chứng khoán không hợp lệ');
  }
  return symbol;
};
