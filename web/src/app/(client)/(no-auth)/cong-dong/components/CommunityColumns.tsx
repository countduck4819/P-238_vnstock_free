import type { ReactNode } from "react";
import CommunitySidebar from "@/share/components/community/CommunitySidebar";

/** Bố cục hai cột; `aside` thay cho cột thông tin cộng đồng mặc định. */
export default function CommunityColumns({
    children,
    aside = <CommunitySidebar />,
}: {
    children: ReactNode;
    aside?: ReactNode;
}) {
    return (
        <div className="mx-auto grid max-w-[1200px] items-start gap-5 px-4 py-5 lg:grid-cols-[minmax(0,1fr)_340px]">
            <div className="min-w-0 space-y-4">{children}</div>
            {aside}
        </div>
    );
}
