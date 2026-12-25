import { StockIndex } from "../enum";

export const publicRouters: string[] = [
    "/login",
    "/register",
    "/privacy-policy",
    "/forgot-password",
    "/reset-password",
    "/not-found",
    "/bang-gia",
    "/nang-cap-hoi-vien",
    "/dashboard",
    "/home",
    "/ma-chung-khoan",
    "/tin-tuc",
    "/ve-chung-toi",
    "/landing",
    "/cong-dong",
    "/thi-truong",
    "/profile",
    "/settings",
];

export const STOCK_INDEX_MAP: Record<StockIndex, string> = {
    [StockIndex.VNINDEX]: "Chỉ số VNINDEX",
    [StockIndex.HNXINDEX]: "Chỉ số HNXINDEX",
    [StockIndex.UPCOMINDEX]: "Chỉ số UPCOMINDEX",
};
