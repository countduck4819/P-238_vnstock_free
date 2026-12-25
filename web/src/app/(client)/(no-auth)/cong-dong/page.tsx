"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { postPath } from "@/share/components/community/types";
import FeedPage from "./components/FeedPage";

export default function DiscussionPage() {
    const router = useRouter();

    // Liên kết chia sẻ cũ có dạng /cong-dong#<id>.
    useEffect(() => {
        const id = window.location.hash.slice(1);
        if (/^\d+$/.test(id)) router.replace(postPath(id));
    }, [router]);

    return <FeedPage kind="DISCUSSION" path="/cong-dong" />;
}
