import { createSlice, PayloadAction } from "@reduxjs/toolkit";
import {
    addComment,
    CommentRemoval,
    createPost,
    deleteComment,
    deletePost,
    FeedParams,
    fetchComments,
    fetchFeed,
    fetchPost,
    toggleCommentLike,
    togglePostLike,
    togglePostSave,
    updatePost,
} from "./community.api";

export type PostKind = "DISCUSSION" | "ARTICLE";
/** BUY = Tích cực, SELL = Tiêu cực, còn lại không gắn nhãn. */
export type Stance = "BUY" | "SELL" | "HOLD" | "ANALYSIS";

export interface CommentItem {
    id: string;
    postId: string;
    parentId: string | null;
    userId: number | null;
    authorName: string;
    authorAvatar: string | null;
    content: string;
    likes: number;
    isLiked: boolean;
    createdAt: string;
}

export interface CommunityPost {
    id: string;
    kind: PostKind;
    userId: number | null;
    authorName: string;
    authorAvatar: string | null;
    authorBadge: string;
    groupId: number | null;
    groupName: string | null;
    title: string | null;
    content: string;
    symbols: string[];
    stance: Stance;
    targetPrice: number | null;
    stopLossPrice: number | null;
    imageUrl: string | null;
    likes: number;
    commentsCount: number;
    createdAt: string;
    editedAt: string | null;
    isLiked: boolean;
    isSaved: boolean;
}

/** Sự kiện realtime chỉ đủ thông tin để biết bài mới có thuộc bảng tin đang xem. */
export interface PostCreatedEvent {
    id: string;
    kind: PostKind;
    userId: number;
    symbols: string[];
}

interface CommunityState {
    /** Bảng tin (hoặc một bài viết) đang hiển thị. */
    posts: CommunityPost[];
    params: FeedParams | null;
    page: number;
    total: number;
    loading: boolean;
    error: string | null;
    /** Lần tải mới nhất; phản hồi của bảng tin cũ bị bỏ qua. */
    requestId: string | null;
    /** Bài mới của người khác, chờ người xem bấm để tải. */
    newPosts: string[];
    comments: Record<string, CommentItem[]>;
}

const initialState: CommunityState = {
    posts: [],
    params: null,
    page: 0,
    total: 0,
    loading: false,
    error: null,
    requestId: null,
    newPosts: [],
    comments: {},
};

const findPost = (state: CommunityState, postId: string) =>
    state.posts.find((post) => post.id === postId);

function removePost(state: CommunityState, postId: string) {
    const before = state.posts.length;
    state.posts = state.posts.filter((post) => post.id !== postId);
    state.total -= before - state.posts.length;
    state.newPosts = state.newPosts.filter((id) => id !== postId);
}

// Sự kiện realtime có thể tới trước hoặc sau phản hồi HTTP của cùng thao tác,
// nên thêm/xóa bình luận phải chạy hai lần vẫn đúng.
function insertComment(state: CommunityState, comment: CommentItem & { commentsCount: number }) {
    const { commentsCount, ...item } = comment;
    const list = state.comments[item.postId];
    if (list && !list.some((existing) => existing.id === item.id)) list.push(item);
    const post = findPost(state, item.postId);
    if (post) post.commentsCount = commentsCount;
}

function removeComment(state: CommunityState, removal: CommentRemoval) {
    const { postId, commentId, commentsCount } = removal;
    const list = state.comments[postId];
    if (list) {
        state.comments[postId] = list.filter(
            (comment) => comment.id !== commentId && comment.parentId !== commentId,
        );
    }
    const post = findPost(state, postId);
    if (post) post.commentsCount = commentsCount;
}

export const communitySlice = createSlice({
    name: "community",
    initialState,
    reducers: {
        postReceived: (
            state,
            { payload }: PayloadAction<{ post: PostCreatedEvent; viewerId?: number }>,
        ) => {
            const { post, viewerId } = payload;
            const { params } = state;
            if (!params || post.userId === viewerId) return;
            const belongsHere =
                (params.feed ?? "latest") === "latest" &&
                !params.groupId &&
                !params.keyword &&
                (!params.authorId || params.authorId === post.userId) &&
                (!params.kind || params.kind === post.kind) &&
                (!params.symbol || post.symbols.includes(params.symbol));
            if (belongsHere && !state.newPosts.includes(post.id)) state.newPosts.push(post.id);
        },
        postRemoved: (state, { payload }: PayloadAction<{ postId: string }>) =>
            removePost(state, payload.postId),
        postLikesChanged: (
            state,
            { payload }: PayloadAction<{ postId: string; likesCount: number }>,
        ) => {
            const post = findPost(state, payload.postId);
            if (post) post.likes = payload.likesCount;
        },
        commentReceived: (
            state,
            { payload }: PayloadAction<CommentItem & { commentsCount: number }>,
        ) => insertComment(state, payload),
        commentRemoved: (state, { payload }: PayloadAction<CommentRemoval>) =>
            removeComment(state, payload),
    },
    extraReducers: (builder) => {
        builder
            .addCase(fetchFeed.pending, (state, { meta }) => {
                const { params, page } = meta.arg;
                if (page === 1) Object.assign(state, initialState, { comments: {} });
                state.loading = true;
                state.error = null;
                state.requestId = meta.requestId;
                state.params = params;
            })
            .addCase(fetchFeed.fulfilled, (state, { payload, meta }) => {
                if (state.requestId !== meta.requestId) return;
                state.loading = false;
                state.page = meta.arg.page;
                state.total = payload.total;
                // Bài mới đẩy các trang trôi xuống nên trang sau có thể lặp bài.
                const seen = new Set(state.posts.map((post) => post.id));
                state.posts.push(...payload.posts.filter((post) => !seen.has(post.id)));
            })
            .addCase(fetchFeed.rejected, (state, { payload, meta }) => {
                if (state.requestId !== meta.requestId) return;
                state.loading = false;
                state.error = payload ?? null;
            })
            .addCase(fetchPost.pending, (state, { meta }) => {
                Object.assign(state, initialState, {
                    comments: {},
                    loading: true,
                    requestId: meta.requestId,
                });
            })
            .addCase(fetchPost.fulfilled, (state, { payload, meta }) => {
                if (state.requestId !== meta.requestId) return;
                state.loading = false;
                state.posts = [payload];
            })
            .addCase(fetchPost.rejected, (state, { payload, meta }) => {
                if (state.requestId !== meta.requestId) return;
                state.loading = false;
                state.error = payload ?? null;
            })
            .addCase(createPost.fulfilled, (state, { payload }) => {
                const { params } = state;
                if (!params || (params.kind && params.kind !== payload.kind)) return;
                state.posts.unshift(payload);
                state.total += 1;
            })
            .addCase(updatePost.fulfilled, (state, { payload }) => {
                const index = state.posts.findIndex((post) => post.id === payload.id);
                if (index >= 0) state.posts[index] = payload;
            })
            .addCase(deletePost.fulfilled, (state, { meta }) => removePost(state, meta.arg))
            .addCase(togglePostLike.fulfilled, (state, { payload, meta }) => {
                const post = findPost(state, meta.arg);
                if (!post) return;
                post.isLiked = payload.isLiked;
                post.likes = payload.likesCount;
            })
            .addCase(togglePostSave.fulfilled, (state, { payload, meta }) => {
                const post = findPost(state, meta.arg);
                if (post) post.isSaved = payload.isSaved;
            })
            .addCase(fetchComments.fulfilled, (state, { payload, meta }) => {
                state.comments[meta.arg] = payload;
            })
            .addCase(addComment.fulfilled, (state, { payload }) => insertComment(state, payload))
            .addCase(deleteComment.fulfilled, (state, { payload }) => removeComment(state, payload))
            .addCase(toggleCommentLike.fulfilled, (state, { payload, meta }) => {
                const { postId, commentId } = meta.arg;
                const comment = state.comments[postId]?.find((item) => item.id === commentId);
                if (!comment) return;
                comment.isLiked = payload.isLiked;
                comment.likes = payload.likesCount;
            });
    },
});

export const {
    postReceived,
    postRemoved,
    postLikesChanged,
    commentReceived,
    commentRemoved,
} = communitySlice.actions;
export default communitySlice.reducer;
