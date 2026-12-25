import Link from "next/link";
import { Fragment } from "react";

const TOKEN =
    /(https?:\/\/[^\s]+|(?<![\w$@#])(?:[$@][A-Za-z0-9]{3,10}|#[\p{L}\p{N}_]{2,50})(?![\p{L}\p{N}_]))/gu;
const linkClass = "text-blue-600 dark:text-blue-400 hover:underline";

/** Nội dung chữ thuần; đường dẫn, $MÃ/@MÃ và #chủ đề thành liên kết. */
export default function PostContent({ text, symbols }: { text: string; symbols: string[] }) {
    return text.split(TOKEN).map((part, index) => {
        if (/^https?:\/\//.test(part)) {
            return (
                <a key={index} href={part} target="_blank" rel="noopener noreferrer nofollow ugc" className={linkClass}>
                    {part}
                </a>
            );
        }
        const symbol = /^[$@]/.test(part) ? part.slice(1).toUpperCase() : "";
        if (symbol && symbols.includes(symbol)) {
            return (
                <Link key={index} href={`/ma-chung-khoan/${symbol}`} className={linkClass}>
                    {part}
                </Link>
            );
        }
        if (/^#[\p{L}\p{N}_]{2,}$/u.test(part)) {
            return (
                <Link key={index} href={`/cong-dong?q=${encodeURIComponent(part)}`} className={linkClass}>
                    {part}
                </Link>
            );
        }
        return <Fragment key={index}>{part}</Fragment>;
    });
}
