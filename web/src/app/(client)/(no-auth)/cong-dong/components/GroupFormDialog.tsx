"use client";

import { FormEvent, ReactNode, useState } from "react";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog";
import type { CommunityGroup } from "@/share/components/community/types";
import { fieldClass, primaryButtonClass } from "@/share/components/market/Panel";
import { api } from "@/utils/axiosInstance";

/** Tạo hội nhóm, hoặc sửa khi truyền `group`. */
export default function GroupFormDialog({
    group,
    onSaved,
    children,
}: {
    group?: CommunityGroup;
    onSaved: (group: CommunityGroup) => void;
    children: ReactNode;
}) {
    const [open, setOpen] = useState(false);
    const [name, setName] = useState(group?.name ?? "");
    const [description, setDescription] = useState(group?.description ?? "");
    const [isPrivate, setIsPrivate] = useState(group?.isPrivate ?? false);
    const [onlyManagersChat, setOnlyManagersChat] = useState(group?.onlyManagersChat ?? false);
    const [saving, setSaving] = useState(false);

    const submit = async (event: FormEvent) => {
        event.preventDefault();
        setSaving(true);
        try {
            const body = { name, description, isPrivate, onlyManagersChat };
            const res = group
                ? await api.put(`/community/groups/${group.id}`, body)
                : await api.post("/community/groups", body);
            setOpen(false);
            onSaved(res.data.data);
        } catch {
            // api đã hiện thông báo lỗi.
        } finally {
            setSaving(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>{children}</DialogTrigger>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>{group ? "Sửa hội nhóm" : "Tạo hội nhóm"}</DialogTitle>
                    <DialogDescription>Nhóm có phòng chat riêng; bài trong nhóm chỉ hiện ở trang của nhóm.</DialogDescription>
                </DialogHeader>
                <form onSubmit={submit} className="space-y-3 text-sm">
                    <label className="block space-y-1">
                        <span>Tên nhóm</span>
                        <input
                            required
                            minLength={3}
                            maxLength={100}
                            value={name}
                            onChange={(event) => setName(event.target.value)}
                            className={fieldClass}
                        />
                    </label>
                    <label className="block space-y-1">
                        <span>Mô tả</span>
                        <textarea
                            rows={3}
                            maxLength={1000}
                            value={description}
                            onChange={(event) => setDescription(event.target.value)}
                            className={`${fieldClass} h-auto py-2`}
                        />
                    </label>
                    <label className="flex cursor-pointer items-start gap-2">
                        <input
                            type="checkbox"
                            checked={isPrivate}
                            onChange={(event) => setIsPrivate(event.target.checked)}
                            className="mt-0.5 size-4 accent-indigo-600"
                        />
                        <span>Nhóm kín: bạn duyệt từng thành viên, người ngoài không đọc được bài</span>
                    </label>
                    {group && (
                        <label className="flex cursor-pointer items-start gap-2">
                            <input
                                type="checkbox"
                                checked={onlyManagersChat}
                                onChange={(event) => setOnlyManagersChat(event.target.checked)}
                                className="mt-0.5 size-4 accent-indigo-600"
                            />
                            <span>Chỉ quản trị nhóm được nhắn trong phòng chat</span>
                        </label>
                    )}
                    <button type="submit" disabled={saving} className={`${primaryButtonClass} w-full`}>
                        {saving ? "Đang lưu..." : group ? "Lưu" : "Tạo nhóm"}
                    </button>
                </form>
            </DialogContent>
        </Dialog>
    );
}
