"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { useAuth } from "@/auth/AuthProvider";
import { CommunityGroup, groupPath } from "@/share/components/community/types";
import { fieldClass, primaryButtonClass } from "@/share/components/market/Panel";
import { api } from "@/utils/axiosInstance";
import CommunityColumns from "../components/CommunityColumns";
import GroupFormDialog from "../components/GroupFormDialog";
import GroupList from "../components/GroupList";

export default function GroupsPage() {
    const router = useRouter();
    const { user } = useAuth();
    const [keyword, setKeyword] = useState("");
    const [mineOnly, setMineOnly] = useState(false);
    const [groups, setGroups] = useState<CommunityGroup[] | null>(null);
    const memberId = mineOnly ? user?.id : undefined;

    useEffect(() => {
        const controller = new AbortController();
        // Chờ người dùng gõ xong rồi mới gọi API.
        const timer = setTimeout(() => {
            api.get("/community/groups", {
                params: { keyword: keyword.trim() || undefined, memberId, limit: 50 },
                signal: controller.signal,
            })
                .then((res) => setGroups(res.data.data.groups))
                .catch(() => {
                    if (!controller.signal.aborted) setGroups((prev) => prev ?? []);
                });
        }, 250);
        return () => {
            clearTimeout(timer);
            controller.abort();
        };
    }, [keyword, memberId, user?.id]);

    return (
        <CommunityColumns>
            <div className="flex flex-wrap items-center gap-3">
                <input
                    type="search"
                    value={keyword}
                    maxLength={100}
                    placeholder="Tìm hội nhóm"
                    aria-label="Tìm hội nhóm"
                    onChange={(event) => setKeyword(event.target.value)}
                    className={`${fieldClass} min-w-40 flex-1`}
                />
                {user && (
                    <>
                        <label className="flex cursor-pointer items-center gap-2 text-sm">
                            <input
                                type="checkbox"
                                checked={mineOnly}
                                onChange={(event) => setMineOnly(event.target.checked)}
                                className="size-4 accent-indigo-600"
                            />
                            Nhóm của tôi
                        </label>
                        <GroupFormDialog onSaved={(group) => router.push(groupPath(group.id))}>
                            <button type="button" className={primaryButtonClass}>
                                <Plus size={16} /> Tạo nhóm
                            </button>
                        </GroupFormDialog>
                    </>
                )}
            </div>
            <GroupList groups={groups} emptyText="Không có hội nhóm nào." />
        </CommunityColumns>
    );
}
