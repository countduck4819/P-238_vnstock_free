"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Lock, MessagesSquare, Pencil, Trash2 } from "lucide-react";
import { toast } from "react-toastify";
import { useAuth } from "@/auth/AuthProvider";
import PostComposer from "@/share/components/community/PostComposer";
import PostFeed from "@/share/components/community/PostFeed";
import { CommunityGroup, groupChatPath } from "@/share/components/community/types";
import { useServerEvent } from "@/share/realtime/RealtimeProvider";
import { ServerEvent } from "@/share/realtime/socket";
import { useRequireLogin } from "@/share/components/community/useRequireLogin";
import { EmptyState, Panel, primaryButtonClass } from "@/share/components/market/Panel";
import { api } from "@/utils/axiosInstance";
import CommunityColumns from "../../components/CommunityColumns";
import GroupFormDialog from "../../components/GroupFormDialog";
import GroupMembers from "../../components/GroupMembers";

const plainButtonClass =
    "h-9 cursor-pointer rounded-lg bg-slate-100 px-4 text-sm font-semibold dark:bg-slate-800";
const iconButtonClass =
    "cursor-pointer rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800";

export default function GroupPage() {
    const { id } = useParams<{ id: string }>();
    const { user } = useAuth();
    const [group, setGroup] = useState<CommunityGroup | null>(null);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        let active = true;
        api.get(`/community/groups/${id}`)
            .then((res) => active && setGroup(res.data.data))
            .catch(() => active && setFailed(true));
        return () => {
            active = false;
        };
    }, [id, user?.id]);

    // Được duyệt, đổi vai trò hay bị mời ra khi đang mở trang.
    useServerEvent<{ groupId: number }>(ServerEvent.GROUP_CHANGED, ({ groupId }) => {
        if (groupId !== Number(id)) return;
        api.get(`/community/groups/${id}`)
            .then((res) => setGroup(res.data.data))
            .catch(() => setGroup(null));
    });

    if (!group) {
        return (
            <CommunityColumns>
                <Panel>
                    <EmptyState>{failed ? "Hội nhóm không tồn tại." : "Đang tải..."}</EmptyState>
                </Panel>
            </CommunityColumns>
        );
    }

    const isMember = group.membership === "MEMBER";
    const canRead = !group.isPrivate || isMember || group.canModerate;
    return (
        <CommunityColumns
            aside={canRead ? <GroupMembers group={group} onChange={setGroup} /> : undefined}
        >
            <GroupHeader group={group} onChange={setGroup} />
            {isMember && <PostComposer groupId={group.id} />}
            {canRead ? (
                <PostFeed
                    params={{ groupId: group.id }}
                    emptyText="Nhóm chưa có bài nào."
                    canModerate={group.canModerate}
                />
            ) : (
                <Panel>
                    <EmptyState>Đây là nhóm kín. Tham gia nhóm để xem bài và thành viên.</EmptyState>
                </Panel>
            )}
        </CommunityColumns>
    );
}

function joinLabel(group: CommunityGroup) {
    if (group.membership === "MEMBER") return "Rời nhóm";
    if (group.membership === "PENDING") return "Hủy yêu cầu";
    if (group.membership === "INVITED") return "Nhận lời mời";
    return group.isPrivate ? "Xin tham gia" : "Tham gia";
}

function GroupHeader({
    group,
    onChange,
}: {
    group: CommunityGroup;
    onChange: (group: CommunityGroup) => void;
}) {
    const router = useRouter();
    const requireLogin = useRequireLogin();
    const { user } = useAuth();
    const [saving, setSaving] = useState(false);
    const url = `/community/groups/${group.id}`;
    // Chủ nhóm phải chuyển quyền trước khi rời; người bị cấm không xin vào được.
    const canToggle =
        group.membership !== "BANNED" && (!user || group.owner?.id !== user.id);

    const toggleMembership = async () => {
        if (!requireLogin()) return;
        if (group.membership === "MEMBER" && !window.confirm("Rời hội nhóm này?")) return;
        setSaving(true);
        try {
            const leaves = group.membership === "MEMBER" || group.membership === "PENDING";
            const res = leaves
                ? await api.delete(`${url}/join`)
                : await api.post(`${url}/join`);
            onChange(res.data.data);
        } catch {
            // api đã hiện thông báo lỗi.
        } finally {
            setSaving(false);
        }
    };

    const decline = async () => {
        setSaving(true);
        try {
            onChange((await api.delete(`${url}/join`)).data.data);
        } catch {
            // api đã hiện thông báo lỗi.
        } finally {
            setSaving(false);
        }
    };

    const remove = async () => {
        if (!window.confirm(`Xóa nhóm "${group.name}"? Các bài trong nhóm sẽ không xem được nữa.`)) return;
        try {
            await api.delete(url);
            toast.success("Đã xóa hội nhóm");
            router.replace("/cong-dong/hoi-nhom");
        } catch {
            // api đã hiện thông báo lỗi.
        }
    };

    return (
        <Panel className="p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                    <h1 className="flex items-center gap-2 text-xl font-bold wrap-anywhere">
                        {group.name}
                        {group.isPrivate && <Lock size={16} aria-label="Nhóm kín" className="text-slate-400" />}
                    </h1>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        {group.isPrivate ? "Nhóm kín" : "Nhóm mở"}, {group.membersCount} thành viên
                        {group.owner && `, chủ nhóm ${group.owner.name}`}
                    </p>
                </div>
                <div className="flex flex-wrap gap-2">
                    {group.canManage && (
                        <>
                            <GroupFormDialog group={group} onSaved={onChange}>
                                <button type="button" aria-label="Sửa nhóm" className={iconButtonClass}>
                                    <Pencil size={16} />
                                </button>
                            </GroupFormDialog>
                            <button
                                type="button"
                                aria-label="Xóa nhóm"
                                onClick={remove}
                                className={`${iconButtonClass} hover:text-rose-500`}
                            >
                                <Trash2 size={16} />
                            </button>
                        </>
                    )}
                    {group.membership === "MEMBER" && (
                        <Link href={groupChatPath(group.id)} className={primaryButtonClass}>
                            <MessagesSquare size={16} /> Trò chuyện
                        </Link>
                    )}
                    {group.membership === "INVITED" && (
                        <button type="button" disabled={saving} onClick={decline} className={plainButtonClass}>
                            Từ chối
                        </button>
                    )}
                    {canToggle && (
                        <button
                            type="button"
                            disabled={saving}
                            onClick={toggleMembership}
                            className={
                                group.membership === "MEMBER" || group.membership === "PENDING"
                                    ? plainButtonClass
                                    : primaryButtonClass
                            }
                        >
                            {joinLabel(group)}
                        </button>
                    )}
                </div>
            </div>
            {group.description && (
                <p className="mt-3 whitespace-pre-line text-sm wrap-anywhere">{group.description}</p>
            )}
        </Panel>
    );
}
