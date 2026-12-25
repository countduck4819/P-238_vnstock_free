import Link from "next/link";
import { Lock, Users } from "lucide-react";
import { CommunityGroup, groupPath } from "@/share/components/community/types";
import { EmptyState, Panel } from "@/share/components/market/Panel";

const MEMBERSHIP_NOTE = { MEMBER: ", đã tham gia", PENDING: ", đang chờ duyệt", INVITED: ", bạn được mời", BANNED: "" };

export default function GroupList({
    groups,
    emptyText,
}: {
    groups: CommunityGroup[] | null;
    emptyText: string;
}) {
    if (!groups?.length) {
        return (
            <Panel>
                <EmptyState>{groups ? emptyText : "Đang tải..."}</EmptyState>
            </Panel>
        );
    }
    return (
        <div className="grid gap-4 sm:grid-cols-2">
            {groups.map((group) => (
                <Link key={group.id} href={groupPath(group.id)}>
                    <Panel className="h-full p-4 transition-colors hover:border-indigo-400 dark:hover:border-indigo-500">
                        <h2 className="flex items-center gap-2 font-bold wrap-anywhere">
                            {group.name}
                            {group.isPrivate && (
                                <Lock size={14} aria-label="Nhóm kín" className="shrink-0 text-slate-400" />
                            )}
                        </h2>
                        <p className="mt-1 line-clamp-2 text-sm text-slate-600 dark:text-slate-300">
                            {group.description || "Chưa có mô tả."}
                        </p>
                        <p className="mt-3 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                            <Users size={14} /> {group.membersCount} thành viên
                            {group.membership && MEMBERSHIP_NOTE[group.membership]}
                        </p>
                    </Panel>
                </Link>
            ))}
        </div>
    );
}
