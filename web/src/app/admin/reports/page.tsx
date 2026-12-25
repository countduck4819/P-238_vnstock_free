"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "react-toastify";
import { postPath } from "@/share/components/community/types";
import { api } from "@/utils/axiosInstance";

interface Report {
    id: number;
    postId: number;
    commentId: number | null;
    reason: string;
    createdAt: string;
    authorName: string | null;
    content: string | null;
}

export default function AdminReportsPage() {
    const [reports, setReports] = useState<Report[] | null>(null);

    const load = useCallback(async () => {
        try {
            const res = await api.get("/community/reports");
            setReports(res.data.data);
        } catch {
            setReports((prev) => prev ?? []);
        }
    }, []);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- setState chạy sau khi API trả lời
        void load();
    }, [load]);

    const resolve = async (report: Report, remove: boolean) => {
        if (remove && !window.confirm("Gỡ nội dung này khỏi cộng đồng?")) return;
        try {
            const res = await api.post(`/community/reports/${report.id}/resolve`, { remove });
            toast.success(res.data.message);
            await load();
        } catch {
            // api đã hiện thông báo lỗi.
        }
    };

    return (
        <div className="h-full w-full p-6">
            <h2 className="mb-8 bg-gradient-to-r from-[#6A5AF9] to-[#FF5EDF] bg-clip-text text-[1.5rem] font-semibold tracking-tight text-transparent md:text-3xl">
                Báo cáo vi phạm
            </h2>
            {!reports?.length && (
                <p className="text-gray-400">
                    {reports ? "Không có báo cáo nào chờ xử lý." : "Đang tải..."}
                </p>
            )}
            <ul className="space-y-3">
                {reports?.map((report) => (
                    <li key={report.id} className="rounded-xl border border-purple-900/40 bg-white/5 p-4 text-sm">
                        <p className="font-semibold text-rose-300">{report.reason}</p>
                        <p className="mt-1 text-xs text-gray-400">
                            {report.commentId ? "Bình luận" : "Bài viết"} của {report.authorName ?? "(không rõ)"},
                            báo cáo lúc {new Date(report.createdAt).toLocaleString("vi-VN")}
                        </p>
                        <p className="mt-2 whitespace-pre-line wrap-anywhere text-gray-200">
                            {report.content ?? "Nội dung đã bị xóa."}
                        </p>
                        <div className="mt-3 flex gap-4 font-semibold">
                            <Link href={postPath(String(report.postId))} className="text-indigo-300 hover:underline">
                                Xem bài
                            </Link>
                            {report.content !== null && (
                                <button
                                    type="button"
                                    onClick={() => resolve(report, true)}
                                    className="cursor-pointer text-rose-400 hover:underline"
                                >
                                    Gỡ nội dung
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={() => resolve(report, false)}
                                className="cursor-pointer text-gray-300 hover:underline"
                            >
                                Bỏ qua
                            </button>
                        </div>
                    </li>
                ))}
            </ul>
        </div>
    );
}
