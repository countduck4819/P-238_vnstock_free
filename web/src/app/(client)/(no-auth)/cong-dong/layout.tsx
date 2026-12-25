"use client";

import { usePathname } from "next/navigation";
import CommunityTabs from "./components/CommunityTabs";

export default function CommunityLayout({ children }: { children: React.ReactNode }) {
    const isMessenger = usePathname().startsWith("/cong-dong/tin-nhan");
    return (
        <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
            {!isMessenger && <CommunityTabs />}
            {children}
        </div>
    );
}
