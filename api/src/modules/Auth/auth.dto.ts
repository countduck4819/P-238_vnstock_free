import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { Gender } from 'src/shared';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
const lowerTrim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;
/** Chuỗi rỗng nghĩa là xóa giá trị (cột citizenId là unique nên không lưu ""). */
const emptyToNull = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() || null : value;

/** Bỏ qua khi không gửi, nhưng vẫn từ chối null (cột NOT NULL). */
const isSent = (_: unknown, value: unknown) => value !== undefined;

/** Mật khẩu mới: 8-72 ký tự (bcrypt bỏ qua phần sau byte 72), có chữ và số. */
export function IsNewPassword(): PropertyDecorator {
  return (target, key) => {
    IsString()(target, key);
    MinLength(8, { message: 'Mật khẩu phải có ít nhất 8 ký tự' })(target, key);
    MaxLength(72, { message: 'Mật khẩu tối đa 72 ký tự' })(target, key);
    Matches(/^(?=.*\p{L})(?=.*\d)/u, {
      message: 'Mật khẩu phải có cả chữ và số',
    })(target, key);
  };
}

export class LoginDTO {
  @ApiProperty({ example: 'user1@gmail.com', type: String })
  @Transform(lowerTrim)
  @IsEmail({}, { message: 'Email không hợp lệ' })
  email: string;

  @ApiProperty({ type: String })
  @IsString()
  @IsNotEmpty({ message: 'Mật khẩu không được để trống' })
  password: string;
}

/** Đăng ký công khai: cố ý không có role/accountType để không ai tự cấp quyền. */
export class RegisterDTO {
  @ApiProperty({ example: 'user1', type: String })
  @Transform(trim)
  @IsString()
  @MinLength(3, { message: 'Tên đăng nhập tối thiểu 3 ký tự' })
  @MaxLength(50, { message: 'Tên đăng nhập tối đa 50 ký tự' })
  username: string;

  @ApiProperty({ example: 'user1@gmail.com', type: String })
  @Transform(lowerTrim)
  @IsEmail({}, { message: 'Email không hợp lệ' })
  @MaxLength(100, { message: 'Email tối đa 100 ký tự' })
  email: string;

  @ApiProperty({ type: String })
  @IsNewPassword()
  password: string;

  @ApiPropertyOptional({ example: 'Trần Ngọc Quỳnh', type: String })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100, { message: 'Họ tên tối đa 100 ký tự' })
  fullName?: string;

  @ApiPropertyOptional({ enum: Gender })
  @IsOptional()
  @IsEnum(Gender, { message: 'Giới tính không hợp lệ' })
  gender?: Gender;
}

/** Trường người dùng được tự sửa trong hồ sơ của mình. */
export class UpdateProfileDTO {
  @ApiPropertyOptional({ type: String })
  @ValidateIf(isSent)
  @Transform(trim)
  @IsString()
  @MinLength(3, { message: 'Tên đăng nhập tối thiểu 3 ký tự' })
  @MaxLength(50, { message: 'Tên đăng nhập tối đa 50 ký tự' })
  username?: string;

  @ApiPropertyOptional({ type: String })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100, { message: 'Họ tên tối đa 100 ký tự' })
  fullName?: string;

  @ApiPropertyOptional({ type: String })
  @ValidateIf(isSent)
  @Transform(trim)
  @IsString()
  @MaxLength(500, { message: 'Địa chỉ tối đa 500 ký tự' })
  address?: string;

  @ApiPropertyOptional({ type: String })
  @ValidateIf(isSent)
  @Transform(trim)
  @IsString()
  @MaxLength(300, { message: 'Giới thiệu tối đa 300 ký tự' })
  bio?: string;

  @ApiPropertyOptional({ enum: Gender })
  @IsOptional()
  @IsEnum(Gender, { message: 'Giới tính không hợp lệ' })
  gender?: Gender;

  @ApiPropertyOptional({ type: String })
  @IsOptional()
  @Transform(emptyToNull)
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(2000)
  avatar?: string | null;
}

export class ChangePasswordDTO {
  @ApiPropertyOptional({
    description: 'Bỏ trống nếu tài khoản tạo bằng Google và chưa có mật khẩu',
  })
  @IsOptional()
  @IsString()
  currentPassword?: string;

  @ApiProperty({ type: String })
  @IsNewPassword()
  newPassword: string;
}

export class ForgotPasswordDTO {
  @ApiProperty({ example: 'user1@gmail.com', type: String })
  @Transform(lowerTrim)
  @IsEmail({}, { message: 'Email không hợp lệ' })
  email: string;
}

export class ResetPasswordDTO {
  @ApiProperty({ type: String })
  @IsString()
  @Matches(/^[\w-]{43}$/, { message: 'Liên kết đặt lại mật khẩu không hợp lệ' })
  token: string;

  @ApiProperty({ type: String })
  @IsNewPassword()
  newPassword: string;
}
