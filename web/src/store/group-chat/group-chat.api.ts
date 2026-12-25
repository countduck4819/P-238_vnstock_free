import { createAsyncThunk } from "@reduxjs/toolkit";
import { api } from "@/utils/axiosInstance";
import type { GroupChat, GroupMessage } from "./group-chat.reducer";

const prefix = "/community/groups";

const errorMessage = (err: unknown, fallback: string) =>
    typeof err === "string" ? err : fallback;

export const fetchGroupChats = createAsyncThunk(
    "groupChat/list",
    async (_: void, { rejectWithValue }) => {
        try {
            const res = await api.get("/community/group-chats");
            return res.data.data as GroupChat[];
        } catch (err) {
            return rejectWithValue(errorMessage(err, "Không thể tải chat nhóm"));
        }
    },
);

export const fetchGroupMessages = createAsyncThunk(
    "groupChat/messages",
    async (
        { groupId, beforeId }: { groupId: number; beforeId?: number },
        { rejectWithValue },
    ) => {
        try {
            const res = await api.get(`${prefix}/${groupId}/messages`, { params: { beforeId } });
            return res.data.data as { messages: GroupMessage[]; hasMore: boolean };
        } catch (err) {
            return rejectWithValue(errorMessage(err, "Không thể tải tin nhắn"));
        }
    },
);

export const sendGroupMessageRest = createAsyncThunk(
    "groupChat/send",
    async (
        { groupId, content }: { groupId: number; content: string },
        { rejectWithValue },
    ) => {
        try {
            const res = await api.post(`${prefix}/${groupId}/messages`, { content });
            return res.data.data as GroupMessage;
        } catch (err) {
            return rejectWithValue(errorMessage(err, "Không thể gửi tin nhắn"));
        }
    },
);

export const markGroupReadRest = createAsyncThunk(
    "groupChat/read",
    async (
        { groupId, messageId }: { groupId: number; messageId: number },
        { rejectWithValue },
    ) => {
        try {
            const res = await api.post(`${prefix}/${groupId}/read`, { messageId });
            return res.data.data as { groupId: number; messageId: number };
        } catch (err) {
            return rejectWithValue(errorMessage(err, "Không thể đánh dấu đã đọc"));
        }
    },
);

export const deleteGroupMessage = (groupId: number, messageId: number) =>
    api.delete(`${prefix}/${groupId}/messages/${messageId}`);

export const setGroupChatMuted = createAsyncThunk(
    "groupChat/mute",
    async ({ groupId, muted }: { groupId: number; muted: boolean }, { rejectWithValue }) => {
        try {
            await api.put(`${prefix}/${groupId}/chat-mute`, { muted });
            return { groupId, muted };
        } catch (err) {
            return rejectWithValue(errorMessage(err, "Không thể đổi cài đặt báo tin"));
        }
    },
);
