import { BadRequestException } from '@nestjs/common';
import { jwtSecret } from './jwt-secret';
import { parsePaging } from './pagination';
import { normalizeSymbol } from './symbol';

describe('normalizeSymbol', () => {
  it('uppercases valid symbols', () => {
    expect(normalizeSymbol(' fpt ')).toBe('FPT');
    expect(normalizeSymbol('VNINDEX')).toBe('VNINDEX');
  });

  it.each(['../etc/passwd', 'FPT/..', 'A', '', undefined, 'FPT?x=1'])(
    'rejects %p',
    (value) => {
      expect(() => normalizeSymbol(value)).toThrow(BadRequestException);
    },
  );
});

describe('parsePaging', () => {
  it('falls back on garbage and caps the page size', () => {
    expect(parsePaging('abc', '-5')).toEqual({ page: 1, limit: 10 });
    expect(parsePaging('3', '999999')).toEqual({ page: 3, limit: 200 });
  });
});

describe('jwtSecret', () => {
  const original = process.env.JWT_SECRET;
  afterEach(() => {
    if (original === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = original;
  });

  it.each(['', 'countduck4819', '123456789'])('refuses %p', (value) => {
    process.env.JWT_SECRET = value;
    expect(() => jwtSecret()).toThrow();
  });
});
