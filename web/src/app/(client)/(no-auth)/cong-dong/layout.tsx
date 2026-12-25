"use client";

import { usePathname } from "next/navigation";
import { CommunityRealtimeProvider } from "./components/CommunityRealtimeProvider";
import CommunityTabs from "./components/CommunityTabs";

export default function CommunityLayout({ children }: { children: React.ReactNode }) {
    const isMessenger = usePathname().startsWith("/cong-dong/tin-nhan");
    return (
        <CommunityRealtimeProvider>
            {isMessenger ? (
                children
            ) : (
                <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
                    <CommunityTabs />
                    {children}
                </div>
            )}
        </CommunityRealtimeProvider>
    );
}
