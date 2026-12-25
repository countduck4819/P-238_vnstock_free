const MAX_SYMBOLS = 10;
/** $FPT hoặc @FPT đứng đầu từ, để không nhầm với địa chỉ email. */
const SYMBOL_TOKEN = /(?<![\w$@])[$@]([A-Za-z0-9]{3,10})\b/g;

/** Các mã được nhắc, viết hoa, không trùng, theo thứ tự xuất hiện. */
export function extractSymbols(...texts: (string | undefined)[]): string[] {
  const found = texts.flatMap((text) =>
    [...(text ?? '').matchAll(SYMBOL_TOKEN)].map((match) =>
      match[1].toUpperCase(),
    ),
  );
  return [...new Set(found)].slice(0, MAX_SYMBOLS);
}
