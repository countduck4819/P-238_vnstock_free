import * as z from "zod";

/** Khớp quy tắc mật khẩu mới của API (IsNewPassword). */
export const newPasswordSchema = z
    .string()
    .min(8, "Mật khẩu tối thiểu 8 ký tự")
    .max(72, "Mật khẩu tối đa 72 ký tự")
    .regex(/^(?=.*\p{L})(?=.*\d)/u, "Mật khẩu phải có cả chữ và số");
