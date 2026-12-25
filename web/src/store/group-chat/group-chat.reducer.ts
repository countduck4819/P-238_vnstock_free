import { createSlice, PayloadAction } from "@reduxjs/toolkit";
import { ChatThreadState, mergePage } from "@/store/chat-thread";
import {
    fetchGroupChats,
    fetchGroupMessages,
    markGroupReadRest,
    sendGroupMessageRest,
    setGroupChatMuted,
} from "./group-chat.api";

export interface GroupMessage {
    id: number;
    groupId: number;
    senderId: number;
    senderName: string;
    senderAvatar: string | null;
    content: string;
    createdAt: string;
}

export interface GroupChat {
    id: number;
    name: string;
    isPrivate: boolean;
    onlyManagersChat: boolean;
    membersCount: number;
    canModerate: boolean;
    mutedUntil: string | null;
    /** Tự tắt báo: vẫn đếm tin chưa đọc nhưng không cộng vào tổng. */
    chatMuted: boolean;
    unreadCount: number;
    lastMessage: Pick<
        GroupMessage,
        "id" | "senderId" | "senderName" | "content" | "createdAt"
    > | null;
}

interface GroupChatState {
    chats: GroupChat[];
    loaded: boolean;
    threads: Record<number, ChatThreadState<GroupMessage>>;
    /** groupId -> những ai đang soạn tin */
    typing: Record<number, number[]>;
}

const initialState: GroupChatState = { chats: [], loaded: false, threads: {}, typing: {} };

function receive(state: GroupChatState, message: GroupMessage, viewerId: number) {
    const thread = state.threads[message.groupId];
    if (thread?.loaded && !thread.items.some((item) => item.id === message.id)) {
        thread.items.push(message);
    }
    state.typing[message.groupId] = (state.typing[message.groupId] ?? []).filter(
        (id) => id !== message.senderId,
    );

    const chat = state.chats.find((item) => item.id === message.groupId);
    // Người gửi nhận tin hai lần (phản hồi và sự kiện); lần sau không tính nữa.
    if (!chat || (chat.lastMessage && chat.lastMessage.id >= message.id)) return;
    chat.lastMessage = message;
    if (message.senderId !== viewerId) chat.unreadCount += 1;
    state.chats = [chat, ...state.chats.filter((item) => item.id !== chat.id)];
}

function read(state: GroupChatState, groupId: number, messageId: number) {
    const chat = state.chats.find((item) => item.id === groupId);
    if (chat && messageId >= (chat.lastMessage?.id ?? 0)) chat.unreadCount = 0;
}

export const groupChatSlice = createSlice({
    name: "groupChat",
    initialState,
    reducers: {
        groupMessageReceived: (
            state,
            { payload }: PayloadAction<{ message: GroupMessage; viewerId: number }>,
        ) => receive(state, payload.message, payload.viewerId),
        groupMessageDeleted: (
            state,
            { payload }: PayloadAction<{ groupId: number; messageId: number }>,
        ) => {
            const thread = state.threads[payload.groupId];
            if (thread) thread.items = thread.items.filter((item) => item.id !== payload.messageId);
        },
        groupChatRead: (
            state,
            { payload }: PayloadAction<{ groupId: number; messageId: number }>,
        ) => read(state, payload.groupId, payload.messageId),
        groupTypingChanged: (
            state,
            { payload }: PayloadAction<{ groupId: number; userId: number; typing: boolean }>,
        ) => {
            const others = (state.typing[payload.groupId] ?? []).filter((id) => id !== payload.userId);
            state.typing[payload.groupId] = payload.typing ? [...others, payload.userId] : others;
        },
        groupChatReset: () => initialState,
    },
    extraReducers: (builder) => {
        builder
            .addCase(fetchGroupChats.fulfilled, (state, { payload }) => {
                state.chats = payload;
                state.loaded = true;
                // Rời nhóm rồi thì bỏ luôn tin đã tải của nhóm đó.
                const ids = new Set(payload.map((chat) => chat.id));
                for (const id of Object.keys(state.threads).map(Number)) {
                    if (!ids.has(id)) delete state.threads[id];
                }
            })
            .addCase(fetchGroupMessages.pending, (state, { meta }) => {
                const { groupId } = meta.arg;
                state.threads[groupId] ??= { items: [], hasMore: false, loading: false, loaded: false };
                state.threads[groupId].loading = true;
            })
            .addCase(fetchGroupMessages.fulfilled, (state, { payload, meta }) => {
                const { groupId, beforeId } = meta.arg;
                const thread = state.threads[groupId];
                if (!thread) return;
                mergePage(thread, payload, beforeId);
            })
            .addCase(fetchGroupMessages.rejected, (state, { meta }) => {
                const thread = state.threads[meta.arg.groupId];
                if (thread) thread.loading = false;
            })
            .addCase(sendGroupMessageRest.fulfilled, (state, { payload }) =>
                receive(state, payload, payload.senderId),
            )
            .addCase(markGroupReadRest.fulfilled, (state, { payload }) =>
                read(state, payload.groupId, payload.messageId),
            )
            .addCase(setGroupChatMuted.fulfilled, (state, { payload }) => {
                const chat = state.chats.find((item) => item.id === payload.groupId);
                if (chat) chat.chatMuted = payload.muted;
            });
    },
});

export const {
    groupMessageReceived,
    groupMessageDeleted,
    groupChatRead,
    groupTypingChanged,
    groupChatReset,
} = groupChatSlice.actions;

export const selectGroupUnreadTotal = (state: { groupChat: GroupChatState }) =>
    state.groupChat.chats.reduce((sum, chat) => sum + (chat.chatMuted ? 0 : chat.unreadCount), 0);

export default groupChatSlice.reducer;
