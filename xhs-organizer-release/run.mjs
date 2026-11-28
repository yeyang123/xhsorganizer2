import fs from "node:fs";
import { execSync } from "node:child_process";

const TOOL = "xhs-favorites-organizer/xhs-favorites-organizer/scripts/xhs_favorites_tool.mjs";
const PROFILE_DIR = "work/xhs-edge-profile";
const LOGIN_FILE = "work/xhs_login.json";
const CLASSIFICATION = "work/xhs_album_classification.json";

function readLogin() {
  if (!fs.existsSync(LOGIN_FILE)) {
    console.error("未找到登录信息，请先运行: node run.mjs login");
    process.exit(1);
  }
  const login = JSON.parse(fs.readFileSync(LOGIN_FILE, "utf8"));
  if (!login.userId) {
    console.error("登录信息缺少 userId，请重新运行: node run.mjs login");
    process.exit(1);
  }
  return login;
}

function run(cmd) {
  console.log(`\n▶ 执行: ${cmd}\n`);
  execSync(cmd, { stdio: "inherit", cwd: process.cwd() });
}

const action = process.argv[2] || "help";
const extra = process.argv.slice(3).join(" ");

switch (action) {
  case "login":
    run(`node login.mjs ${extra}`);
    console.log("\n✓ 登录完成 (work/xhs_login.json)");
    break;

  case "collect": {
    const login = readLogin();
    run(`node ${TOOL} collect --profile-dir=${PROFILE_DIR} --profile-url="${login.profileUrl}" --output=work/xhs_all_favorites_list.json ${extra}`);
    console.log("\n✓ 收藏抓取完成 (work/xhs_all_favorites_list.json)");
    break;
  }

  case "analyze": {
    run(`node analyze.mjs ${extra}`);
    console.log("\n✓ 标题分析完成 (work/xhs_titles.txt)");
    console.log("  将此文件交给 AI 助手生成分类方案");
    break;
  }

  case "ai-classify": {
    const apiKey = process.env.AI_API_KEY;
    const extraWithKey = apiKey ? `--api-key=${apiKey} ${extra}` : extra;
    run(`node ai-classify.mjs ${extraWithKey}`);
    break;
  }

  case "classify":
    run(`node classify.mjs ${extra}`);
    console.log("\n✓ 分类方案已生成 (work/xhs_album_classification.json)");
    break;

  case "organize": {
    const login = readLogin();
    run(`node ${TOOL} organize --profile-dir=${PROFILE_DIR} --user-id=${login.userId} --classification=${CLASSIFICATION} --delay=400 ${extra}`);
    console.log("\n✓ 归档完成");
    break;
  }

  case "boards": {
    const login = readLogin();
    run(`node ${TOOL} boards --profile-dir=${PROFILE_DIR} --user-id=${login.userId} --output=work/xhs_boards.json ${extra}`);
    console.log("\n✓ 专辑列表已生成 (work/xhs_boards.json)");
    break;
  }

  case "all": {
    const login = readLogin();
    const apiKey = process.env.AI_API_KEY;
    console.log("=== 全流程：抓取 → AI分类 → 归档 ===");
    run(`node ${TOOL} collect --profile-dir=${PROFILE_DIR} --profile-url="${login.profileUrl}" --output=work/xhs_all_favorites_list.json`);
    if (apiKey) {
      run(`node ai-classify.mjs --api-key=${apiKey}`);
    } else {
      run(`node analyze.mjs`);
      console.log("\n⚠ 未设置 AI_API_KEY，已生成标题列表 work/xhs_titles.txt");
      console.log("  请手动交给 AI 生成 classify.mjs，然后运行: node run.mjs organize");
      break;
    }
    run(`node ${TOOL} organize --profile-dir=${PROFILE_DIR} --user-id=${login.userId} --classification=${CLASSIFICATION} --delay=400`);
    console.log("\n✓ 全流程完成");
    break;
  }

  default:
    console.log(`
小红书收藏自动整理 - 一键脚本

用法:
  node run.mjs <命令> [额外参数]

命令:
  login       扫码登录小红书网页版（首次使用）
  collect     抓取全部收藏到 work/xhs_all_favorites_list.json
  analyze     提取标题列表到 work/xhs_titles.txt（手动交给 AI 用）
  ai-classify 调用大模型 API 自动生成分类方案（需 API Key）
  classify    按 classify.mjs 里的关键词规则生成分类方案
  organize    将笔记移动到对应专辑（断点续跑，已处理的自动跳过）
  boards      列出当前所有专辑
  all         抓取 → AI分类 → 归档 一键全流程

两种分类方式:
  方式一（自动）: 设置 AI_API_KEY 环境变量，运行 node run.mjs ai-classify
  方式二（手动）: 运行 node run.mjs analyze，把标题交给 AI 聊天窗口生成 classify.mjs

典型流程:
  1. node run.mjs login                    # 首次登录
  2. node run.mjs collect                  # 抓取收藏
  3a. node run.mjs ai-classify             # AI 自动分类（需 API Key）
  或
  3b. node run.mjs analyze                 # 提取标题，手动交给 AI
      （把 AI 生成的结果写入 classify.mjs）
      node run.mjs classify               # 生成分类方案
  4. node run.mjs organize --limit=5      # 小批量测试
  5. node run.mjs organize                # 全量归档
  或一键: node run.mjs all                # 需设置 AI_API_KEY

示例:
  AI_API_KEY=sk-xxx node run.mjs all       # 全自动一键流程
  node run.mjs organize --limit=5          # 小批量测试归档
`);
}
