"use client";

import { useEffect, useState } from "react";
import { UserPlus } from "lucide-react";
import { toast } from "react-toastify";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog";
import MemberRow from "@/share/components/community/MemberRow";
import { fieldClass } from "@/share/components/market/Panel";
import { searchMembers } from "@/store/community-chat/community-chat.api";
import type { ChatMember } from "@/store/community-chat/community-chat.reducer";
import { api } from "@/utils/axiosInstance";

export default function InviteMemberDialog({
    groupId,
    onInvited,
}: {
    groupId: number;
    onInvited: () => void;
}) {
    const [open, setOpen] = useState(false);
    const [keyword, setKeyword] = useState("");
    const [members, setMembers] = useState<ChatMember[]>([]);
    const [invitedIds, setInvitedIds] = useState<number[]>([]);

    useEffect(() => {
        if (!open) return;
        let active = true;
        const timer = setTimeout(() => {
            searchMembers(keyword.trim())
                .then((result) => active && setMembers(result))
                .catch(() => {});
        }, 300);
        return () => {
            active = false;
            clearTimeout(timer);
        };
    }, [open, keyword]);

    const invite = async (memberId: number) => {
        try {
            const res = await api.post(`/community/groups/${groupId}/invites/${memberId}`);
            toast.success(res.data.message);
            setInvitedIds((prev) => [...prev, memberId]);
            onInvited();
        } catch {
            // api đã hiện thông báo lỗi.
        }
    };

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <button
                    type="button"
                    className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                >
                    <UserPlus size={14} /> Mời
                </button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>Mời vào nhóm</DialogTitle>
                    <DialogDescription>Người được mời cần nhận lời mới vào nhóm.</DialogDescription>
                </DialogHeader>
                <input
                    type="search"
                    value={keyword}
                    maxLength={100}
                    aria-label="Tìm người để mời"
                    placeholder="Tìm theo tên"
                    onChange={(event) => setKeyword(event.target.value)}
                    className={fieldClass}
                />
                <div className="-mx-4 max-h-80 overflow-y-auto">
                    {members.map((member) => (
                        <MemberRow
                            key={member.id}
                            member={member}
                            action={
                                <button
                                    type="button"
                                    disabled={invitedIds.includes(member.id)}
                                    onClick={() => invite(member.id)}
                                    className="shrink-0 cursor-pointer text-xs font-semibold text-indigo-600 hover:underline disabled:cursor-default disabled:text-slate-400 disabled:no-underline dark:text-indigo-400"
                                >
                                    {invitedIds.includes(member.id) ? "Đã mời" : "Mời"}
                                </button>
                            }
                        />
                    ))}
                </div>
            </DialogContent>
        </Dialog>
    );
}
