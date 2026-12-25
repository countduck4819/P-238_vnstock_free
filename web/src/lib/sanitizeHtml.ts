import DOMPurify from "dompurify";

/**
 * Lọc HTML không do ta viết (bài báo từ nguồn ngoài, câu trả lời AI) trước khi
 * đưa vào dangerouslySetInnerHTML. Chỉ chạy ở trình duyệt vì cần DOM; khi render
 * phía máy chủ trả chuỗi rỗng, nội dung này luôn được tải sau ở client.
 */
export function sanitizeHtml(html: string): string {
    if (typeof window === "undefined" || !html) return "";
    return DOMPurify.sanitize(html, {
        USE_PROFILES: { html: true },
        FORBID_TAGS: ["style", "form", "input", "button", "textarea", "select"],
        FORBID_ATTR: ["style"],
    });
}
