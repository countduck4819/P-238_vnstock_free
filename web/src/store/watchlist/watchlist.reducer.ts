import { createSlice } from "@reduxjs/toolkit";
import { fetchWatchlist, toggleWatchlist } from "./watchlist.api";

interface WatchlistState {
    symbols: string[];
    /** Mã đang chờ máy chủ xác nhận, để khóa nút tránh bấm lặp. */
    pending: string[];
}

const initialState: WatchlistState = { symbols: [], pending: [] };

export const watchlistSlice = createSlice({
    name: "watchlistSlice",
    initialState,
    reducers: {
        clearWatchlist: () => initialState,
    },
    extraReducers: (builder) => {
        const settle = (state: WatchlistState, symbol: string) => {
            state.pending = state.pending.filter((item) => item !== symbol);
        };
        builder
            .addCase(fetchWatchlist.fulfilled, (state, action) => {
                state.symbols = action.payload;
            })
            .addCase(toggleWatchlist.pending, (state, action) => {
                state.pending.push(action.meta.arg.symbol);
            })
            .addCase(toggleWatchlist.fulfilled, (state, action) => {
                state.symbols = action.payload;
                settle(state, action.meta.arg.symbol);
            })
            .addCase(toggleWatchlist.rejected, (state, action) => {
                settle(state, action.meta.arg.symbol);
            });
    },
});

export const { clearWatchlist } = watchlistSlice.actions;
export default watchlistSlice.reducer;
