import type { ReactNode } from "react";

/** Khung thẻ kính của các trang đăng nhập, đăng ký, quên mật khẩu. */
export default function AuthCard({
    title,
    description,
    children,
}: {
    title: string;
    description: string;
    children: ReactNode;
}) {
    return (
        <main className="min-h-screen flex items-center justify-center bg-gradient-to-br from-[#F9F5FF] to-[#F3E8FF] dark:from-slate-950 dark:to-indigo-950/60 p-6">
            <div className="w-full max-w-md relative overflow-hidden rounded-2xl bg-white/70 dark:bg-slate-900/80 backdrop-blur-xl border border-[#E0CCFF] dark:border-slate-700 shadow-[0_10px_30px_rgba(147,51,234,0.1)] animate-fadeIn">
                <div className="absolute inset-0 pointer-events-none">
                    <div className="absolute -top-32 left-20 w-72 h-72 bg-[#C084FC]/40 blur-3xl rounded-full animate-pulse"></div>
                    <div className="absolute -bottom-32 right-20 w-72 h-72 bg-[#7C3AED]/30 blur-3xl rounded-full animate-pulse delay-300"></div>
                </div>
                <div className="relative z-10 p-8">
                    <h1 className="text-2xl font-bold text-center text-[#7C3AED] dark:text-violet-400 mb-1">
                        {title}
                    </h1>
                    <p className="text-center text-gray-600 dark:text-slate-400 text-sm mb-6">{description}</p>
                    {children}
                </div>
            </div>
        </main>
    );
}
