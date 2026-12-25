import { AsyncThunk, createAsyncThunk } from "@reduxjs/toolkit";
import { api } from "@/utils/axiosInstance";
import type { CommentItem, CommunityPost, PostKind, Stance } from "./community.reducer";

const prefix = "/community";
const FEED_PAGE_SIZE = 20;

export interface FeedParams {
    feed?: "latest" | "popular" | "following" | "watchlist" | "saved";
    kind?: PostKind;
    symbol?: string;
    keyword?: string;
    authorId?: number;
    groupId?: number;
}

/** Bảng tin nổi bật xếp theo điểm nên phân trang bằng số trang, còn lại bằng bài cuối. */
export const nextFeedPage = (params: FeedParams, posts: CommunityPost[], page: number) => ({
    params,
    page: page + 1,
    beforeId: params.feed === "popular" ? undefined : posts.at(-1)?.id,
});

/** Tác giả là tài khoản đang đăng nhập: API đọc từ access token. */
export interface PostPayload {
    kind?: PostKind;
    groupId?: number;
    title?: string;
    content: string;
    symbol?: string;
    stance?: Stance;
    targetPrice?: number;
    stopLossPrice?: number;
    imageUrl?: string;
}

export interface CommentRemoval {
    postId: string;
    commentId: string;
    commentsCount: number;
}

/** Thunk gọi API cộng đồng, trả `data` trong phong bì hoặc thông báo lỗi. */
function communityThunk<Result, Arg>(
    name: string,
    fallback: string,
    request: (arg: Arg) => Promise<{ data: { data: Result } }>,
): AsyncThunk<Result, Arg, { rejectValue: string }> {
    return createAsyncThunk<Result, Arg, { rejectValue: string }>(
        `${prefix}/${name}`,
        async (arg, { rejectWithValue }) => {
            try {
                return (await request(arg)).data.data;
            } catch (err) {
                return rejectWithValue(typeof err === "string" ? err : fallback);
            }
        },
    );
}

export const fetchFeed = communityThunk<
    { posts: CommunityPost[]; hasMore: boolean },
    { params: FeedParams; page: number; beforeId?: string }
>("feed", "Không thể tải bài viết", ({ params, page, beforeId }) =>
    api.get(`${prefix}/posts`, { params: { ...params, page, beforeId, limit: FEED_PAGE_SIZE } }),
);

export const fetchPost = communityThunk<CommunityPost, string>(
    "post",
    "Không thể tải bài viết",
    (postId) => api.get(`${prefix}/posts/${postId}`),
);

export const createPost = communityThunk<CommunityPost, PostPayload>(
    "create",
    "Không thể đăng bài viết",
    (body) => api.post(`${prefix}/posts`, body),
);

export const updatePost = communityThunk<CommunityPost, { postId: string; body: PostPayload }>(
    "update",
    "Không thể sửa bài viết",
    ({ postId, body }) => api.put(`${prefix}/posts/${postId}`, body),
);

export const deletePost = communityThunk<null, string>(
    "delete",
    "Không thể xóa bài viết",
    (postId) => api.delete(`${prefix}/posts/${postId}`),
);

export const togglePostLike = communityThunk<{ isLiked: boolean; likesCount: number }, string>(
    "like",
    "Không thể thích bài viết",
    (postId) => api.post(`${prefix}/posts/${postId}/like`),
);

export const togglePostSave = communityThunk<{ isSaved: boolean }, string>(
    "save",
    "Không thể lưu bài viết",
    (postId) => api.post(`${prefix}/posts/${postId}/save`),
);

export const fetchComments = communityThunk<CommentItem[], string>(
    "comments",
    "Không thể tải bình luận",
    (postId) => api.get(`${prefix}/posts/${postId}/comments`),
);

export const addComment = communityThunk<
    CommentItem & { commentsCount: number },
    { postId: string; content: string; parentId?: string }
>("addComment", "Không thể gửi bình luận", ({ postId, content, parentId }) =>
    api.post(`${prefix}/posts/${postId}/comments`, {
        content,
        parentId: parentId ? Number(parentId) : undefined,
    }),
);

export const toggleCommentLike = communityThunk<
    { isLiked: boolean; likesCount: number },
    { postId: string; commentId: string }
>("likeComment", "Không thể thích bình luận", ({ commentId }) =>
    api.post(`${prefix}/comments/${commentId}/like`),
);

export const deleteComment = communityThunk<CommentRemoval, string>(
    "deleteComment",
    "Không thể xóa bình luận",
    (commentId) => api.delete(`${prefix}/comments/${commentId}`),
);
