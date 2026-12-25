import UserAvatar from "@/share/components/UserAvatar";
import type { ChatMember } from "@/store/community-chat/community-chat.reducer";

export default function AvatarWithPresence({ member, online }: { member: ChatMember; online: boolean }) {
    return (
        <div className="relative shrink-0">
            <UserAvatar src={member.avatar} name={member.name} size={38} />
            {online && (
                <span
                    title="Đang trực tuyến"
                    className="absolute bottom-0 right-0 size-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-slate-900"
                />
            )}
        </div>
    );
}
