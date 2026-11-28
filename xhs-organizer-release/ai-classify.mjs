import fs from "node:fs";

// ============================================================
// AI 自动分类 - 调用大模型 API 分析收藏标题，生成分类方案
//
// 支持 OpenAI / DeepSeek / 任何 OpenAI 兼容接口
//
// 用法:
//   node ai-classify.mjs --api-key=sk-xxx --base-url=https://api.deepseek.com
//   node ai-classify.mjs --api-key=sk-xxx --base-url=https://api.openai.com --model=gpt-4o
//
// 环境变量（也可用）:
//   AI_API_KEY, AI_BASE_URL, AI_MODEL
// ============================================================

function parseArgs() {
  const args = {};
  for (let i = 2; i < process.argv.length; i++) {
    const [k, v] = process.argv[i].split("=");
    args[k.replace(/^--/, "")] = v ?? true;
  }
  return args;
}

const args = parseArgs();
const API_KEY = args["api-key"] || process.env.AI_API_KEY;
const BASE_URL = (args["base-url"] || process.env.AI_BASE_URL || "https://api.deepseek.com").replace(/\/$/, "");
const MODEL = args.model || process.env.AI_MODEL || "deepseek-chat";

if (!API_KEY) {
  console.error("缺少 API Key。用法:");
  console.error("  node ai-classify.mjs --api-key=sk-xxx");
  console.error("  或设置环境变量: AI_API_KEY=sk-xxx");
  process.exit(1);
}

// 读取收藏数据
const data = JSON.parse(fs.readFileSync("work/xhs_all_favorites_list.json", "utf8"));
const notes = data.notes || [];

console.log(`共 ${notes.length} 条收藏，开始调用 AI 分析...`);

// 准备标题列表
const titleList = notes.map((n, i) => `${i + 1}. ${n.title || "(无标题)"} - ${n.author || ""}`).join("\n");

// 构造 prompt
const systemPrompt = `你是一个小红书收藏整理助手。用户会给你一堆小红书收藏笔记的标题和作者，请你：

1. 分析所有标题，归纳出 20-30 个专辑分类
2. 每个专辑给出：名称、一句话描述、3-15 个匹配关键词
3. 关键词要能通过简单的 includes 匹配（小写）
4. 最后加一个兜底专辑"生活杂项"，关键词为空数组
5. 专辑名要简洁（2-6 个字），避免可能触发风控的敏感词

返回严格的 JSON 数组，格式：
[
  {"name":"专辑名","desc":"描述","kws":["关键词1","关键词2"]},
  ...
  {"name":"生活杂项","desc":"未分类内容","kws":[]}
]

只返回 JSON，不要其他文字。`;

const userPrompt = `以下是我的 ${notes.length} 条小红书收藏标题：\n\n${titleList}`;

// 调用 API
async function callAI() {
  const body = {
    model: MODEL,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ],
    temperature: 0.3,
    max_tokens: 4096,
  };

  console.log(`调用 ${BASE_URL}/v1/chat/completions (model: ${MODEL})...`);

  const resp = await fetch(`${BASE_URL}/v1/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${API_KEY}`,
    },
    body: JSON.stringify(body),
  });

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`API 请求失败 ${resp.status}: ${errText}`);
  }

  const json = await resp.json();
  const content = json.choices?.[0]?.message?.content || "";

  // 提取 JSON（去掉可能的 markdown 代码块）
  const jsonMatch = content.match(/\[[\s\S]*\]/);
  if (!jsonMatch) {
    throw new Error("AI 返回内容中未找到 JSON 数组");
  }

  return JSON.parse(jsonMatch[0]);
}

// 生成 classify.mjs
function generateClassifyScript(albums) {
  const albumsStr = albums
    .map((a) => `  { name: "${a.name}", desc: "${a.desc}", kws: ${JSON.stringify(a.kws)} },`)
    .join("\n");

  return `import fs from "node:fs";

const d = JSON.parse(fs.readFileSync("work/xhs_all_favorites_list.json", "utf8"));
const notes = d.notes || [];

// AI 生成的分类方案（${new Date().toISOString().slice(0, 10)}）
const albums = [
${albumsStr}
];

function classify(note) {
  const title = (note.title || "").toLowerCase();
  const author = (note.author || "").toLowerCase();
  const text = title + " " + author;
  for (const album of albums) {
    if (album.kws.length === 0) continue;
    for (const kw of album.kws) {
      if (text.includes(kw)) return album.name;
    }
  }
  return "生活杂项";
}

const assignments = notes.map((n) => ({
  order: n.order,
  album: classify(n),
  note_id: n.note_id,
  title: n.title || "",
  author: n.author || "",
  type: n.type || "",
  url: n.url || "",
  desc: "",
  date: "",
}));

const albumOrder = albums.map((a) => a.name);
const albumDescriptions = Object.fromEntries(albums.map((a) => [a.name, a.desc]));

const classification = {
  generated_at: new Date().toISOString(),
  source_count: notes.length,
  expected_count: notes.length,
  album_order: albumOrder,
  album_descriptions: albumDescriptions,
  assignments,
};

fs.writeFileSync("work/xhs_album_classification.json", JSON.stringify(classification, null, 2), "utf8");

const counts = {};
const samples = {};
for (const a of assignments) {
  counts[a.album] = (counts[a.album] || 0) + 1;
  if (!samples[a.album]) samples[a.album] = [];
  if (samples[a.album].length < 3) samples[a.album].push(a.title);
}

const lines = [];
lines.push(\`# 分类方案摘要 (共 \${assignments.length} 条)\`);
lines.push(\`\`);
lines.push(\`| 专辑 | 数量 | 样本标题 |\`);
lines.push(\`|---|---:|---|\`);
for (const name of albumOrder) {
  const c = counts[name] || 0;
  const s = (samples[name] || []).slice(0, 3).join(" / ");
  lines.push(\`| \${name} | \${c} | \${s} |\`);
}
fs.writeFileSync("work/xhs_classification_summary.md", lines.join("\\n"), "utf8");

console.log(\`分类完成: \${assignments.length} 条\`);
console.log(\`已写入: work/xhs_album_classification.json\`);
console.log(\`摘要: work/xhs_classification_summary.md\`);
console.log(\`\`);
console.log(\`各专辑数量:\`);
for (const name of albumOrder) {
  console.log(\`  \${name}: \${counts[name] || 0}\`);
}
`;
}

// 主流程
try {
  const albums = await callAI();

  if (!Array.isArray(albums) || albums.length === 0) {
    throw new Error("AI 返回的分类方案格式异常");
  }

  console.log(`\nAI 生成了 ${albums.length} 个专辑:`);
  for (const a of albums) {
    console.log(`  ${a.name} (${a.kws?.length || 0} 个关键词) - ${a.desc}`);
  }

  // 备份旧的 classify.mjs
  if (fs.existsSync("classify.mjs")) {
    fs.copyFileSync("classify.mjs", "classify.mjs.bak");
    console.log("\n已备份旧文件: classify.mjs.bak");
  }

  // 生成新的 classify.mjs
  fs.writeFileSync("classify.mjs", generateClassifyScript(albums), "utf8");
  console.log("已生成新的 classify.mjs");

  // 立即执行分类
  console.log("\n开始执行分类...");
  const { execSync } = await import("node:child_process");
  execSync("node classify.mjs", { stdio: "inherit" });

  console.log("\n✓ AI 分类完成！请检查 work/xhs_classification_summary.md");
  console.log("  确认满意后运行: node run.mjs organize --limit=5 测试归档");
} catch (err) {
  console.error(`\n✗ 错误: ${err.message}`);
  process.exit(1);
}
