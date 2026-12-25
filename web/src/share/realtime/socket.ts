import { io, Socket } from "socket.io-client";
import { getCookie, hasSession, refreshAccessToken } from "@/utils/axiosInstance";

// Must match api/src/modules/Realtime/realtime.events.ts
export const COMMUNITY_NAMESPACE = "/community";
export const COMMUNITY_SOCKET_PATH = "/api/socket.io";

export const ServerEvent = {
    POST_CREATED: "post:created",
    POST_DELETED: "post:deleted",
    POST_LIKES: "post:likes",
    COMMENT_CREATED: "comment:created",
    COMMENT_DELETED: "comment:deleted",
    MESSAGE_NEW: "message:new",
    CONVERSATION_READ: "conversation:read",
    TYPING: "typing",
    PRESENCE_UPDATE: "presence:update",
    NOTIFICATION_NEW: "notification:new",
    GROUP_MESSAGE_NEW: "group-message:new",
    GROUP_MESSAGE_DELETED: "group-message:deleted",
    GROUP_READ: "group:read",
    GROUP_TYPING: "group:typing",
    GROUP_CHANGED: "group:changed",
} as const;

export const ClientEvent = {
    WATCH: "watch",
    MESSAGE_SEND: "message:send",
    CONVERSATION_READ: "conversation:read",
    TYPING: "typing",
    GROUP_MESSAGE_SEND: "group-message:send",
    GROUP_READ: "group:read",
    GROUP_TYPING: "group:typing",
} as const;

export type SocketAck<T> = { ok: true; data: T } | { ok: false; error: string };

/** Access token chỉ sống 15 phút: máy ngủ dậy nối lại thì phải xin token mới trước. */
async function currentToken() {
    const token = getCookie("accessToken");
    if (token || !hasSession()) return token;
    return refreshAccessToken().catch(() => null);
}

/**
 * Opens the community socket on the same origin as the page: nginx (and the
 * Next.js /api rewrite in development) forwards `/api/socket.io` to the API.
 * NEXT_PUBLIC_SOCKET_URL can point it at another host when needed.
 */
export function createCommunitySocket(): Socket {
    const baseUrl = process.env.NEXT_PUBLIC_SOCKET_URL || window.location.origin;
    return io(`${baseUrl.replace(/\/$/, "")}${COMMUNITY_NAMESPACE}`, {
        path: COMMUNITY_SOCKET_PATH,
        // Matches the server: survives Next.js' trailing-slash redirect.
        addTrailingSlash: false,
        // Evaluated on every (re)connect so a refreshed token is picked up.
        auth: (cb) => void currentToken().then((token) => cb({ token: token ?? undefined })),
        withCredentials: true,
        // Máy chủ khởi động lại thì mọi người không ập vào cùng một lúc.
        reconnectionDelayMax: 20_000,
        randomizationFactor: 0.8,
    });
}
