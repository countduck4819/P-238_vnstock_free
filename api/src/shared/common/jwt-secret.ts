// Các giá trị mặc định từng nằm trong mã nguồn công khai: ai cũng ký được token
// admin bằng chúng nên không bao giờ được chấp nhận.
const LEAKED_SECRETS = new Set(['countduck4819', '123456789']);

/** Khóa ký JWT; dừng ngay khi khởi động nếu chưa cấu hình an toàn. */
export const jwtSecret = (): string => {
  const secret = process.env.JWT_SECRET?.trim();
  if (!secret || LEAKED_SECRETS.has(secret)) {
    throw new Error(
      'JWT_SECRET chưa được cấu hình hoặc đang dùng giá trị mặc định đã lộ. ' +
        'Tạo khóa mới (ví dụ: openssl rand -hex 32) và đặt cùng giá trị cho api và web.',
    );
  }
  return secret;
};
