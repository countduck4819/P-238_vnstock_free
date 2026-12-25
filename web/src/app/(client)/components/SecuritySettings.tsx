"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { MonitorSmartphone } from "lucide-react";
import { toast } from "react-toastify";
import { useAuth } from "@/auth/AuthProvider";
import { newPasswordSchema } from "@/lib/passwordSchema";
import { fieldClass, primaryButtonClass } from "@/share/components/market/Panel";
import { api } from "@/utils/axiosInstance";

export function ChangePasswordForm() {
    const { user, refetchUser } = useAuth();
    const [current, setCurrent] = useState("");
    const [next, setNext] = useState("");
    const [confirm, setConfirm] = useState("");
    const [saving, setSaving] = useState(false);

    const submit = async (event: FormEvent) => {
        event.preventDefault();
        const check = newPasswordSchema.safeParse(next);
        if (!check.success) {
            toast.error(check.error.issues[0].message);
            return;
        }
        if (next !== confirm) {
            toast.error("Mật khẩu xác nhận không khớp");
            return;
        }
        setSaving(true);
        try {
            const res = await api.post("/auth/change-password", {
                currentPassword: user?.hasPassword ? current : undefined,
                newPassword: next,
            });
            toast.success(res.data.message);
            setCurrent("");
            setNext("");
            setConfirm("");
            await refetchUser();
        } catch {
            // api đã hiện thông báo lỗi.
        } finally {
            setSaving(false);
        }
    };

    return (
        <form onSubmit={submit} className="grid gap-3 text-sm sm:grid-cols-3">
            {user?.hasPassword && (
                <PasswordField
                    label="Mật khẩu hiện tại"
                    autoComplete="current-password"
                    value={current}
                    onChange={setCurrent}
                />
            )}
            <PasswordField label="Mật khẩu mới" autoComplete="new-password" value={next} onChange={setNext} />
            <PasswordField label="Xác nhận" autoComplete="new-password" value={confirm} onChange={setConfirm} />
            <button type="submit" disabled={saving} className={`${primaryButtonClass} sm:col-span-full sm:w-fit`}>
                {saving ? "Đang lưu..." : user?.hasPassword ? "Đổi mật khẩu" : "Đặt mật khẩu"}
            </button>
        </form>
    );
}

function PasswordField({
    label,
    value,
    autoComplete,
    onChange,
}: {
    label: string;
    value: string;
    autoComplete: string;
    onChange: (value: string) => void;
}) {
    return (
        <label className="block space-y-1">
            <span>{label}</span>
            <input
                required
                type="password"
                value={value}
                autoComplete={autoComplete}
                onChange={(event) => onChange(event.target.value)}
                className={fieldClass}
            />
        </label>
    );
}

interface DeviceSession {
    id: number;
    userAgent: string | null;
    ip: string | null;
    lastUsedAt: string;
    current: boolean;
}

function describeDevice(userAgent: string | null): string {
    if (!userAgent) return "Thiết bị không xác định";
    const find = (names: [RegExp, string][]) =>
        names.find(([pattern]) => pattern.test(userAgent))?.[1];
    const browser = find([
        [/Edg\//, "Edge"],
        [/OPR\//, "Opera"],
        [/Firefox\//, "Firefox"],
        [/Chrome\//, "Chrome"],
        [/Safari\//, "Safari"],
    ]);
    const system = find([
        [/Android/, "Android"],
        [/iPhone|iPad/, "iOS"],
        [/Windows/, "Windows"],
        [/Mac OS X/, "macOS"],
        [/Linux/, "Linux"],
    ]);
    return [browser, system].filter(Boolean).join(" trên ") || userAgent.slice(0, 40);
}

export function DeviceSessions() {
    const [sessions, setSessions] = useState<DeviceSession[]>([]);

    const load = useCallback(async () => {
        try {
            const res = await api.get("/auth/sessions");
            setSessions(res.data.data);
        } catch {
            // api đã hiện thông báo lỗi.
        }
    }, []);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- setState chạy sau khi API trả lời
        void load();
    }, [load]);

    const revoke = async (path: string) => {
        try {
            const res = await api.delete(path);
            toast.success(res.data.message);
            await load();
        } catch {
            // api đã hiện thông báo lỗi.
        }
    };

    return (
        <div className="space-y-3">
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {sessions.map((session) => (
                    <li key={session.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                        <div className="flex items-center gap-3">
                            <MonitorSmartphone size={18} className="shrink-0 text-slate-400" />
                            <div>
                                <p className="font-semibold">{describeDevice(session.userAgent)}</p>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    {session.ip}, hoạt động {new Date(session.lastUsedAt).toLocaleString("vi-VN")}
                                </p>
                            </div>
                        </div>
                        {session.current ? (
                            <span className="shrink-0 text-xs font-semibold text-emerald-600">Thiết bị này</span>
                        ) : (
                            <button
                                type="button"
                                onClick={() => revoke(`/auth/sessions/${session.id}`)}
                                className="shrink-0 cursor-pointer text-xs font-semibold text-rose-500 hover:underline"
                            >
                                Đăng xuất
                            </button>
                        )}
                    </li>
                ))}
            </ul>
            {sessions.length > 1 && (
                <button
                    type="button"
                    onClick={() => revoke("/auth/sessions")}
                    className="cursor-pointer text-sm font-semibold text-rose-500 hover:underline"
                >
                    Đăng xuất tất cả thiết bị khác
                </button>
            )}
        </div>
    );
}
