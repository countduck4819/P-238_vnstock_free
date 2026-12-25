"use client";

import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { useAuth } from "@/auth/AuthProvider";
import { useAppDispatch, useAppSelector } from "@/redux/hooks";
import PostCard from "@/share/components/community/PostCard";
import { EmptyState, Panel } from "@/share/components/market/Panel";
import { useWatch } from "@/share/realtime/RealtimeProvider";
import { fetchPost } from "@/store/community/community.api";
import CommunityColumns from "../../components/CommunityColumns";

export default function PostPage() {
    const { id } = useParams<{ id: string }>();
    const router = useRouter();
    const dispatch = useAppDispatch();
    const { user } = useAuth();
    const { posts, loading, error } = useAppSelector((state) => state.community);
    const post = posts.find((item) => item.id === id);

    useWatch({ postIds: [id] });

    useEffect(() => {
        dispatch(fetchPost(id));
    }, [dispatch, id, user?.id]);

    return (
        <CommunityColumns>
            {post ? (
                <PostCard post={post} detailed onDeleted={() => router.replace("/cong-dong")} />
            ) : (
                <Panel>
                    <EmptyState>
                        {loading ? "Đang tải..." : error || "Bài viết không tồn tại hoặc đã bị xóa."}
                    </EmptyState>
                </Panel>
            )}
        </CommunityColumns>
    );
}
