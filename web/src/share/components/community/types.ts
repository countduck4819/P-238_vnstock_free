export interface Member {
    id: number;
    name: string;
    avatar: string | null;
    role: string;
    badge: string;
}

export interface MemberProfile extends Member {
    bio: string;
    joinedAt: string;
    online: boolean;
    stats: { posts: number; following: number; followers: number; groups: number };
    isFollowing: boolean;
    isBlocked: boolean;
}

export type GroupMembership = "PENDING" | "MEMBER" | "INVITED" | "BANNED";

export interface CommunityGroup {
    id: number;
    name: string;
    description: string;
    isPrivate: boolean;
    owner: Member | null;
    membersCount: number;
    membership: GroupMembership | null;
    onlyManagersChat: boolean;
    /** Duyệt, mời, cấm thành viên và gỡ nội dung. */
    canModerate: boolean;
    /** Sửa, xóa nhóm, phân vai trò và chuyển quyền chủ nhóm. */
    canManage: boolean;
}

export interface Poll {
    id: number;
    question: string;
    author: Member | null;
    /** votes = null khi người xem chưa bầu và khảo sát còn mở. */
    options: { label: string; votes: number | null }[];
    totalVotes: number;
    votedOption: number | null;
    isClosed: boolean;
    closesAt: string;
    canDelete: boolean;
}

export const memberPath = (id: number) => `/cong-dong/thanh-vien/${id}`;
export const postPath = (id: string) => `/cong-dong/bai-viet/${id}`;
export const groupChatPath = (id: number) => `/cong-dong/tin-nhan?g=${id}`;
export const groupPath = (id: number) => `/cong-dong/hoi-nhom/${id}`;
