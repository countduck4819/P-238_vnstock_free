import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Khung thẻ dùng chung cho các trang bảng giá, theo dõi, danh mục. */
export function Panel({
    title,
    description,
    action,
    className,
    children,
}: {
    title?: ReactNode;
    description?: ReactNode;
    action?: ReactNode;
    className?: string;
    children: ReactNode;
}) {
    return (
        <section
            className={cn(
                "overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900",
                className,
            )}
        >
            {title && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 bg-slate-50/70 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/90">
                    <div>
                        <h2 className="text-sm font-bold text-slate-900 dark:text-white">{title}</h2>
                        {description && (
                            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{description}</p>
                        )}
                    </div>
                    {action}
                </div>
            )}
            {children}
        </section>
    );
}

export function PageShell({
    title,
    description,
    action,
    children,
}: {
    title: string;
    description: ReactNode;
    action?: ReactNode;
    children: ReactNode;
}) {
    return (
        <div className="min-h-screen bg-slate-50/50 text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
            <main className="mx-auto max-w-[95vw] space-y-4 px-2 py-5 sm:px-4 2xl:max-w-[1600px]">
                <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                        <h1 className="text-xl font-bold sm:text-2xl">{title}</h1>
                        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{description}</p>
                    </div>
                    {action}
                </div>
                {children}
            </main>
        </div>
    );
}

export function EmptyState({ children }: { children: ReactNode }) {
    return (
        <div className="px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400">{children}</div>
    );
}

export const fieldClass =
    "h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100";

export const primaryButtonClass =
    "inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-indigo-600 to-purple-600 px-4 text-sm font-semibold text-white transition hover:from-indigo-500 hover:to-purple-500 disabled:cursor-not-allowed disabled:opacity-60";
