import { extractSymbols } from './post-tokens';

describe('extractSymbols', () => {
  it('collects $ and @ symbols once, in order', () => {
    expect(extractSymbols('Mua @CII', 'giữ $fpt, $CII và (@VN30)')).toEqual([
      'CII',
      'FPT',
      'VN30',
    ]);
  });

  it('ignores emails, bare words and too short tokens', () => {
    expect(extractSymbols('gửi a@fpt.vn hoặc FPT, $AB, giá 5$')).toEqual([]);
  });

  it('caps the number of symbols', () => {
    const text = Array.from({ length: 30 }, (_, i) => `$S${100 + i}`).join(' ');
    expect(extractSymbols(text)).toHaveLength(10);
  });
});
