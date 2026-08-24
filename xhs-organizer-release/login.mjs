import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

// 从 cwd 的 node_modules 加载 playwright（与 xhs_favorites_tool.mjs 一致的方式）
const require = createRequire(path.join(process.cwd(), "package.json"));
const { chromium } = require("playwright");

const profileDir = path.resolve(process.cwd(), "work/xhs-edge-profile");
fs.mkdirSync(profileDir, { recursive: true });

const ctx = await chromium.launchPersistentContext(profileDir, {
  channel: "msedge",
  headless: false,
  viewport: null,
  locale: "zh-CN",
  args: ["--start-maximized", "--no-proxy-server"],
});

const page = ctx.pages()[0] || (await ctx.newPage());
await page.goto("https://www.xiaohongshu.com", {
  waitUntil: "domcontentloaded",
  timeout: 60000,
});

console.log("浏览器已打开小红书首页。请在弹出的窗口中完成扫码登录，然后点击右上角自己的头像进入【个人主页】。脚本会自动捕获你的 userId（最多等 5 分钟）。");

const deadline = Date.now() + 300000;
let userId = "";
while (Date.now() < deadline) {
  const url = page.url();
  const m = url.match(/\/user\/profile\/([A-Za-z0-9]+)/);
  if (m && !/login/.test(url)) {
    userId = m[1];
    break;
  }
  await new Promise((r) => setTimeout(r, 1500));
}

if (!userId) {
  console.error("超时：5 分钟内未检测到你的个人主页。请重新运行 node login.mjs。");
  await ctx.close();
  process.exit(1);
}

const profileUrl = `https://www.xiaohongshu.com/user/profile/${userId}?tab=fav&subTab=note`;

// 跳到收藏页，尝试读取页面上显示的收藏总数
await page.goto(profileUrl, { waitUntil: "domcontentloaded", timeout: 60000 }).catch(() => {});
await page.waitForTimeout(3500);

let favoritesCountText = "";
try {
  favoritesCountText = await page.evaluate(() => {
    const els = [...document.querySelectorAll("*")];
    const hit = els.find((e) => {
      const t = e.textContent || "";
      return /收藏/.test(t) && /\d+/.test(t) && (e.children || []).length <= 2;
    });
    return hit ? hit.textContent.replace(/\s+/g, " ").trim() : "";
  });
} catch {}

const result = {
  userId,
  profileUrl,
  favoritesCountText,
  collected_at: new Date().toISOString(),
};

fs.mkdirSync(path.dirname("work/xhs_login.json"), { recursive: true });
fs.writeFileSync("work/xhs_login.json", JSON.stringify(result, null, 2), "utf8");
console.log("LOGIN_RESULT=" + JSON.stringify(result));
await ctx.close();
