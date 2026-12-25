import { HttpStatusCode, ResponseCode } from '../enum/TypeEnum.enum';

/** Phong bì trả về thành công dùng chung của API. */
export const ok = <T>(message: string, data: T) => ({
  status: HttpStatusCode.OK,
  code: ResponseCode.SUCCESS,
  message,
  data,
});
