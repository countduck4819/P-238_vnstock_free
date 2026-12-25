import { API_BASE } from "@/utils/axiosInstance";

/** Gọi API đăng nhập; lỗi được ném ra để form tự hiện thay vì bật toast. */
export async function postAuth<T = unknown>(path: string, body: unknown): Promise<T> {
    const res = await fetch(`${API_BASE}/auth/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.code) {
        const message = Array.isArray(json?.message) ? json.message[0] : json?.message;
        throw new Error(message || "Không kết nối được máy chủ, vui lòng thử lại");
    }
    return json;
}
