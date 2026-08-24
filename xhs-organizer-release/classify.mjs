import fs from "node:fs";

const d = JSON.parse(fs.readFileSync("work/xhs_all_favorites_list.json", "utf8"));
const notes = d.notes || [];

// ============================================================
// 分类方案模板 - 请根据你的收藏内容替换下面的专辑和关键词
//
// 使用方法：
// 1. 运行 node run.mjs analyze 生成 work/xhs_titles.txt
// 2. 把标题列表交给 AI 助手，让它帮你归纳专辑和关键词
// 3. 用 AI 生成的结果替换下面的 albums 数组
//
// 格式说明：
// - albums 数组顺序 = 匹配优先级（先命中先归入）
// - kws 数组为空时跳过该专辑（用于兜底分类）
// - 最后一个专辑作为兜底，匹配不上的笔记都归入这里
// ============================================================

const albums = [
  // TODO: 用 AI 生成的分类替换以下示例
  // 每个专辑：name（专辑名）、desc（描述）、kws（匹配关键词数组）
  //
  // { name: "美食", desc: "食谱、探店、美食制作。", kws: ["食谱","美食","做法","烤","烘焙"] },
  // { name: "旅行", desc: "旅行攻略、游记、景点。", kws: ["旅行","旅游","攻略","游记","景点"] },
  // { name: "学习成长", desc: "书单、课程、读书、技能。", kws: ["书单","课程","读书","学习","技能"] },
  // ...更多专辑

  // 兜底分类：所有匹配不上的笔记归入这里，不要删除
  { name: "生活杂项", desc: "未分类的收藏。", kws: [] },
];

// 分类函数：按优先级匹配关键词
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

// 生成分类方案 JSON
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

// 生成摘要
const counts = {};
const samples = {};
for (const a of assignments) {
  counts[a.album] = (counts[a.album] || 0) + 1;
  if (!samples[a.album]) samples[a.album] = [];
  if (samples[a.album].length < 3) samples[a.album].push(a.title);
}

const lines = [];
lines.push(`# 分类方案摘要 (共 ${assignments.length} 条)`);
lines.push(``);
lines.push(`| 专辑 | 数量 | 样本标题 |`);
lines.push(`|---|---:|---|`);
for (const name of albumOrder) {
  const c = counts[name] || 0;
  const s = (samples[name] || []).slice(0, 3).join(" / ");
  lines.push(`| ${name} | ${c} | ${s} |`);
}
fs.writeFileSync("work/xhs_classification_summary.md", lines.join("\n"), "utf8");

console.log(`分类完成: ${assignments.length} 条`);
console.log(`已写入: work/xhs_album_classification.json`);
console.log(`摘要: work/xhs_classification_summary.md`);
console.log(``);
console.log(`各专辑数量:`);
for (const name of albumOrder) {
  console.log(`  ${name}: ${counts[name] || 0}`);
}

if (albums.length <= 1) {
  console.log(``);
  console.log(`⚠ 当前只有兜底分类，所有笔记都会归入"生活杂项"。`);
  console.log(`  请运行 node run.mjs analyze 提取标题，交给 AI 生成专辑分类，`);
  console.log(`  然后替换 classify.mjs 中的 albums 数组。`);
}
