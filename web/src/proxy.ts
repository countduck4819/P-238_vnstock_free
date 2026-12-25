import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { Role } from "./share/enum";
import { publicRouters } from "./share/const/const";

// Proxy chạy phía server nên gọi thẳng NestJS (giống rewrite /api).
const API_BASE_URL = (
    process.env.API_BASE_URL ||
    process.env.INTERNAL_API_BASE_URL ||
    "http://localhost:8000/api"
).replace(/\/$/, "");

/** Trang chỉ dành cho người đã đăng nhập. */
const memberPaths = ["/user", "/payment", "/theo-doi", "/danh-muc"];

const rolePaths: Record<Role, string[]> = {
    [Role.Admin]: ["/admin", "/premium", ...memberPaths, ...publicRouters],
    [Role.Premium]: ["/premium", ...memberPaths, ...publicRouters],
    [Role.User]: [...memberPaths, ...publicRouters],
    [Role.Guest]: publicRouters,
};

const matchesPath = (pathname: string, path: string) =>
    pathname === path || pathname.startsWith(`${path}/`);

interface Session {
    role: Role;
    setCookies: string[];
}

const guest = (setCookies: string[] = []): Session => ({ role: Role.Guest, setCookies });

/** Vai trò luôn hỏi API nên đổi quyền có hiệu lực ngay; web không cần khóa JWT. */
async function resolveSession(req: NextRequest): Promise<Session> {
    const accessToken = req.cookies.get("accessToken")?.value;
    const refreshToken = req.cookies.get("refreshToken")?.value;
    // Chuyển IP thật để API không gộp mọi người dùng thành IP của máy chủ web.
    const forwardedFor = req.headers.get("x-forwarded-for");
    const headers: Record<string, string> = forwardedFor
        ? { "X-Forwarded-For": forwardedFor }
        : {};

    try {
        if (accessToken) {
            const res = await fetch(`${API_BASE_URL}/auth/me`, {
                headers: { ...headers, Authorization: `Bearer ${accessToken}` },
                signal: AbortSignal.timeout(5000),
            });
            if (res.ok) {
                const body = await res.json();
                return { role: body?.data?.[0]?.role || Role.Guest, setCookies: [] };
            }
        }
        if (!refreshToken) return guest();

        const res = await fetch(`${API_BASE_URL}/auth/refresh-token`, {
            method: "POST",
            headers: { ...headers, Cookie: `refreshToken=${refreshToken}` },
            signal: AbortSignal.timeout(5000),
        });
        if (!res.ok) return guest();
        const body = await res.json();
        // API tự đặt cookie mới (hoặc xóa cookie khi phiên hết hạn).
        return {
            role: body?.data?.user?.role || Role.Guest,
            setCookies: res.headers.getSetCookie(),
        };
    } catch (error) {
        console.error("Không kiểm tra được phiên đăng nhập:", (error as Error).message);
        return guest();
    }
}

export async function proxy(req: NextRequest) {
    const { pathname } = req.nextUrl;
    if (pathname.match(/\.(png|jpg|jpeg|svg|gif|webp)$/i)) {
        return NextResponse.next();
    }

    const { role, setCookies } = await resolveSession(req);
    const respond = (response: NextResponse) => {
        setCookies.forEach((cookie) => response.headers.append("Set-Cookie", cookie));
        return response;
    };
    const redirect = (path: string) =>
        respond(NextResponse.redirect(new URL(path, req.url)));

    if (pathname === "/") return respond(NextResponse.next());

    if (role !== Role.Guest && (pathname === "/login" || pathname === "/register")) {
        return redirect("/");
    }

    const allowedPaths = rolePaths[role] || rolePaths[Role.Guest];
    if (!allowedPaths.some((path) => matchesPath(pathname, path))) {
        const needsLogin =
            role === Role.Guest &&
            rolePaths[Role.Admin].some((path) => matchesPath(pathname, path));
        return redirect(needsLogin ? "/login" : "/not-found");
    }

    return respond(NextResponse.next());
}

export const config = {
    matcher: ["/((?!api|python_api|_next/static|_next/image|favicon.ico).*)"],
};
