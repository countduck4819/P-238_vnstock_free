"use client";

import { useEffect } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { LucideIcon } from "lucide-react";
import { Ban, Bell, ChevronRight, LockKeyhole, MoonStar, ShieldCheck, UserRound } from "lucide-react";
import { useAuth } from "@/auth/AuthProvider";
import { ChangePasswordForm, DeviceSessions } from "../components/SecuritySettings";
import AccountPageShell from "../components/AccountPageShell";
import BlockedMembers from "@/share/components/community/BlockedMembers";

export default function SettingsPage() {
    const { user, loading } = useAuth();
    const router = useRouter();

    useEffect(() => {
        if (!loading && !user) router.replace("/login");
    }, [loading, user, router]);

    if (loading) return <div className="min-h-screen animate-pulse bg-slate-50 dark:bg-slate-950" />;
    if (!user) return null;

    return (
        <AccountPageShell eyebrow="Tùy chỉnh trải nghiệm" title="Cài đặt tài khoản" description="Quản lý thông báo, giao diện và các tùy chọn bảo mật cho tài khoản của bạn.">
            <div className="space-y-5">
                <SettingsCard icon={UserRound} title="Tài khoản" description="Thông tin đăng nhập và hồ sơ cá nhân">
                    <Link href="/profile" className="group flex items-center justify-between rounded-2xl bg-slate-50 p-4 transition-colors hover:bg-indigo-50/70 dark:bg-slate-800/50 dark:hover:bg-indigo-950/30">
                        <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{user.fullName || user.username}</p>
                            <p className="truncate text-xs text-slate-500 dark:text-slate-400">{user.email}</p>
                        </div>
                        <ChevronRight className="ml-3 shrink-0 text-slate-400 transition-transform group-hover:translate-x-1 group-hover:text-indigo-500" size={18} />
                    </Link>
                </SettingsCard>

                <SettingsCard icon={Bell} title="Thông báo" description="Cảnh báo giá hiện ở biểu tượng chuông trên thanh điều hướng">
                    <Link href="/theo-doi" className="group flex items-center justify-between rounded-2xl bg-slate-50 p-4 text-sm font-semibold transition-colors hover:bg-indigo-50/70 dark:bg-slate-800/50 dark:hover:bg-indigo-950/30">
                        Quản lý danh sách theo dõi và cảnh báo giá
                        <ChevronRight className="ml-3 shrink-0 text-slate-400 transition-transform group-hover:translate-x-1 group-hover:text-indigo-500" size={18} />
                    </Link>
                </SettingsCard>

                <SettingsCard icon={MoonStar} title="Giao diện" description="Hiển thị phù hợp với môi trường làm việc">
                    <div className="flex items-center justify-between rounded-2xl bg-slate-50 p-4 dark:bg-slate-800/50">
                        <div>
                            <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">Chế độ sáng / tối</p>
                            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Sử dụng nút chuyển giao diện trên thanh điều hướng.</p>
                        </div>
                        <span className="ml-3 rounded-full border border-indigo-500/20 bg-indigo-500/10 px-3 py-1 text-[10px] font-bold whitespace-nowrap shrink-0 text-indigo-600 dark:text-indigo-300">TỰ ĐỘNG LƯU</span>
                    </div>
                </SettingsCard>

                <SettingsCard icon={LockKeyhole} title={user.hasPassword ? "Đổi mật khẩu" : "Đặt mật khẩu"} description="Sau khi lưu, các thiết bị khác sẽ bị đăng xuất">
                    <ChangePasswordForm />
                </SettingsCard>

                <SettingsCard icon={ShieldCheck} title="Thiết bị đăng nhập" description="Đăng xuất thiết bị bạn không nhận ra">
                    <DeviceSessions />
                </SettingsCard>

                <SettingsCard icon={Ban} title="Thành viên đã chặn" description="Hai bên không thấy bài và không nhắn tin được cho nhau">
                    <BlockedMembers />
                </SettingsCard>
            </div>
        </AccountPageShell>
    );
}

function SettingsCard({ icon: Icon, title, description, children }: { icon: LucideIcon; title: string; description: string; children: ReactNode }) {
    return (
        <section className="rounded-3xl border border-slate-200/80 bg-white/90 p-5 shadow-lg shadow-slate-950/5 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/90 sm:p-6">
            <div className="mb-5 flex items-start gap-3">
                <div className="rounded-2xl bg-gradient-to-br from-indigo-500/15 to-purple-500/15 p-3 text-indigo-600 dark:text-indigo-300"><Icon size={20} /></div>
                <div><h2 className="font-bold text-slate-900 dark:text-white">{title}</h2><p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{description}</p></div>
            </div>
            {children}
        </section>
    );
}
