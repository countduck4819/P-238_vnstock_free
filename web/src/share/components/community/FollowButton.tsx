"use client";

import { useState } from "react";
import { UserCheck, UserPlus } from "lucide-react";
import { useAuth } from "@/auth/AuthProvider";
import { cn } from "@/lib/utils";
import { api } from "@/utils/axiosInstance";
import { useRequireLogin } from "./useRequireLogin";

export default function FollowButton({
    memberId,
    isFollowing,
    onChange,
}: {
    memberId: number;
    isFollowing: boolean;
    onChange: (isFollowing: boolean) => void;
}) {
    const { user } = useAuth();
    const requireLogin = useRequireLogin();
    const [saving, setSaving] = useState(false);
    if (user?.id === memberId) return null;

    const toggle = async () => {
        if (!requireLogin()) return;
        setSaving(true);
        try {
            const url = `/community/members/${memberId}/follow`;
            const res = isFollowing ? await api.delete(url) : await api.post(url);
            onChange(res.data.data.isFollowing);
        } catch {
            // api đã hiện thông báo lỗi.
        } finally {
            setSaving(false);
        }
    };

    const Icon = isFollowing ? UserCheck : UserPlus;
    return (
        <button
            type="button"
            aria-pressed={isFollowing}
            disabled={saving}
            onClick={toggle}
            className={cn(
                "inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-60",
                isFollowing
                    ? "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                    : "bg-indigo-600 text-white hover:bg-indigo-500",
            )}
        >
            <Icon size={14} /> {isFollowing ? "Đang theo" : "Theo dõi"}
        </button>
    );
}
