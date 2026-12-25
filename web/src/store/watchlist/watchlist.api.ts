import { api } from "@/utils/axiosInstance";
import { createAsyncThunk } from "@reduxjs/toolkit";

const prefix = "/watchlist";
const FALLBACK_ERROR = "Không thể cập nhật danh sách theo dõi";

export const fetchWatchlist = createAsyncThunk(
    `${prefix}/list`,
    async (_, { rejectWithValue }) => {
        try {
            const res = await api.get(prefix);
            return res.data.data as string[];
        } catch (err) {
            return rejectWithValue(typeof err === "string" ? err : FALLBACK_ERROR);
        }
    },
);

/** Thêm mã nếu chưa theo dõi, bỏ nếu đang theo dõi; trả danh sách mới. */
export const toggleWatchlist = createAsyncThunk(
    `${prefix}/toggle`,
    async ({ symbol, watching }: { symbol: string; watching: boolean }, { rejectWithValue }) => {
        try {
            const url = `${prefix}/${encodeURIComponent(symbol)}`;
            const res = watching ? await api.delete(url) : await api.post(url);
            return res.data.data as string[];
        } catch (err) {
            return rejectWithValue(typeof err === "string" ? err : FALLBACK_ERROR);
        }
    },
);
