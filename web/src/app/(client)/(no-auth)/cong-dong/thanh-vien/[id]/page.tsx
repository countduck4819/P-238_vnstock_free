"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Ban, MessageCircle, Settings } from "lucide-react";
import { useAuth } from "@/auth/AuthProvider";
import { cn } from "@/lib/utils";
import FollowButton from "@/share/components/community/FollowButton";
import MemberRow from "@/share/components/community/MemberRow";
import PostFeed from "@/share/components/community/PostFeed";
import type { CommunityGroup, Member, MemberProfile } from "@/share/components/community/types";
import { useRequireLogin } from "@/share/components/community/useRequireLogin";
import { EmptyState, Panel } from "@/share/components/market/Panel";
import UserAvatar from "@/share/components/UserAvatar";
import { api } from "@/utils/axiosInstance";
import CommunityColumns from "../../components/CommunityColumns";
import GroupList from "../../components/GroupList";

type Tab = keyof MemberProfile["stats"];

const TABS: { key: Tab; label: string }[] = [
    { key: "posts", label: "bài viết" },
    { key: "following", label: "đang theo" },
    { key: "followers", label: "người theo" },
    { key: "groups", label: "hội nhóm" },
];
const FOLLOW_PAGE_SIZE = 50;

export default function MemberPage() {
    const { id } = useParams<{ id: string }>();
    const { user } = useAuth();
    const [profile, setProfile] = useState<MemberProfile | null>(null);
    const [failed, setFailed] = useState(false);
    const [tab, setTab] = useState<Tab>("posts");

    useEffect(() => {
        let active = true;
        api.get(`/community/members/${id}`)
            .then((res) => active && setProfile(res.data.data))
            .catch(() => active && setFailed(true));
        return () => {
            active = false;
        };
    }, [id, user?.id]);

    if (!profile) {
        return (
            <CommunityColumns>
                <Panel>
                    <EmptyState>{failed ? "Thành viên không tồn tại." : "Đang tải..."}</EmptyState>
                </Panel>
            </CommunityColumns>
        );
    }

    return (
        <CommunityColumns>
            <Panel className="p-5">
                <div className="flex flex-wrap items-start gap-4">
                    <div className="relative">
                        <UserAvatar src={profile.avatar} name={profile.name} size={72} />
                        {profile.online && (
                            <span
                                title="Đang trực tuyến"
                                className="absolute bottom-1 right-1 size-3.5 rounded-full border-2 border-white bg-emerald-500 dark:border-slate-900"
                            />
                        )}
                    </div>
                    <div className="min-w-0 flex-1">
                        <h1 className="text-xl font-bold wrap-anywhere">{profile.name}</h1>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            {profile.badge}, tham gia {new Date(profile.joinedAt).toLocaleDateString("vi-VN")}
                        </p>
                        {profile.bio && (
                            <p className="mt-2 whitespace-pre-line text-sm wrap-anywhere">{profile.bio}</p>
                        )}
                    </div>
                    <ProfileActions profile={profile} onChange={setProfile} />
                </div>
                <div className="mt-4 grid grid-cols-4 border-t border-slate-200/80 pt-3 dark:border-slate-800">
                    {TABS.map(({ key, label }) => (
                        <button
                            key={key}
                            type="button"
                            aria-pressed={tab === key}
                            onClick={() => setTab(key)}
                            className={cn(
                                "cursor-pointer rounded-lg py-1.5 text-center text-xs hover:bg-slate-100 sm:text-sm dark:hover:bg-slate-800",
                                tab === key && "text-indigo-600 dark:text-indigo-400",
                            )}
                        >
                            <b className="block text-base">{profile.stats[key]}</b>
                            {label}
                        </button>
                    ))}
                </div>
            </Panel>

            {tab === "posts" &&
                (profile.isBlocked ? (
                    <Panel>
                        <EmptyState>Bạn đã chặn thành viên này. Bỏ chặn để xem bài viết.</EmptyState>
                    </Panel>
                ) : (
                    <PostFeed params={{ authorId: profile.id }} emptyText="Chưa có bài viết nào." />
                ))}
            {(tab === "following" || tab === "followers") && (
                <FollowList key={tab} memberId={profile.id} direction={tab} />
            )}
            {tab === "groups" && <JoinedGroups memberId={profile.id} />}
        </CommunityColumns>
    );
}

function ProfileActions({
    profile,
    onChange,
}: {
    profile: MemberProfile;
    onChange: (profile: MemberProfile) => void;
}) {
    const requireLogin = useRequireLogin();
    const { user } = useAuth();
    const buttonClass =
        "inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700";

    if (user?.id === profile.id) {
        return (
            <Link href="/profile" className={buttonClass}>
                <Settings size={14} /> Sửa hồ sơ
            </Link>
        );
    }

    const toggleBlock = async () => {
        if (!requireLogin()) return;
        const warning = `Chặn ${profile.name}? Hai bên sẽ không thấy bài và không nhắn tin được cho nhau.`;
        if (!profile.isBlocked && !window.confirm(warning)) return;
        try {
            const url = `/community/members/${profile.id}`;
            if (profile.isBlocked) await api.delete(`${url}/block`);
            else await api.post(`${url}/block`);
            onChange((await api.get(url)).data.data);
        } catch {
            // api đã hiện thông báo lỗi.
        }
    };

    const setFollowing = (isFollowing: boolean) =>
        onChange({
            ...profile,
            isFollowing,
            stats: {
                ...profile.stats,
                followers: profile.stats.followers + (isFollowing ? 1 : -1),
            },
        });

    return (
        <div className="flex flex-wrap gap-2">
            {!profile.isBlocked && (
                <>
                    <FollowButton
                        memberId={profile.id}
                        isFollowing={profile.isFollowing}
                        onChange={setFollowing}
                    />
                    <Link href={`/cong-dong/tin-nhan?userId=${profile.id}`} className={buttonClass}>
                        <MessageCircle size={14} /> Nhắn tin
                    </Link>
                </>
            )}
            <button type="button" onClick={toggleBlock} className={buttonClass}>
                <Ban size={14} /> {profile.isBlocked ? "Bỏ chặn" : "Chặn"}
            </button>
        </div>
    );
}

function FollowList({
    memberId,
    direction,
}: {
    memberId: number;
    direction: "followers" | "following";
}) {
    const [members, setMembers] = useState<Member[] | null>(null);
    const [total, setTotal] = useState(0);
    const [page, setPage] = useState(1);

    useEffect(() => {
        let active = true;
        api.get(`/community/members/${memberId}/${direction}`, {
            params: { page, limit: FOLLOW_PAGE_SIZE },
        })
            .then((res) => {
                if (!active) return;
                setTotal(res.data.data.total);
                setMembers((prev) => (page === 1 ? [] : (prev ?? [])).concat(res.data.data.members));
            })
            .catch(() => active && setMembers((prev) => prev ?? []));
        return () => {
            active = false;
        };
    }, [memberId, direction, page]);

    return (
        <Panel>
            {!members?.length && <EmptyState>{members ? "Chưa có ai." : "Đang tải..."}</EmptyState>}
            {members?.map((member) => (
                <MemberRow key={member.id} member={member} />
            ))}
            {page * FOLLOW_PAGE_SIZE < total && (
                <button
                    type="button"
                    onClick={() => setPage(page + 1)}
                    className="w-full cursor-pointer py-3 text-sm font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                >
                    Xem thêm
                </button>
            )}
        </Panel>
    );
}

function JoinedGroups({ memberId }: { memberId: number }) {
    const [groups, setGroups] = useState<CommunityGroup[] | null>(null);

    useEffect(() => {
        let active = true;
        api.get("/community/groups", { params: { memberId, limit: 50 } })
            .then((res) => active && setGroups(res.data.data.groups))
            .catch(() => active && setGroups([]));
        return () => {
            active = false;
        };
    }, [memberId]);

    return <GroupList groups={groups} emptyText="Chưa tham gia hội nhóm nào." />;
}
