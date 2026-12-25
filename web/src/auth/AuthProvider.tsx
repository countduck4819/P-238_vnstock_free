"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { Role } from "@/share/enum";
import { AccountType, Gender } from "@/store/users/user.reducer";
import {
    api,
    API_BASE,
    clearClientSession,
    getCookie,
    hasSession,
    refreshAccessToken,
} from "@/utils/axiosInstance";
import { usePathname } from "next/navigation";

export interface User {
    id: number;
    username: string;
    fullName?: string;
    email: string;
    address?: string;
    citizenId?: string;
    role: Role;
    gender?: Gender;
    accountType?: AccountType;
    avatar?: string;
    bio?: string;
    /** false khi tài khoản tạo bằng Google và chưa đặt mật khẩu. */
    hasPassword?: boolean;
}

interface AuthContextType {
    user: User | null;
    loading: boolean;
    isAuthenticated: boolean;
    logout: () => Promise<void>;
    refetchUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const fetchMe = (token: string) =>
    fetch(`${API_BASE}/auth/me`, {
        headers: { Authorization: `Bearer ${token}` },
    });

export function AuthProvider({ children }: { children: React.ReactNode }) {
    const [user, setUser] = useState<User | null>(null);
    const [loading, setLoading] = useState(true);
    const pathname = usePathname();

    useEffect(() => {
        if (!user && !loading && hasSession()) refetchUser();
    }, [pathname]);

    useEffect(() => {
        refetchUser();
    }, []);

    const refetchUser = async () => {
        if (!user) setLoading(true);
        try {
            let token = getCookie("accessToken");
            if (!token && hasSession()) token = await refreshAccessToken();
            let res = token ? await fetchMe(token) : null;
            if (res?.status === 401 && hasSession()) {
                token = await refreshAccessToken();
                res = token ? await fetchMe(token) : null;
            }
            setUser(res?.ok ? ((await res.json()).data?.[0] ?? null) : null);
        } catch {
            setUser(null);
        } finally {
            setLoading(false);
        }
    };

    const logout = async () => {
        try {
            await api.post("/auth/logout");
        } finally {
            // Mất mạng vẫn phải đăng xuất được trên thiết bị này.
            clearClientSession();
            setUser(null);
            window.location.href = "/";
        }
    };

    return (
        <AuthContext.Provider
            value={{
                user,
                loading,
                isAuthenticated: !!user,
                logout,
                refetchUser,
            }}
        >
            {children}
        </AuthContext.Provider>
    );
}

export function useAuth() {
    const ctx = useContext(AuthContext);
    if (!ctx) throw new Error("useAuth must be used within AuthProvider");
    return ctx;
}
