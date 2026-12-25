"use client";

import { FormEvent, useState } from "react";
import { Plus, X } from "lucide-react";
import { toast } from "react-toastify";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog";
import type { Poll } from "@/share/components/community/types";
import { fieldClass, primaryButtonClass } from "@/share/components/market/Panel";
import { api } from "@/utils/axiosInstance";

const MAX_OPTIONS = 6;

export default function CreatePollDialog({ onCreated }: { onCreated: (poll: Poll) => void }) {
    const [open, setOpen] = useState(false);
    const [question, setQuestion] = useState("");
    const [options, setOptions] = useState(["", ""]);
    const [days, setDays] = useState("7");
    const [saving, setSaving] = useState(false);

    const submit = async (event: FormEvent) => {
        event.preventDefault();
        setSaving(true);
        try {
            const res = await api.post("/community/polls", { question, options, days: Number(days) });
            toast.success("Đã tạo khảo sát");
            onCreated(res.data.data);
            setOpen(false);
            setQuestion("");
            setOptions(["", ""]);
        } catch {
            // api đã hiện thông báo lỗi.
        } finally {
            setSaving(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <button type="button" className={primaryButtonClass}>
                    <Plus size={16} /> Tạo khảo sát
                </button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>Tạo khảo sát</DialogTitle>
                    <DialogDescription>Mỗi người một phiếu. Không sửa được sau khi đăng.</DialogDescription>
                </DialogHeader>
                <form onSubmit={submit} className="space-y-3 text-sm">
                    <label className="block space-y-1">
                        <span>Câu hỏi</span>
                        <input
                            required
                            minLength={5}
                            maxLength={300}
                            value={question}
                            onChange={(event) => setQuestion(event.target.value)}
                            className={fieldClass}
                        />
                    </label>
                    {options.map((option, index) => (
                        <div key={index} className="flex gap-2">
                            <input
                                required
                                maxLength={100}
                                value={option}
                                aria-label={`Lựa chọn ${index + 1}`}
                                placeholder={`Lựa chọn ${index + 1}`}
                                onChange={(event) =>
                                    setOptions(options.map((item, i) => (i === index ? event.target.value : item)))
                                }
                                className={fieldClass}
                            />
                            {options.length > 2 && (
                                <button
                                    type="button"
                                    aria-label={`Bỏ lựa chọn ${index + 1}`}
                                    onClick={() => setOptions(options.filter((_, i) => i !== index))}
                                    className="cursor-pointer text-slate-400 hover:text-rose-500"
                                >
                                    <X size={16} />
                                </button>
                            )}
                        </div>
                    ))}
                    {options.length < MAX_OPTIONS && (
                        <button
                            type="button"
                            onClick={() => setOptions([...options, ""])}
                            className="cursor-pointer font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                        >
                            Thêm lựa chọn
                        </button>
                    )}
                    <label className="block space-y-1">
                        <span>Mở trong (ngày)</span>
                        <input
                            required
                            type="number"
                            min={1}
                            max={30}
                            value={days}
                            onChange={(event) => setDays(event.target.value)}
                            className={fieldClass}
                        />
                    </label>
                    <button type="submit" disabled={saving} className={`${primaryButtonClass} w-full`}>
                        {saving ? "Đang tạo..." : "Đăng khảo sát"}
                    </button>
                </form>
            </DialogContent>
        </Dialog>
    );
}
