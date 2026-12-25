"use client";

import { useRouter } from "next/navigation";
import { useAuth } from "@/auth/AuthProvider";

/** Trả hàm kiểm tra đăng nhập: khách được đưa tới trang đăng nhập và nhận false. */
export function useRequireLogin() {
    const router = useRouter();
    const { user } = useAuth();
    return () => {
        if (user) return true;
        router.push("/login");
        return false;
    };
}
