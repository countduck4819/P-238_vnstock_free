"use client";

import {
    createContext,
    ReactNode,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
} from "react";
import type { Socket } from "socket.io-client";
import { useAuth } from "@/auth/AuthProvider";
import { useAppDispatch } from "@/redux/hooks";
import type { CommentRemoval } from "@/store/community/community.api";
import {
    CommentItem,
    commentReceived,
    commentRemoved,
    PostCreatedEvent,
    postLikesChanged,
    postReceived,
    postRemoved,
} from "@/store/community/community.reducer";
import {
    fetchConversations,
    markConversationReadRest,
    sendMessageRest,
} from "@/store/community-chat/community-chat.api";
import {
    ChatMessage,
    chatReset,
    Conversation,
    conversationRead,
    messageReceived,
    messageSent,
    presenceChanged,
    presenceSnapshot,
    typingChanged,
} from "@/store/community-chat/community-chat.reducer";
import {
    fetchGroupChats,
    markGroupReadRest,
    sendGroupMessageRest,
} from "@/store/group-chat/group-chat.api";
import {
    groupChatRead,
    groupChatReset,
    GroupMessage,
    groupMessageDeleted,
    groupMessageReceived,
    groupTypingChanged,
} from "@/store/group-chat/group-chat.reducer";
import { ClientEvent, createCommunitySocket, ServerEvent, SocketAck } from "./socket";

/** Bên soạn tin nhắc lại mỗi 2,5 giây; quá hạn này mà im thì coi như đã dừng. */
const TYPING_EXPIRES_MS = 6_000;
const WATCH_DELAY_MS = 150;

export interface WatchRequest {
    /** Báo khi có bài công khai mới. */
    feed?: boolean;
    /** Nhận lượt thích, bình luận của các bài này. */
    postIds?: string[];
    /** Nhận trạng thái trực tuyến của các thành viên này. */
    memberIds?: number[];
}

type Handler = (payload: unknown) => void;

interface RealtimeContextValue {
    connected: boolean;
    sendMessage: (conversationId: number, content: string) => Promise<unknown>;
    markRead: (conversationId: number) => void;
    setTyping: (conversationId: number, typing: boolean) => void;
    sendGroupMessage: (groupId: number, content: string) => Promise<unknown>;
    markGroupRead: (groupId: number, messageId: number) => void;
    setGroupTyping: (groupId: number, typing: boolean) => void;
    watch: (request: WatchRequest) => () => void;
    subscribe: (event: string, handler: Handler) => () => void;
}

const RealtimeContext = createContext<RealtimeContextValue | null>(null);

/**
 * Một kết nối socket cho cả trang: bảng tin, tin nhắn, thông báo và trạng thái
 * trực tuyến. Thành viên luôn được nối; khách chỉ nối khi trang cần theo dõi bài.
 */
export function RealtimeProvider({ children }: { children: ReactNode }) {
    const dispatch = useAppDispatch();
    const { user } = useAuth();
    const viewerId = user?.id;
    const socketRef = useRef<Socket | null>(null);
    const watchesRef = useRef(new Set<WatchRequest>());
    const watchTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    const handlersRef = useRef(new Map<string, Set<Handler>>());
    const [connected, setConnected] = useState(false);
    const [hasWatcher, setHasWatcher] = useState(false);
    const enabled = !!viewerId || hasWatcher;

    /** Gộp nhu cầu của mọi thành phần đang hiển thị rồi báo máy chủ một lần. */
    const sendWatch = useCallback(async () => {
        const socket = socketRef.current;
        if (!socket?.connected) return;
        const watches = [...watchesRef.current];
        const memberIds = [...new Set(watches.flatMap((watch) => watch.memberIds ?? []))];
        try {
            const ack: SocketAck<number[]> = await socket.timeout(10_000).emitWithAck(ClientEvent.WATCH, {
                feed: watches.some((watch) => watch.feed),
                postIds: [...new Set(watches.flatMap((watch) => watch.postIds ?? []))],
                memberIds,
            });
            if (ack.ok) dispatch(presenceSnapshot(ack.data));
        } catch {
            // Lần nối lại sau sẽ gửi lại.
        }
    }, [dispatch]);

    const watch = useCallback(
        (request: WatchRequest) => {
            const update = () => {
                clearTimeout(watchTimerRef.current);
                watchTimerRef.current = setTimeout(() => {
                    setHasWatcher(watchesRef.current.size > 0);
                    void sendWatch();
                }, WATCH_DELAY_MS);
            };
            watchesRef.current.add(request);
            update();
            return () => {
                watchesRef.current.delete(request);
                update();
            };
        },
        [sendWatch],
    );

    const subscribe = useCallback((event: string, handler: Handler) => {
        const handlers = handlersRef.current.get(event) ?? new Set();
        handlersRef.current.set(event, handlers.add(handler));
        return () => void handlers.delete(handler);
    }, []);

    useEffect(() => {
        if (!enabled) return;
        const socket = createCommunitySocket();
        const typingTimers = new Map<string, ReturnType<typeof setTimeout>>();
        socketRef.current = socket;

        const expireTyping = (key: string, typing: boolean, stop: () => void) => {
            clearTimeout(typingTimers.get(key));
            if (typing) typingTimers.set(key, setTimeout(stop, TYPING_EXPIRES_MS));
        };

        socket.on("connect", () => {
            setConnected(true);
            void sendWatch();
            // Tin tới trong lúc mất kết nối không được gửi lại nên phải tải lại.
            if (viewerId) {
                dispatch(fetchConversations());
                dispatch(fetchGroupChats());
            }
        });
        socket.on("disconnect", () => setConnected(false));
        socket.onAny((event: string, payload: unknown) =>
            handlersRef.current.get(event)?.forEach((handler) => handler(payload)),
        );

        socket.on(ServerEvent.POST_CREATED, (post: PostCreatedEvent) =>
            dispatch(postReceived({ post, viewerId })),
        );
        socket.on(ServerEvent.POST_DELETED, (payload: { postId: string }) =>
            dispatch(postRemoved(payload)),
        );
        socket.on(ServerEvent.POST_LIKES, (payload: { postId: string; likesCount: number }) =>
            dispatch(postLikesChanged(payload)),
        );
        socket.on(ServerEvent.COMMENT_CREATED, (comment: CommentItem & { commentsCount: number }) =>
            dispatch(commentReceived(comment)),
        );
        socket.on(ServerEvent.COMMENT_DELETED, (payload: CommentRemoval) =>
            dispatch(commentRemoved(payload)),
        );
        socket.on(ServerEvent.PRESENCE_UPDATE, (payload: { userId: number; online: boolean }) =>
            dispatch(presenceChanged(payload)),
        );

        if (viewerId) {
            socket.on(
                ServerEvent.MESSAGE_NEW,
                (payload: { message: ChatMessage; conversation: Conversation }) =>
                    dispatch(messageReceived(payload)),
            );
            socket.on(
                ServerEvent.CONVERSATION_READ,
                (payload: { conversationId: number; readerId: number; readAt: string }) =>
                    dispatch(conversationRead({ ...payload, viewerId })),
            );
            socket.on(ServerEvent.TYPING, (payload: { conversationId: number; typing: boolean }) => {
                dispatch(typingChanged(payload));
                expireTyping(`dm:${payload.conversationId}`, payload.typing, () =>
                    dispatch(typingChanged({ ...payload, typing: false })),
                );
            });
            socket.on(ServerEvent.GROUP_MESSAGE_NEW, (message: GroupMessage) =>
                dispatch(groupMessageReceived({ message, viewerId })),
            );
            socket.on(
                ServerEvent.GROUP_MESSAGE_DELETED,
                (payload: { groupId: number; messageId: number }) => {
                    dispatch(groupMessageDeleted(payload));
                    // Tin cuối vừa bị xóa thì dòng xem trước phải lấy lại.
                    dispatch(fetchGroupChats());
                },
            );
            socket.on(ServerEvent.GROUP_READ, (payload: { groupId: number; messageId: number }) =>
                dispatch(groupChatRead(payload)),
            );
            socket.on(
                ServerEvent.GROUP_TYPING,
                (payload: { groupId: number; userId: number; typing: boolean }) => {
                    dispatch(groupTypingChanged(payload));
                    expireTyping(`group:${payload.groupId}:${payload.userId}`, payload.typing, () =>
                        dispatch(groupTypingChanged({ ...payload, typing: false })),
                    );
                },
            );
            socket.on(ServerEvent.GROUP_CHANGED, () => dispatch(fetchGroupChats()));
        }

        return () => {
            typingTimers.forEach(clearTimeout);
            socket.disconnect();
            socketRef.current = null;
            setConnected(false);
            dispatch(chatReset());
            dispatch(groupChatReset());
        };
        // Reconnect with the new identity whenever the signed-in account changes.
    }, [dispatch, enabled, viewerId, sendWatch]);

    const actions = useMemo(() => {
        const request = async <T,>(event: string, payload: object): Promise<T> => {
            const ack: SocketAck<T> = await socketRef.current!.timeout(10_000).emitWithAck(event, payload);
            if (!ack.ok) throw new Error(ack.error);
            return ack.data;
        };
        const isLive = () => !!socketRef.current?.connected;

        return {
            // Gửi qua socket; đang mất kết nối thì dùng REST.
            sendMessage: async (conversationId: number, content: string) => {
                if (!isLive()) {
                    return dispatch(sendMessageRest({ conversationId, content })).unwrap();
                }
                const message = await request<ChatMessage>(ClientEvent.MESSAGE_SEND, {
                    conversationId,
                    content,
                });
                return dispatch(messageSent(message));
            },
            sendGroupMessage: async (groupId: number, content: string) => {
                if (!isLive()) {
                    return dispatch(sendGroupMessageRest({ groupId, content })).unwrap();
                }
                const message = await request<GroupMessage>(ClientEvent.GROUP_MESSAGE_SEND, {
                    groupId,
                    content,
                });
                return dispatch(groupMessageReceived({ message, viewerId: message.senderId }));
            },
            markRead: (conversationId: number) => {
                if (isLive()) socketRef.current?.emit(ClientEvent.CONVERSATION_READ, { conversationId });
                else dispatch(markConversationReadRest(conversationId));
            },
            markGroupRead: (groupId: number, messageId: number) => {
                if (isLive()) socketRef.current?.emit(ClientEvent.GROUP_READ, { groupId, messageId });
                else dispatch(markGroupReadRest({ groupId, messageId }));
            },
            setTyping: (conversationId: number, typing: boolean) => {
                if (isLive()) socketRef.current?.emit(ClientEvent.TYPING, { conversationId, typing });
            },
            setGroupTyping: (groupId: number, typing: boolean) => {
                if (isLive()) socketRef.current?.emit(ClientEvent.GROUP_TYPING, { groupId, typing });
            },
        };
    }, [dispatch]);

    const value = useMemo(
        () => ({ connected, watch, subscribe, ...actions }),
        [connected, watch, subscribe, actions],
    );
    return <RealtimeContext.Provider value={value}>{children}</RealtimeContext.Provider>;
}

export function useRealtime() {
    const ctx = useContext(RealtimeContext);
    if (!ctx) throw new Error("useRealtime must be used within RealtimeProvider");
    return ctx;
}

/** Báo máy chủ biết trang đang xem gì để nhận đúng cập nhật trực tiếp. */
export function useWatch(request: WatchRequest) {
    const { watch } = useRealtime();
    // So theo nội dung: component thường tạo mảng mới ở mỗi lần render.
    const key = JSON.stringify(request);
    useEffect(() => watch(JSON.parse(key)), [watch, key]);
}

/** Chạy `handler` mỗi khi máy chủ gửi sự kiện này. */
export function useServerEvent<T>(event: string, handler: (payload: T) => void) {
    const { subscribe } = useRealtime();
    const handlerRef = useRef(handler);
    useEffect(() => {
        handlerRef.current = handler;
    });
    useEffect(
        () => subscribe(event, (payload) => handlerRef.current(payload as T)),
        [subscribe, event],
    );
}
