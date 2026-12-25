"use client";

import { FormEvent, useState } from "react";
import { Pencil } from "lucide-react";
import { toast } from "react-toastify";
import { useAuth, User } from "@/auth/AuthProvider";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog";
import { fieldClass, primaryButtonClass } from "@/share/components/market/Panel";
import { UploadFileClient } from "@/share/components/UploadFileClient";
import { Gender } from "@/store/users/user.reducer";
import { api } from "@/utils/axiosInstance";

export default function EditProfileDialog({ user }: { user: User }) {
    const [open, setOpen] = useState(false);
    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <button type="button" className={primaryButtonClass}>
                    <Pencil size={14} /> Chỉnh sửa
                </button>
            </DialogTrigger>
            <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>Chỉnh sửa hồ sơ</DialogTitle>
                    <DialogDescription>Email dùng để đăng nhập nên không đổi được ở đây.</DialogDescription>
                </DialogHeader>
                <ProfileForm user={user} onSaved={() => setOpen(false)} />
            </DialogContent>
        </Dialog>
    );
}

function ProfileForm({ user, onSaved }: { user: User; onSaved: () => void }) {
    const { refetchUser } = useAuth();
    const [form, setForm] = useState({
        username: user.username,
        fullName: user.fullName ?? "",
        bio: user.bio ?? "",
        address: user.address ?? "",
        gender: user.gender ?? "",
        avatar: user.avatar ?? "",
    });
    const [saving, setSaving] = useState(false);
    const update = (key: keyof typeof form, value: string) =>
        setForm((prev) => ({ ...prev, [key]: value }));

    const submit = async (event: FormEvent) => {
        event.preventDefault();
        setSaving(true);
        try {
            const { gender, avatar, ...rest } = form;
            await api.put("/auth/profile", {
                ...rest,
                gender: gender || undefined,
                // Chỉ gửi khi vừa đổi ảnh; ảnh cũ có thể là URL http.
                avatar: avatar !== (user.avatar ?? "") ? avatar : undefined,
            });
            toast.success("Đã cập nhật hồ sơ");
            await refetchUser();
            onSaved();
        } catch {
            // api đã hiện thông báo lỗi.
        } finally {
            setSaving(false);
        }
    };

    return (
        <form onSubmit={submit} className="space-y-3 text-sm">
            <UploadFileClient
                name="avatar"
                label="Ảnh đại diện"
                value={form.avatar}
                onUploadComplete={(url) => update("avatar", url)}
            />
            <label className="block space-y-1">
                <span>Tên đăng nhập</span>
                <input
                    required
                    minLength={3}
                    maxLength={50}
                    value={form.username}
                    onChange={(event) => update("username", event.target.value)}
                    className={fieldClass}
                />
            </label>
            <label className="block space-y-1">
                <span>Họ và tên</span>
                <input
                    maxLength={100}
                    value={form.fullName}
                    onChange={(event) => update("fullName", event.target.value)}
                    className={fieldClass}
                />
            </label>
            <label className="block space-y-1">
                <span>Giới thiệu (hiện ở trang thành viên)</span>
                <textarea
                    rows={3}
                    maxLength={300}
                    value={form.bio}
                    onChange={(event) => update("bio", event.target.value)}
                    className={`${fieldClass} h-auto py-2`}
                />
            </label>
            <label className="block space-y-1">
                <span>Địa chỉ</span>
                <input
                    maxLength={500}
                    value={form.address}
                    onChange={(event) => update("address", event.target.value)}
                    className={fieldClass}
                />
            </label>
            <label className="block space-y-1">
                <span>Giới tính</span>
                <select
                    value={form.gender}
                    onChange={(event) => update("gender", event.target.value)}
                    className={fieldClass}
                >
                    <option value="" disabled>
                        Chưa chọn
                    </option>
                    <option value={Gender.MALE}>Nam</option>
                    <option value={Gender.FEMALE}>Nữ</option>
                    <option value={Gender.OTHER}>Khác</option>
                </select>
            </label>
            <button type="submit" disabled={saving} className={`${primaryButtonClass} w-full`}>
                {saving ? "Đang lưu..." : "Lưu thay đổi"}
            </button>
        </form>
    );
}
