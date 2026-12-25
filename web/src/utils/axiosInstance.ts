import axios from "axios";
import { toast } from "react-toastify";

export const API_BASE = "/api";

export function getCookie(name: string): string | null {
    if (typeof document === "undefined") return null;
    const match = document.cookie
        ?.split("; ")
        ?.find((row) => row.startsWith(name + "="));
    return match ? decodeURIComponent(match.slice(name.length + 1)) : null;
}

/** Refresh token là cookie httpOnly; JS chỉ thấy cờ báo còn phiên để làm mới. */
export const hasSession = () => getCookie("hasSession") === "1";

export function clearClientSession() {
    for (const name of ["accessToken", "hasSession"]) {
        document.cookie = `${name}=; Path=/; Max-Age=0`;
    }
}

let refreshing: Promise<string | null> | null = null;

/**
 * Lấy access token mới. Nhiều request cùng nhận 401 dùng chung một lần làm mới.
 * Trả null khi phiên đã hết hạn; ném lỗi khi không kết nối được máy chủ.
 */
export function refreshAccessToken(): Promise<string | null> {
    refreshing ??= axios
        .post(`${API_BASE}/auth/refresh-token`, {}, { withCredentials: true })
        .then((res) => (res.data?.data?.tokens?.accessToken as string) ?? null)
        .finally(() => {
            refreshing = null;
        });
    return refreshing;
}

export const api = axios.create({
    baseURL: API_BASE,
    headers: { "Content-Type": "application/json" },
    withCredentials: true,
});

api.interceptors.request.use(
    (config) => {
        const token = getCookie("accessToken");
        if (token) config.headers.Authorization = `Bearer ${token}`;
        return config;
    },
    (error) => Promise.reject(error)
);

api.interceptors.response.use(
    (response) => {
        const data = response?.data;
        if (data === 0 || data === null || data === undefined) {
            toast.error("API trả về dữ liệu rỗng hoặc không hợp lệ!");
            return Promise.reject("API trả về dữ liệu rỗng hoặc không hợp lệ!");
        }
        return response;
    },
    async (error) => {
        // Request bị chủ động hủy (chuyển trang) không phải lỗi mạng.
        if (axios.isCancel(error)) return Promise.reject(error);

        const originalRequest = error.config || {};
        const res = error.response;
        const status = res?.status ?? 0;

        let msg =
            res?.data?.message ||
            res?.data?.error ||
            error.message ||
            "Đã xảy ra lỗi!";
        if (Array.isArray(msg)) msg = msg[0];
        if (typeof msg === "object") msg = JSON.stringify(msg);

        if (status === 0) {
            toast.error("Không kết nối được máy chủ!");
            return Promise.reject(msg);
        }

        if (status === 401 && !originalRequest._retry && hasSession()) {
            originalRequest._retry = true;
            const accessToken = await refreshAccessToken().catch(() => undefined);
            if (accessToken) return api(originalRequest);
            if (accessToken === null) {
                toast.error("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại!");
                clearClientSession();
                setTimeout(() => (window.location.href = "/login"), 1000);
            }
            return Promise.reject(msg);
        }

        toast.error(msg);
        return Promise.reject(msg);
    }
);
