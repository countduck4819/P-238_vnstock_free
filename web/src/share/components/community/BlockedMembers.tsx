"use client";

import { useEffect, useState } from "react";
import { api } from "@/utils/axiosInstance";
import MemberRow from "./MemberRow";
import type { Member } from "./types";

/** Danh sách đã chặn; bài của họ bị ẩn nên đây là nơi tìm lại để bỏ chặn. */
export default function BlockedMembers() {
    const [members, setMembers] = useState<Member[] | null>(null);

    useEffect(() => {
        let active = true;
        api.get("/community/blocked-members")
            .then((res) => active && setMembers(res.data.data))
            .catch(() => active && setMembers([]));
        return () => {
            active = false;
        };
    }, []);

    const unblock = async (memberId: number) => {
        try {
            await api.delete(`/community/members/${memberId}/block`);
            setMembers((prev) => prev?.filter((member) => member.id !== memberId) ?? null);
        } catch {
            // api đã hiện thông báo lỗi.
        }
    };

    if (!members?.length) {
        return (
            <p className="text-sm text-slate-500 dark:text-slate-400">
                {members ? "Bạn chưa chặn ai." : "Đang tải..."}
            </p>
        );
    }
    return (
        <div className="rounded-2xl bg-slate-50 py-1 dark:bg-slate-800/50">
            {members.map((member) => (
                <MemberRow
                    key={member.id}
                    member={member}
                    action={
                        <button
                            type="button"
                            onClick={() => unblock(member.id)}
                            className="shrink-0 cursor-pointer text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                        >
                            Bỏ chặn
                        </button>
                    }
                />
            ))}
        </div>
    );
}
