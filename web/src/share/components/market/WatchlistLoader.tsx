"use client";

import { useEffect } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { useAppDispatch } from "@/redux/hooks";
import { fetchWatchlist } from "@/store/watchlist/watchlist.api";
import { clearWatchlist } from "@/store/watchlist/watchlist.reducer";

/** Tải danh sách theo dõi khi đăng nhập và xóa khi đổi/thoát tài khoản. */
export default function WatchlistLoader() {
    const dispatch = useAppDispatch();
    const { user } = useAuth();
    const userId = user?.id;

    useEffect(() => {
        if (userId) dispatch(fetchWatchlist());
        else dispatch(clearWatchlist());
    }, [dispatch, userId]);

    return null;
}
