"use client";

import { ReactNode, useCallback, useEffect, useState } from "react";
import { MoreVertical } from "lucide-react";
import { toast } from "react-toastify";
import { useAuth } from "@/auth/AuthProvider";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import MemberRow from "@/share/components/community/MemberRow";
import type { CommunityGroup, GroupMembership, Member } from "@/share/components/community/types";
import { Panel } from "@/share/components/market/Panel";
import { api } from "@/utils/axiosInstance";
import InviteMemberDialog from "./InviteMemberDialog";

interface GroupMember extends Member {
    status: GroupMembership;
    groupRole: "OWNER" | "MODERATOR" | "MEMBER" | null;
    mutedUntil: string | null;
}

const ROLE_LABEL = { OWNER: "Chủ nhóm", MODERATOR: "Quản trị nhóm", MEMBER: "Thành viên" };
const MUTE_OPTIONS = [
    { minutes: 60, label: "Cấm nhắn 1 giờ" },
    { minutes: 24 * 60, label: "Cấm nhắn 1 ngày" },
    { minutes: 7 * 24 * 60, label: "Cấm nhắn 7 ngày" },
];

const linkClass = "shrink-0 cursor-pointer text-xs font-semibold hover:underline";

/** Thành viên nhóm; quản trị nhóm thấy thêm yêu cầu, lời mời và danh sách cấm. */
export default function GroupMembers({
    group,
    onChange,
}: {
    group: CommunityGroup;
    onChange: (group: CommunityGroup) => void;
}) {
    const { user } = useAuth();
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
    }, [load, group.membersCount, group.canModerate]);

    const run = async (request: () => Promise<{ data: { message: string } }>, confirmText?: string) => {
        if (confirmText && !window.confirm(confirmText)) return;
        try {
            toast.success((await request()).data.message);
            await load();
            onChange((await api.get(url)).data.data);
        } catch {
            // api đã hiện thông báo lỗi.
        }
    };

    const remove = (member: GroupMember, confirmText?: string) =>
        run(() => api.delete(`${url}/members/${member.id}`), confirmText);
    const byStatus = (status: GroupMembership) => members.filter((member) => member.status === status);

    const pending = byStatus("PENDING");
    const invited = byStatus("INVITED");
    const banned = byStatus("BANNED");
    const joined = byStatus("MEMBER");

    const memberMenu = (member: GroupMember): ReactNode => {
        const canAct =
            member.id !== user?.id &&
            member.groupRole !== "OWNER" &&
            (group.canManage || (group.canModerate && member.groupRole === "MEMBER"));
        if (!canAct) return null;

        const update = (body: object) => run(() => api.put(`${url}/members/${member.id}`, body));
        const isModerator = member.groupRole === "MODERATOR";
        return (
            <DropdownMenu>
                <DropdownMenuTrigger
                    aria-label={`Quản lý ${member.name}`}
                    className="cursor-pointer rounded-full p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                    <MoreVertical size={16} />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                    {group.canManage && (
                        <>
                            <DropdownMenuItem
                                onSelect={() => update({ role: isModerator ? "MEMBER" : "MODERATOR" })}
                            >
                                {isModerator ? "Bỏ quyền quản trị nhóm" : "Đặt làm quản trị nhóm"}
                            </DropdownMenuItem>
                            <DropdownMenuItem
                                onSelect={() =>
                                    run(
                                        () => api.post(`${url}/transfer`, { userId: member.id }),
                                        `Chuyển quyền chủ nhóm cho ${member.name}? Bạn sẽ thành quản trị nhóm.`,
                                    )
                                }
                            >
                                Chuyển quyền chủ nhóm
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                        </>
                    )}
                    {isMuted(member) ? (
                        <DropdownMenuItem onSelect={() => update({ muteMinutes: 0 })}>
                            Bỏ cấm nhắn
                        </DropdownMenuItem>
                    ) : (
                        MUTE_OPTIONS.map(({ minutes, label }) => (
                            <DropdownMenuItem key={minutes} onSelect={() => update({ muteMinutes: minutes })}>
                                {label}
                            </DropdownMenuItem>
                        ))
                    )}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                        variant="destructive"
                        onSelect={() => remove(member, `Mời ${member.name} ra khỏi nhóm?`)}
                    >
                        Mời ra khỏi nhóm
                    </DropdownMenuItem>
                    <DropdownMenuItem
                        variant="destructive"
                        onSelect={() =>
                            run(
                                () => api.post(`${url}/bans/${member.id}`),
                                `Cấm ${member.name}? Người này không vào lại nhóm được tới khi bạn bỏ cấm.`,
                            )
                        }
                    >
                        Cấm khỏi nhóm
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
        );
    };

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
                                        onClick={() => run(() => api.post(`${url}/members/${member.id}`))}
                                        className={`${linkClass} text-indigo-600 dark:text-indigo-400`}
                                    >
                                        Duyệt
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => remove(member)}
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

            <Panel
                title={`Thành viên (${group.membersCount})`}
                action={
                    group.canModerate && <InviteMemberDialog groupId={group.id} onInvited={() => void load()} />
                }
            >
                <div className="max-h-[480px] overflow-y-auto">
                    {joined.map((member) => (
                        <MemberRow
                            key={member.id}
                            member={member}
                            note={
                                isMuted(member)
                                    ? `Cấm nhắn tới ${new Date(member.mutedUntil!).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" })}`
                                    : ROLE_LABEL[member.groupRole ?? "MEMBER"]
                            }
                            action={memberMenu(member)}
                        />
                    ))}
                </div>
            </Panel>

            {invited.length > 0 && (
                <Panel title={`Đã mời (${invited.length})`}>
                    {invited.map((member) => (
                        <MemberRow
                            key={member.id}
                            member={member}
                            action={
                                <button
                                    type="button"
                                    onClick={() => remove(member)}
                                    className={`${linkClass} text-rose-500`}
                                >
                                    Hủy lời mời
                                </button>
                            }
                        />
                    ))}
                </Panel>
            )}
            {banned.length > 0 && (
                <Panel title={`Bị cấm (${banned.length})`}>
                    {banned.map((member) => (
                        <MemberRow
                            key={member.id}
                            member={member}
                            action={
                                <button
                                    type="button"
                                    onClick={() => remove(member)}
                                    className={`${linkClass} text-indigo-600 dark:text-indigo-400`}
                                >
                                    Bỏ cấm
                                </button>
                            }
                        />
                    ))}
                </Panel>
            )}
        </aside>
    );
}

const isMuted = (member: GroupMember) =>
    !!member.mutedUntil && new Date(member.mutedUntil) > new Date();
