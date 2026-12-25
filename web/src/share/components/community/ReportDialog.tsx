"use client";

import { FormEvent, useState } from "react";
import { toast } from "react-toastify";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { fieldClass, primaryButtonClass } from "@/share/components/market/Panel";
import { api } from "@/utils/axiosInstance";

const REASONS = [
    "Spam, quảng cáo",
    "Lừa đảo, lôi kéo đầu tư",
    "Thông tin sai sự thật",
    "Xúc phạm, quấy rối",
    "Lý do khác",
];

export default function ReportDialog({
    postId,
    commentId,
    onClose,
}: {
    postId: string;
    commentId?: string;
    onClose: () => void;
}) {
    const [reason, setReason] = useState(REASONS[0]);
    const [detail, setDetail] = useState("");
    const [sending, setSending] = useState(false);

    const submit = async (event: FormEvent) => {
        event.preventDefault();
        setSending(true);
        try {
            const res = await api.post("/community/reports", {
                postId: Number(postId),
                commentId: commentId ? Number(commentId) : undefined,
                reason: detail.trim() ? `${reason}: ${detail.trim()}` : reason,
            });
            toast.success(res.data.message);
            onClose();
        } catch {
            setSending(false);
        }
    };

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>Báo cáo vi phạm</DialogTitle>
                    <DialogDescription>Quản trị viên sẽ xem xét nội dung này.</DialogDescription>
                </DialogHeader>
                <form onSubmit={submit} className="space-y-3 text-sm">
                    <select
                        aria-label="Lý do"
                        value={reason}
                        onChange={(event) => setReason(event.target.value)}
                        className={fieldClass}
                    >
                        {REASONS.map((item) => (
                            <option key={item}>{item}</option>
                        ))}
                    </select>
                    <textarea
                        rows={3}
                        maxLength={400}
                        value={detail}
                        aria-label="Mô tả thêm"
                        placeholder="Mô tả thêm (không bắt buộc)"
                        onChange={(event) => setDetail(event.target.value)}
                        className={`${fieldClass} h-auto py-2`}
                    />
                    <button type="submit" disabled={sending} className={`${primaryButtonClass} w-full`}>
                        Gửi báo cáo
                    </button>
                </form>
            </DialogContent>
        </Dialog>
    );
}
