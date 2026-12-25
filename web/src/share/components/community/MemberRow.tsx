import type { ReactNode } from "react";
import Link from "next/link";
import UserAvatar from "@/share/components/UserAvatar";
import { Member, memberPath } from "./types";

export default function MemberRow({
    member,
    note,
    action,
}: {
    member: Member;
    note?: string;
    action?: ReactNode;
}) {
    return (
        <div className="flex items-center gap-3 px-4 py-2.5">
            <Link href={memberPath(member.id)} className="flex min-w-0 flex-1 items-center gap-3">
                <UserAvatar src={member.avatar} name={member.name} size={36} className="shrink-0" />
                <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold hover:underline">{member.name}</span>
                    <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
                        {note ?? member.badge}
                    </span>
                </span>
            </Link>
            {action}
        </div>
    );
}
