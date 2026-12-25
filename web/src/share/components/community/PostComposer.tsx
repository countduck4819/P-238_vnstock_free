"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { ImagePlus, Loader2, TrendingDown, TrendingUp, X } from "lucide-react";
import { toast } from "react-toastify";
import { useAuth } from "@/auth/AuthProvider";
import { cn } from "@/lib/utils";
import { useAppDispatch, useAppSelector } from "@/redux/hooks";
import { fieldClass, primaryButtonClass } from "@/share/components/market/Panel";
import UserAvatar from "@/share/components/UserAvatar";
import { createPost, updatePost } from "@/store/community/community.api";
import type { CommunityPost, PostKind, Stance } from "@/store/community/community.reducer";
import { fetchStocks } from "@/store/stock-symbols/stock-symbols.api";
import { api } from "@/utils/axiosInstance";
import { useRequireLogin } from "./useRequireLogin";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const TYPING_SYMBOL = /(?:^|[^\w$@])[$@]([A-Za-z0-9]{1,10})$/;

const SENTIMENTS = [
    { value: "BUY", label: "Tích cực", icon: TrendingUp, active: "bg-emerald-500 text-white" },
    { value: "SELL", label: "Tiêu cực", icon: TrendingDown, active: "bg-rose-500 text-white" },
] as const;

/** Mã gắn từ trang cổ phiếu không nằm trong nội dung, phải giữ lại khi sửa bài. */
const untypedSymbol = (post?: CommunityPost) =>
    post?.symbols.find(
        (symbol) => !`${post.title ?? ""} ${post.content}`.toUpperCase().includes(symbol),
    );

/** Ô đăng bài; truyền `editing` để sửa một bài có sẵn. */
export default function PostComposer({
    kind = "DISCUSSION",
    groupId,
    symbol,
    editing,
    onDone,
}: {
    kind?: PostKind;
    groupId?: number;
    symbol?: string;
    editing?: CommunityPost;
    onDone?: () => void;
}) {
    const dispatch = useAppDispatch();
    const requireLogin = useRequireLogin();
    const { user } = useAuth();
    const stocks = useAppSelector((state) => state.stockSymbols.stocksFullList);
    const contentRef = useRef<HTMLTextAreaElement>(null);
    const [title, setTitle] = useState(editing?.title ?? "");
    const [content, setContent] = useState(editing?.content ?? "");
    const [stance, setStance] = useState<Stance>(editing?.stance ?? "ANALYSIS");
    const [imageUrl, setImageUrl] = useState(editing?.imageUrl ?? "");
    const [typedSymbol, setTypedSymbol] = useState("");
    const [uploading, setUploading] = useState(false);
    const [sending, setSending] = useState(false);
    const isArticle = (editing?.kind ?? kind) === "ARTICLE";

    useEffect(() => {
        if (typedSymbol && !stocks.length) dispatch(fetchStocks());
    }, [dispatch, typedSymbol, stocks.length]);

    // Gõ đủ mã rồi thì thôi gợi ý, tránh che nút bên dưới.
    const suggestions =
        typedSymbol && !stocks.some((stock) => stock.symbol === typedSymbol)
            ? stocks.filter((stock) => stock.symbol.startsWith(typedSymbol)).slice(0, 6)
            : [];

    const updateContent = (value: string, caret: number) => {
        setContent(value);
        setTypedSymbol(TYPING_SYMBOL.exec(value.slice(0, caret))?.[1].toUpperCase() ?? "");
    };

    const pickSymbol = (picked: string) => {
        const caret = contentRef.current?.selectionStart ?? content.length;
        const before = content.slice(0, caret).replace(/[$@][A-Za-z0-9]*$/, () => `$${picked} `);
        setContent(before + content.slice(caret));
        setTypedSymbol("");
        requestAnimationFrame(() => {
            contentRef.current?.focus();
            contentRef.current?.setSelectionRange(before.length, before.length);
        });
    };

    const uploadImage = async (file?: File) => {
        if (!file || !requireLogin()) return;
        if (file.size > MAX_IMAGE_BYTES) {
            toast.error("Ảnh tối đa 5MB");
            return;
        }
        const form = new FormData();
        form.append("image", file);
        setUploading(true);
        try {
            const { data } = await api.post("/upload/image", form, {
                headers: { "Content-Type": "multipart/form-data" },
            });
            if (data?.data?.url) setImageUrl(data.data.url);
            else toast.error(data?.message || "Tải ảnh lên thất bại");
        } catch {
            // api đã hiện thông báo lỗi.
        } finally {
            setUploading(false);
        }
    };

    const submit = async (event: FormEvent) => {
        event.preventDefault();
        if (!requireLogin()) return;
        const body = {
            title: title.trim() || undefined,
            content: content.trim(),
            symbol: symbol ?? untypedSymbol(editing),
            stance,
            imageUrl: imageUrl || undefined,
        };
        setSending(true);
        try {
            if (editing) {
                const prices = {
                    targetPrice: editing.targetPrice ?? undefined,
                    stopLossPrice: editing.stopLossPrice ?? undefined,
                };
                await dispatch(
                    updatePost({ postId: editing.id, body: { ...body, ...prices } }),
                ).unwrap();
                toast.success("Đã cập nhật bài viết");
            } else {
                await dispatch(createPost({ ...body, kind, groupId })).unwrap();
                toast.success("Đã đăng bài");
                setTitle("");
                setContent("");
                setStance("ANALYSIS");
                setImageUrl("");
            }
            onDone?.();
        } catch {
            // api đã hiện thông báo lỗi.
        } finally {
            setSending(false);
        }
    };

    const ready = content.trim() && (!isArticle || title.trim());
    return (
        <form
            onSubmit={submit}
            className={cn(
                "flex gap-3",
                !editing &&
                    "rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900",
            )}
        >
            {!editing && (
                <UserAvatar
                    src={user?.avatar}
                    name={user?.fullName || user?.username}
                    size={40}
                    className="hidden shrink-0 sm:flex"
                />
            )}
            <div className="min-w-0 flex-1 space-y-3">
                {isArticle && (
                    <input
                        value={title}
                        maxLength={255}
                        aria-label="Tiêu đề"
                        placeholder="Tiêu đề bài viết"
                        onChange={(event) => setTitle(event.target.value)}
                        className={`${fieldClass} font-semibold`}
                    />
                )}
                <div className="relative">
                    <textarea
                        ref={contentRef}
                        rows={isArticle ? 10 : 3}
                        maxLength={20000}
                        value={content}
                        aria-label="Nội dung"
                        placeholder={
                            user
                                ? "Bạn đang nghĩ gì về thị trường? Gõ $ để gắn mã cổ phiếu"
                                : "Đăng nhập để tham gia thảo luận"
                        }
                        onChange={(event) =>
                            updateContent(event.target.value, event.target.selectionStart)
                        }
                        onBlur={() => setTypedSymbol("")}
                        onKeyDown={(event) => {
                            if (!suggestions.length) return;
                            if (event.key === "Tab") {
                                event.preventDefault();
                                pickSymbol(suggestions[0].symbol);
                            } else if (event.key === "Escape") {
                                event.stopPropagation();
                                setTypedSymbol("");
                            }
                        }}
                        className={`${fieldClass} h-auto min-h-20 py-2.5 leading-6`}
                    />
                    {suggestions.length > 0 && (
                        <ul className="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-800">
                            {suggestions.map((stock) => (
                                <li key={stock.symbol}>
                                    <button
                                        type="button"
                                        // Giữ con trỏ trong ô nhập để gợi ý không đóng trước khi chọn.
                                        onMouseDown={(event) => event.preventDefault()}
                                        onClick={() => pickSymbol(stock.symbol)}
                                        className="flex w-full cursor-pointer gap-3 px-3 py-2 text-left text-sm hover:bg-slate-100 dark:hover:bg-slate-700"
                                    >
                                        <span className="w-12 font-bold text-blue-600 dark:text-blue-400">
                                            {stock.symbol}
                                        </span>
                                        <span className="truncate text-slate-500 dark:text-slate-400">
                                            {stock.org_name}
                                        </span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>

                {imageUrl && (
                    <div className="relative w-fit">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={imageUrl} alt="Ảnh đính kèm" className="max-h-40 rounded-xl" />
                        <button
                            type="button"
                            aria-label="Bỏ ảnh"
                            onClick={() => setImageUrl("")}
                            className="absolute right-1.5 top-1.5 cursor-pointer rounded-full bg-black/60 p-1 text-white"
                        >
                            <X size={14} />
                        </button>
                    </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                    {SENTIMENTS.map(({ value, label, icon: Icon, active }) => (
                        <button
                            key={value}
                            type="button"
                            aria-pressed={stance === value}
                            onClick={() => setStance(stance === value ? "ANALYSIS" : value)}
                            className={cn(
                                "inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors",
                                stance === value
                                    ? active
                                    : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700",
                            )}
                        >
                            <Icon size={14} /> {label}
                        </button>
                    ))}
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">
                        {uploading ? <Loader2 size={14} className="animate-spin" /> : <ImagePlus size={14} />}
                        Ảnh
                        <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/gif"
                            className="sr-only"
                            disabled={uploading}
                            onChange={(event) => {
                                void uploadImage(event.target.files?.[0]);
                                event.target.value = "";
                            }}
                        />
                    </label>
                    <button
                        type="submit"
                        disabled={!ready || sending || uploading}
                        className={`${primaryButtonClass} ml-auto`}
                    >
                        {sending ? "Đang gửi..." : editing ? "Lưu" : "Đăng"}
                    </button>
                </div>
            </div>
        </form>
    );
}
