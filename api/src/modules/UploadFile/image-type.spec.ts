import { detectImageType } from './image-type';

describe('detectImageType', () => {
  it('recognizes images by magic bytes', () => {
    expect(detectImageType(Buffer.from('ffd8ffe0', 'hex'))).toBe('jpeg');
    expect(detectImageType(Buffer.from('89504e470d0a1a0a', 'hex'))).toBe('png');
    expect(detectImageType(Buffer.from('GIF89a'))).toBe('gif');
    expect(detectImageType(Buffer.from('RIFF0000WEBPVP8 '))).toBe('webp');
  });

  it('rejects SVG, HTML and empty files', () => {
    expect(detectImageType(Buffer.from('<svg onload=alert(1)>'))).toBeNull();
    expect(detectImageType(Buffer.from('<html>'))).toBeNull();
    expect(detectImageType(Buffer.alloc(0))).toBeNull();
  });
});
