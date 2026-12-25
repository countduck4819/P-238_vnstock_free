import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsArray,
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { AccountType, Gender, UserReqI, UserRole } from 'src/shared';

/** Form quản trị gửi "" cho ô để trống; coi như không gửi. */
const emptyToUndefined = ({ value }: { value: unknown }) =>
  value === '' || value === null ? undefined : value;

/** Chỉ dành cho quản trị viên; đăng ký công khai dùng RegisterDTO. */
export class UserDTO implements UserReqI {
  @ApiProperty({ example: 'user1', type: String })
  @IsString()
  @IsNotEmpty({ message: 'Username không được để trống' })
  @MaxLength(50, { message: 'Username tối đa 50 ký tự' })
  username: string;

  @ApiProperty({ example: 'user1@gmail.com', type: String })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail({}, { message: 'Email không hợp lệ' })
  @MaxLength(100, { message: 'Email tối đa 100 ký tự' })
  email: string;

  @ApiPropertyOptional({ example: '123 Đường ABC, Hà Nội', type: String })
  @IsOptional()
  @IsString()
  address?: string;

  @ApiProperty({ type: String })
  @Transform(emptyToUndefined)
  @IsString()
  @MinLength(8, { message: 'Mật khẩu phải có ít nhất 8 ký tự' })
  @MaxLength(72, { message: 'Mật khẩu tối đa 72 ký tự' })
  @Matches(/(?=.*[0-9])/, { message: 'Mật khẩu phải chứa ít nhất một số' })
  password: string;

  @ApiPropertyOptional({ example: 'Trần Ngọc Quỳnh', type: String })
  @IsOptional()
  @IsString()
  @MaxLength(100, { message: 'Họ tên tối đa 100 ký tự' })
  fullName?: string;

  @ApiPropertyOptional({ enum: UserRole, example: UserRole.USER })
  @Transform(emptyToUndefined)
  @IsOptional()
  @IsEnum(UserRole, { message: 'Vai trò không hợp lệ' })
  role?: UserRole;

  @ApiPropertyOptional({ enum: AccountType, example: AccountType.FREE })
  @Transform(emptyToUndefined)
  @IsOptional()
  @IsEnum(AccountType, { message: 'Kiểu tài khoản không hợp lệ' })
  accountType?: AccountType;

  @ApiPropertyOptional({
    example: 'https://example.com/avatar.jpg',
    type: String,
  })
  @IsOptional()
  @IsString()
  avatar?: string;

  @ApiPropertyOptional({ enum: Gender, example: Gender.FEMALE })
  @Transform(emptyToUndefined)
  @IsOptional()
  @IsEnum(Gender, { message: 'Giới tính không hợp lệ' })
  gender?: Gender;

  @ApiPropertyOptional({ example: '012345678901', type: String })
  @Transform(emptyToUndefined)
  @IsOptional()
  @IsString()
  @MaxLength(20, { message: 'CMND/CCCD tối đa 20 ký tự' })
  citizenId?: string;

  @ApiPropertyOptional({ example: ['AAA', 'VNM', 'FPT'], type: [String] })
  @IsArray()
  @IsOptional()
  @IsString({ each: true })
  watchList: string[];
}

export class UpdateUserDTO extends PartialType(UserDTO) {}
