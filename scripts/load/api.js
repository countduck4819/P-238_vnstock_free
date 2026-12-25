// Đo hiệu năng API bằng k6: tăng dần số người dùng, tính P50/P95/P99 từng API.
//
//   k6 run -e EMAIL=ban@example.com -e PASSWORD=... scripts/load/api.js
//
// Chỉ chạy với máy thử, không chạy vào production. Tùy chọn (-e TÊN=giá trị):
//   BASE_URL  mặc định http://localhost:8000/api
//   USERS     các mức người dùng, mặc định 10,50,100,200
//   DURATION  số giây mỗi mức, mặc định 60
//   THINK     số giây nghỉ giữa hai lần bấm của một người, mặc định 1
//   P99_MS    mức đạt, mặc định 3000
import { check, fail, sleep } from "k6";
import http from "k6/http";

const BASE_URL = __ENV.BASE_URL || "http://localhost:8000/api";
const LEVELS = (__ENV.USERS || "10,50,100,200").split(",").map(Number);
const DURATION = Number(__ENV.DURATION || 60);
const THINK = Number(__ENV.THINK || 1);
const P99_MS = Number(__ENV.P99_MS || 3000);
const MAX_ERROR_RATE = 0.01;

const random = (items) => items[Math.floor(Math.random() * items.length)];

/** `member`: gửi kèm token. Mỗi API là một dòng trong bảng kết quả. */
const APIS = [
    { name: "Bảng tin (khách)", path: () => "/community/posts" },
    { name: "Bảng tin (thành viên)", member: true, path: () => "/community/posts" },
    { name: "Bảng tin trang sau", member: true, path: ({ posts }) => `/community/posts?beforeId=${random(posts)}` },
    { name: "Bài nổi bật", member: true, path: () => "/community/posts?feed=popular" },
    { name: "Bài đang theo dõi", member: true, path: () => "/community/posts?feed=following" },
    { name: "Bài theo mã", member: true, path: () => `/community/posts?symbol=${random(["FPT", "HPG", "VCB"])}` },
    { name: "Tìm bài viết", member: true, path: () => `/community/posts?keyword=${encodeURIComponent(random(["thanh khoản", "dòng tiền", "không có bài này"]))}` },
    { name: "Chi tiết bài", member: true, path: ({ posts }) => `/community/posts/${random(posts)}` },
    { name: "Bình luận của bài", member: true, path: ({ posts }) => `/community/posts/${random(posts)}/comments` },
    { name: "Thích bài (ghi)", member: true, method: "POST", path: ({ posts }) => `/community/posts/${random(posts)}/like` },
    { name: "Hồ sơ thành viên", member: true, path: ({ userId }) => `/community/members/${userId}` },
    { name: "Mã được bàn nhiều", path: () => "/community/trending-symbols" },
    { name: "Thành viên nổi bật", member: true, path: () => "/community/top-members" },
    { name: "Hội nhóm", member: true, path: () => "/community/groups" },
    { name: "Tin nhắn riêng", member: true, path: () => "/community/conversations" },
    { name: "Chat nhóm", member: true, path: () => "/community/group-chats" },
    { name: "Thông báo", member: true, path: () => "/notifications" },
    { name: "Tổng quan thị trường", path: () => "/market/summary" },
    { name: "Lọc cổ phiếu", path: () => "/market/screener" },
    { name: "Danh sách theo dõi", member: true, path: () => "/watchlist" },
];

const tagOf = (api) => `a${APIS.indexOf(api)}`;
const thresholds = {};
const scenarios = {};
LEVELS.forEach((users, index) => {
    scenarios[`u${users}`] = {
        executor: "constant-vus",
        vus: users,
        duration: `${DURATION}s`,
        // Nghỉ 5 giây giữa hai mức để request cũ kịp xong.
        startTime: `${index * (DURATION + 5)}s`,
        gracefulStop: "5s",
    };
    for (const api of APIS) {
        const tags = `{scenario:u${users},api:${tagOf(api)}}`;
        thresholds[`http_req_duration${tags}`] = [`p(99)<${P99_MS}`];
        thresholds[`http_req_failed${tags}`] = [`rate<${MAX_ERROR_RATE}`];
    }
});

export const options = {
    scenarios,
    thresholds,
    summaryTrendStats: ["avg", "p(50)", "p(95)", "p(99)", "max", "count"],
};

export function setup() {
    if (!__ENV.EMAIL || !__ENV.PASSWORD) fail("Cần -e EMAIL=... -e PASSWORD=... của một tài khoản thử");
    const body = JSON.stringify({ email: __ENV.EMAIL, password: __ENV.PASSWORD });
    const login = http.post(`${BASE_URL}/auth/login`, body, {
        headers: { "Content-Type": "application/json" },
    });
    const { data } = login.json();
    if (!data || !data.tokens) fail(`Đăng nhập thất bại: ${login.body}`);
    const posts = http
        .get(`${BASE_URL}/community/posts?limit=50`)
        .json("data.posts")
        .map((post) => post.id);
    if (posts.length === 0) fail("Database chưa có bài viết nào để đo");
    return { token: data.tokens.accessToken, userId: data.user.id, posts };
}

export default function (data) {
    const api = random(APIS);
    const res = http.request(api.method || "GET", `${BASE_URL}${api.path(data)}`, null, {
        headers: api.member ? { Authorization: `Bearer ${data.token}` } : {},
        tags: { api: tagOf(api) },
    });
    check(res, { "trả về 2xx": (r) => r.status >= 200 && r.status < 300 });
    sleep(THINK * (0.5 + Math.random()));
}

const ms = (value) => `${Math.round(value)}ms`.padStart(8);

export function handleSummary({ metrics }) {
    const lines = [];
    let allPassed = true;
    for (const users of LEVELS) {
        const rows = APIS.map((api) => {
            const tags = `{scenario:u${users},api:${tagOf(api)}}`;
            const time = metrics[`http_req_duration${tags}`].values;
            const errors = metrics[`http_req_failed${tags}`].values.rate;
            return { api, time, errors, passed: time["p(99)"] < P99_MS && errors < MAX_ERROR_RATE };
        }).sort((a, b) => b.time["p(99)"] - a.time["p(99)"]);
        const total = rows.reduce((sum, row) => sum + row.time.count, 0);

        lines.push("", `${users} người dùng: ${total} request, ${(total / DURATION).toFixed(0)} request/giây`);
        lines.push(`${"API (chậm nhất ở trên)".padEnd(26)}${["TB", "P50", "P95", "P99", "Lỗi"].map((h) => h.padStart(8)).join("")}`);
        for (const { api, time, errors, passed } of rows) {
            allPassed = allPassed && passed;
            const times = ["avg", "p(50)", "p(95)", "p(99)"].map((key) => ms(time[key])).join("");
            lines.push(`${api.name.padEnd(26)}${times}${`${(errors * 100).toFixed(1)}%`.padStart(8)}  ${passed ? "đạt" : "KHÔNG ĐẠT"}`);
        }
    }
    lines.push("", `Mức đạt: P99 < ${P99_MS}ms, lỗi < ${MAX_ERROR_RATE * 100}%. Kết quả: ${allPassed ? "ĐẠT" : "KHÔNG ĐẠT"}`, "");
    return { stdout: lines.join("\n") };
}
