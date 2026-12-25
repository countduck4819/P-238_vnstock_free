"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/auth/AuthProvider";
import { cn } from "@/lib/utils";
import { memberPath } from "@/share/components/community/types";
import MessagesButton from "./MessagesButton";

export default function CommunityTabs() {
    const pathname = usePathname();
    const { user } = useAuth();
    const tabs = [
        { label: "Thảo luận", href: "/cong-dong" },
        { label: "Bài viết", href: "/cong-dong/bai-viet" },
        { label: "Hội nhóm", href: "/cong-dong/hoi-nhom" },
        { label: "Khảo sát", href: "/cong-dong/khao-sat" },
        { label: "Hồ sơ", href: user ? memberPath(user.id) : "/login" },
    ];

    return (
        <div className="border-b border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-3 px-4">
                <nav aria-label="Cộng đồng" className="no-scrollbar flex gap-1 overflow-x-auto">
                    {tabs.map(({ label, href }) => {
                        const active =
                            pathname === href ||
                            (href !== "/cong-dong" && pathname.startsWith(`${href}/`));
                        return (
                            <Link
                                key={label}
                                href={href}
                                aria-current={active ? "page" : undefined}
                                className={cn(
                                    "whitespace-nowrap border-b-2 px-3 py-3.5 text-sm font-semibold transition-colors",
                                    active
                                        ? "border-indigo-600 text-indigo-600 dark:text-indigo-400"
                                        : "border-transparent text-slate-600 hover:text-indigo-600 dark:text-slate-300",
                                )}
                            >
                                {label}
                            </Link>
                        );
                    })}
                </nav>
                {user && <MessagesButton />}
            </div>
        </div>
    );
}
