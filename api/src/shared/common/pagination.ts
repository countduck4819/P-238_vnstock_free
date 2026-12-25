const MAX_PAGE_SIZE = 200;

const toPositiveInt = (value: unknown, fallback: number): number => {
  const parsed = Math.floor(Number(value));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

/** Chuẩn hóa page/limit từ query string và chặn limit quá lớn. */
export const parsePaging = (
  page: unknown,
  limit: unknown,
  defaultLimit = 10,
): { page: number; limit: number } => ({
  page: toPositiveInt(page, 1),
  limit: Math.min(toPositiveInt(limit, defaultLimit), MAX_PAGE_SIZE),
});
