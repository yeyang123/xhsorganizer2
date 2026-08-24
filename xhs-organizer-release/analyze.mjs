import fs from "node:fs";

const d = JSON.parse(fs.readFileSync("work/xhs_all_favorites_list.json", "utf8"));
const notes = d.notes || [];

const lines = [];
lines.push(`# XHS Favorites Analysis`);
lines.push(`total: ${notes.length}`);
lines.push(`collected_at: ${d.collected_at}`);

// type 分布
const typeCount = {};
for (const n of notes) typeCount[n.type || "unknown"] = (typeCount[n.type || "unknown"] || 0) + 1;
lines.push(`type distribution: ${JSON.stringify(typeCount)}`);

// author top 20
const authorCount = {};
for (const n of notes) if (n.author) authorCount[n.author] = (authorCount[n.author] || 0) + 1;
const topAuthors = Object.entries(authorCount)
  .sort((a, b) => b[1] - a[1])
  .slice(0, 20)
  .map(([a, c]) => `${a}(${c})`)
  .join(", ");
lines.push(`top authors: ${topAuthors}`);

lines.push(``);
lines.push(`# titles (index | type | author | title)`);

notes.forEach((n, i) => {
  lines.push(`${i + 1} | ${n.type || ""} | ${n.author || ""} | ${n.title || "(无标题)"}`);
});

fs.writeFileSync("work/xhs_titles.txt", lines.join("\n"), "utf8");
console.log(`wrote work/xhs_titles.txt, ${notes.length} notes, ${lines.length} lines`);
