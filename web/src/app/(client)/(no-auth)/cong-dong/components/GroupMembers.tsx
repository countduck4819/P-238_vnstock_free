"use client";

import { useCallback, useEffect, useState } from "react";
import MemberRow from "@/share/components/community/MemberRow";
import type { CommunityGroup, Member } from "@/share/components/community/types";
import { Panel } from "@/share/components/market/Panel";
import { api } from "@/utils/axiosInstance";

type GroupMember = Member & { status: "PENDING" | "MEMBER"; isOwner: boolean };

/** Thành viên nhóm; chủ nhóm thấy thêm yêu cầu chờ duyệt. */
export default function GroupMembers({
    group,
    onChange,
}: {
    group: CommunityGroup;
    onChange: (group: CommunityGroup) => void;
}) {
    const [members, setMembers] = useState<GroupMember[]>([]);
    const url = `/community/groups/${group.id}`;

    const load = useCallback(async () => {
        try {
            const res = await api.get(`${url}/members`);
            setMembers(res.data.data);
        } catch {
            // api đã hiện thông báo lỗi.
        }
    }, [url]);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- setState chạy sau khi API trả lời
        void load();
    }, [load, group.membersCount]);

    const change = async (action: "post" | "delete", userId: number) => {
        try {
            await api[action](`${url}/members/${userId}`);
            await load();
            onChange((await api.get(url)).data.data);
        } catch {
            // api đã hiện thông báo lỗi.
        }
    };

    const pending = members.filter((member) => member.status === "PENDING");
    const joined = members.filter((member) => member.status === "MEMBER");
    const linkClass = "shrink-0 cursor-pointer text-xs font-semibold hover:underline";
    return (
        <aside className="space-y-4">
            {pending.length > 0 && (
                <Panel title={`Chờ duyệt (${pending.length})`}>
                    {pending.map((member) => (
                        <MemberRow
                            key={member.id}
                            member={member}
                            action={
                                <>
                                    <button
                                        type="button"
                                        onClick={() => change("post", member.id)}
                                        className={`${linkClass} text-indigo-600 dark:text-indigo-400`}
                                    >
                                        Duyệt
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => change("delete", member.id)}
                                        className={`${linkClass} text-rose-500`}
                                    >
                                        Từ chối
                                    </button>
                                </>
                            }
                        />
                    ))}
                </Panel>
            )}
            <Panel title={`Thành viên (${joined.length})`}>
                <div className="max-h-[480px] overflow-y-auto">
                    {joined.map((member) => (
                        <MemberRow
                            key={member.id}
                            member={member}
                            note={member.isOwner ? "Chủ nhóm" : undefined}
                            action={
                                group.canManage &&
                                !member.isOwner && (
                                    <button
                                        type="button"
                                        onClick={() =>
                                            window.confirm(`Xóa ${member.name} khỏi nhóm?`) &&
                                            change("delete", member.id)
                                        }
                                        className={`${linkClass} text-rose-500`}
                                    >
                                        Xóa
                                    </button>
                                )
                            }
                        />
                    ))}
                </div>
            </Panel>
        </aside>
    );
}
