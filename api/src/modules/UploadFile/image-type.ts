export type ImageType = 'jpeg' | 'png' | 'gif' | 'webp';

/** Nhận diện ảnh theo byte đầu file; tên file và mimetype do client tự khai. */
export function detectImageType(buffer: Buffer): ImageType | null {
  const ascii = (start: number, end: number) =>
    buffer.toString('latin1', start, end);
  if (buffer.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) {
    return 'jpeg';
  }
  if (ascii(0, 8) === '\x89PNG\r\n\x1a\n') return 'png';
  if (['GIF87a', 'GIF89a'].includes(ascii(0, 6))) return 'gif';
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'webp';
  return null;
}
