import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";

const XHS_HOME = "https://www.xiaohongshu.com";
const DEFAULT_IMAGE_FORMATS = "jpg,webp,avif";
let cachedChromium = null;

function parseArgs(argv) {
  const command = argv[2];
  const options = {};
  for (const arg of argv.slice(3)) {
    if (!arg.startsWith("--")) continue;
    const eq = arg.indexOf("=");
    if (eq === -1) {
      options[arg.slice(2)] = "true";
    } else {
      options[arg.slice(2, eq)] = arg.slice(eq + 1);
    }
  }
  return { command, options };
}

function opt(options, name, fallback = "") {
  return options[name] ?? fallback;
}

function requireOpt(options, name) {
  const value = options[name];
  if (!value) throw new Error(`Missing --${name}`);
  return value;
}

function resolvePath(filePath) {
  if (!filePath) return "";
  return path.resolve(process.cwd(), filePath);
}

function readJson(filePath, fallback = undefined) {
  if (!filePath || !fs.existsSync(filePath)) {
    if (fallback !== undefined) return fallback;
    throw new Error(`File not found: ${filePath}`);
  }
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function writeJson(filePath, value) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(value, null, 2), "utf8");
}

function cleanText(text) {
  return String(text ?? "")
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function noteIdFrom(note) {
  return note?.note_id ?? note?.noteId ?? note?.id ?? "";
}

function noteUrl(note) {
  const token = encodeURIComponent(note.xsec_token ?? note.xsecToken ?? "");
  return `${XHS_HOME}/explore/${noteIdFrom(note)}?xsec_token=${token}&xsec_source=pc_collect`;
}

function normalizeCollectedNote(note, order) {
  return {
    order,
    note_id: note.note_id,
    xsec_token: note.xsec_token ?? "",
    title: cleanText(note.display_title ?? note.displayTitle ?? ""),
    type: note.type ?? "",
    author_id: note.user?.user_id ?? note.user?.userId ?? "",
    author: cleanText(note.user?.nickname ?? note.user?.nick_name ?? ""),
    author_xsec_token: note.user?.xsec_token ?? note.user?.xsecToken ?? "",
    liked_count: note.interact_info?.liked_count ?? note.interactInfo?.likedCount ?? "",
    url: noteUrl(note),
    raw: note,
  };
}

function appendNotes(target, seen, notes) {
  let added = 0;
  for (const note of notes ?? []) {
    const noteId = noteIdFrom(note);
    if (!noteId || seen.has(noteId)) continue;
    seen.add(noteId);
    target.push(normalizeCollectedNote(note, target.length + 1));
    added += 1;
  }
  return added;
}

function loadChromium({ playwrightModule = "" } = {}) {
  if (cachedChromium) return cachedChromium;
  const requireFromCwd = createRequire(path.join(process.cwd(), "package.json"));
  const requireFromSkill = createRequire(import.meta.url);
  const attempts = [];
  if (playwrightModule) attempts.push(() => requireFromCwd(resolvePath(playwrightModule)));
  attempts.push(() => requireFromCwd("playwright"));
  attempts.push(() => requireFromSkill("playwright"));

  const errors = [];
  for (const attempt of attempts) {
    try {
      const loaded = attempt();
      if (loaded?.chromium) {
        cachedChromium = loaded.chromium;
        return cachedChromium;
      }
    } catch (error) {
      errors.push(error.message);
    }
  }
  throw new Error(`Could not load Playwright. Install it in the task workspace with npm i playwright, or pass --playwright-module=<path>. Errors: ${errors.join(" | ")}`);
}

async function openBrowser({ profileDir, channel = "msedge", headless = false, playwrightModule = "" }) {
  const chromium = loadChromium({ playwrightModule });
  fs.mkdirSync(profileDir, { recursive: true });
  const context = await chromium.launchPersistentContext(profileDir, {
    channel,
    headless,
    viewport: null,
    locale: "zh-CN",
    args: ["--start-maximized", "--no-proxy-server"],
  });
  const pages = context.pages();
  for (let i = 1; i < pages.length; i += 1) {
    await pages[i].close().catch(() => {});
  }
  return { context, page: pages[0] ?? await context.newPage() };
}

async function exposeXhsApi(page) {
  const result = await page.evaluate(() => {
    if (!window.__codexWebpackRequire && window.webpackChunkxhs_pc_web) {
      window.webpackChunkxhs_pc_web.push([[Math.floor(Math.random() * 1e9)], {}, (req) => {
        window.__codexWebpackRequire = req;
      }]);
    }
    try {
      const api = window.__codexWebpackRequire?.(25717);
      return {
        ok: Boolean(api),
        exports: api ? Object.keys(api).sort() : [],
      };
    } catch (error) {
      return { ok: false, error: String(error) };
    }
  });
  if (!result.ok) {
    throw new Error(`Could not expose XHS webpack API. Exports: ${(result.exports ?? []).join(", ")}`);
  }
  return result;
}

async function callApi(page, exportName, argsForCall) {
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      return await page.evaluate(async ({ exportName, argsForCall }) => {
        if (!window.__codexWebpackRequire && window.webpackChunkxhs_pc_web) {
          window.webpackChunkxhs_pc_web.push([[Math.floor(Math.random() * 1e9)], {}, (req) => {
            window.__codexWebpackRequire = req;
          }]);
        }
        const api = window.__codexWebpackRequire?.(25717);
        if (!api?.[exportName]) {
          return { ok: false, error: { message: `Missing XHS API export: ${exportName}`, exports: api ? Object.keys(api) : [] } };
        }
        try {
          const data = await api[exportName](...argsForCall);
          return { ok: true, data };
        } catch (error) {
          return {
            ok: false,
            error: {
              name: error?.name,
              message: error?.message,
              code: error?.code,
              status: error?.status,
              data: error?.data,
              string: String(error),
            },
          };
        }
      }, { exportName, argsForCall });
    } catch (error) {
      if (attempt === 3) {
        return { ok: false, error: { message: error.message, string: String(error) } };
      }
      await page.waitForLoadState("domcontentloaded", { timeout: 15000 }).catch(() => {});
      await new Promise((resolve) => setTimeout(resolve, 1200 * attempt));
    }
  }
  return { ok: false, error: { message: "XHS API call failed" } };
}

function isBusinessOk(result) {
  if (!result?.ok) return false;
  const data = result.data;
  if (!data) return true;
  if (data.success === false) return false;
  if (typeof data.code === "number" && data.code !== 0) return false;
  return true;
}

function normalizeError(result) {
  if (!result) return "unknown";
  if (result.error?.message) return result.error.message;
  if (result.error?.data) return JSON.stringify(result.error.data);
  if (result.data?.msg) return result.data.msg;
  if (result.data) return JSON.stringify(result.data);
  return String(result);
}

async function gotoProfile(page, { userId, profileUrl, tab = "fav", subTab = "board" }) {
  const url = profileUrl || `${XHS_HOME}/user/profile/${userId}?tab=${tab}&subTab=${subTab}`;
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForLoadState("networkidle", { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(2500);
  await exposeXhsApi(page);
}

async function listBoards(page, userId) {
  const boards = [];
  const seen = new Set();
  for (let pageNum = 1; pageNum <= 20; pageNum += 1) {
    const result = await callApi(page, "yC", [{
      params: {
        userId,
        page: pageNum,
        num: 30,
        imageFormats: DEFAULT_IMAGE_FORMATS,
        xsecToken: "",
        xsecSource: "",
      },
    }]);
    if (!isBusinessOk(result)) throw new Error(`Failed to list boards: ${normalizeError(result)}`);
    const pageBoards = result.data?.boards ?? [];
    for (const board of pageBoards) {
      if (!board?.id || seen.has(board.id)) continue;
      seen.add(board.id);
      boards.push(board);
    }
    if (pageBoards.length < 30) break;
  }
  return boards;
}

async function getBoardNotesFirstPage(page, boardId, num = 30) {
  const result = await callApi(page, "Ks", [{
    params: {
      boardId,
      num,
      cursor: "",
      imageFormats: DEFAULT_IMAGE_FORMATS,
      xsecToken: "",
      xsecSource: "",
    },
  }]);
  if (!isBusinessOk(result)) throw new Error(`Failed to read board notes: ${normalizeError(result)}`);
  return result.data?.notes ?? [];
}

async function createBoard(page, { name, desc = "", privacy = 1 }) {
  const result = await callApi(page, "xh", [{ name, desc, privacy }]);
  if (!isBusinessOk(result)) throw new Error(`Failed to create board "${name}": ${normalizeError(result)}`);
  return result.data ?? {};
}

async function moveNote(page, { noteId, targetBoardId, sourceBoardId = "" }) {
  const payload = sourceBoardId
    ? { source_board_id: sourceBoardId, target_board_id: targetBoardId, notes_id: noteId }
    : { target_board_id: targetBoardId, notes_id: noteId };
  let lastResult = null;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    lastResult = await callApi(page, "d0", [payload]);
    if (isBusinessOk(lastResult)) return { ok: true, attempt, payload, result: lastResult };
    await new Promise((resolve) => setTimeout(resolve, 900 * attempt));
  }
  return { ok: false, attempt: 3, payload, result: lastResult, error: normalizeError(lastResult) };
}

function inferAlbumOrder(classification) {
  if (Array.isArray(classification.album_order)) return classification.album_order;
  if (Array.isArray(classification.albumOrder)) return classification.albumOrder;
  if (classification.albums && typeof classification.albums === "object") return Object.keys(classification.albums);
  const counts = new Map();
  for (const item of classification.assignments ?? []) {
    counts.set(item.album, (counts.get(item.album) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([name]) => name);
}

function albumDescriptions(classification) {
  return classification.album_descriptions ?? classification.albumDescriptions ?? {};
}

function buildWorkItems(classification, albumOrder) {
  const byAlbum = new Map(albumOrder.map((name) => [name, []]));
  for (const assignment of classification.assignments ?? []) {
    if (!assignment.note_id || !assignment.album) continue;
    if (!byAlbum.has(assignment.album)) byAlbum.set(assignment.album, []);
    byAlbum.get(assignment.album).push(assignment);
  }
  const items = [];
  for (const album of albumOrder) {
    const albumItems = (byAlbum.get(album) ?? []).slice()
      .sort((a, b) => (Number(b.order) || 0) - (Number(a.order) || 0));
    items.push(...albumItems);
  }
  return items;
}

function plannedCounts(classification, albumOrder) {
  const counts = Object.fromEntries(albumOrder.map((album) => [album, 0]));
  for (const item of classification.assignments ?? []) {
    counts[item.album] = (counts[item.album] ?? 0) + 1;
  }
  return counts;
}

function writeReport({ reportPath, classification, albumOrder, finalBoards, progress, fixedMoves = [], failures = [] }) {
  const counts = plannedCounts(classification, albumOrder);
  const boardByName = new Map(finalBoards.map((board) => [board.name, board]));
  const totalPlanned = albumOrder.reduce((sum, name) => sum + (counts[name] ?? 0), 0);
  const totalActual = albumOrder.reduce((sum, name) => sum + (Number(boardByName.get(name)?.total) || 0), 0);
  const processed = Object.values(progress.processed ?? {});
  const failed = processed.filter((item) => item.status === "failed");
  const allFailures = [...failed, ...failures];

  const lines = [];
  lines.push("# XHS Favorites Organization Report");
  lines.push("");
  lines.push(`Generated at: ${new Date().toLocaleString("zh-CN", { hour12: false })}`);
  lines.push(`Readable favorites: ${classification.source_count ?? classification.sourceCount ?? classification.assignments?.length ?? "unknown"}`);
  lines.push(`Expected favorites shown by XHS: ${classification.expected_count ?? classification.expectedCount ?? "unknown"}`);
  lines.push(`Target album total: ${totalActual}/${totalPlanned}`);
  lines.push(`Moved from existing albums with source_board_id: ${fixedMoves.length}`);
  lines.push(`Failures: ${allFailures.length}`);
  lines.push("");
  lines.push("## Album Totals");
  lines.push("");
  lines.push("| Album | Planned | XHS Total | Diff | Status |");
  lines.push("|---|---:|---:|---:|---|");
  for (const name of albumOrder) {
    const planned = counts[name] ?? 0;
    const actual = Number(boardByName.get(name)?.total) || 0;
    const diff = actual - planned;
    lines.push(`| ${String(name).replaceAll("|", " ")} | ${planned} | ${actual} | ${diff} | ${diff === 0 ? "complete" : "review"} |`);
  }
  if (allFailures.length) {
    lines.push("");
    lines.push("## Failures");
    lines.push("");
    lines.push("| Note ID | Album | Title | Error |");
    lines.push("|---|---|---|---|");
    for (const item of allFailures.slice(0, 100)) {
      lines.push(`| ${item.note_id} | ${String(item.album ?? item.target_album ?? "").replaceAll("|", " ")} | ${String(item.title ?? "").replaceAll("|", " ")} | ${String(item.error ?? "").replaceAll("|", " ")} |`);
    }
  }
  fs.mkdirSync(path.dirname(reportPath), { recursive: true });
  fs.writeFileSync(reportPath, `${lines.join("\n")}\n`, "utf8");
}

async function collectCommand(options) {
  const profileDir = resolvePath(requireOpt(options, "profile-dir"));
  const profileUrl = requireOpt(options, "profile-url");
  const output = resolvePath(opt(options, "output", "work/xhs_all_favorites_list.json"));
  const expectedCount = Number(opt(options, "expected-count", "999999"));
  const maxRounds = Number(opt(options, "max-rounds", "420"));
  const channel = opt(options, "browser-channel", "msedge");
  const playwrightModule = opt(options, "playwright-module", "");
  const notes = [];
  const seen = new Set();
  let lastResponseAt = Date.now();
  let responseCount = 0;

  const { context, page } = await openBrowser({ profileDir, channel, playwrightModule });
  page.on("response", async (response) => {
    if (!response.url().includes("/api/sns/web/v2/note/collect/page")) return;
    responseCount += 1;
    lastResponseAt = Date.now();
    try {
      const json = await response.json();
      const added = appendNotes(notes, seen, json?.data?.notes ?? []);
      console.log(`collect response ${responseCount}: +${added}, total=${notes.length}, has_more=${json?.data?.has_more}`);
    } catch (error) {
      console.log(`failed to read collect response: ${error.message}`);
    }
  });

  await page.goto(profileUrl, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForLoadState("networkidle", { timeout: 30000 }).catch(() => {});
  await page.evaluate(() => {
    history.scrollRestoration = "manual";
    window.scrollTo(0, 0);
    document.querySelectorAll("*").forEach((el) => {
      if (el.scrollTop) el.scrollTop = 0;
    });
  }).catch(() => {});
  await page.waitForTimeout(2500);

  let stagnantRounds = 0;
  let lastCount = notes.length;
  for (let round = 1; round <= maxRounds && notes.length < expectedCount; round += 1) {
    await page.mouse.wheel(0, 1900);
    await page.waitForTimeout(900);
    if (notes.length === lastCount) {
      stagnantRounds += 1;
    } else {
      stagnantRounds = 0;
      lastCount = notes.length;
      console.log(`scroll ${round}: ${notes.length}/${expectedCount}`);
    }
    if (stagnantRounds >= 24 && Date.now() - lastResponseAt > 12000) break;
  }

  await fsp.mkdir(path.dirname(output), { recursive: true });
  await fsp.writeFile(output, JSON.stringify({
    collected_at: new Date().toISOString(),
    expectedCount,
    count: notes.length,
    notes,
  }, null, 2), "utf8");
  await context.close();
  console.log(JSON.stringify({ output, count: notes.length, expectedCount }, null, 2));
}

async function boardsCommand(options) {
  const profileDir = resolvePath(requireOpt(options, "profile-dir"));
  const userId = requireOpt(options, "user-id");
  const output = resolvePath(opt(options, "output", "work/xhs_boards.json"));
  const channel = opt(options, "browser-channel", "msedge");
  const playwrightModule = opt(options, "playwright-module", "");
  const { context, page } = await openBrowser({ profileDir, channel, playwrightModule });
  await gotoProfile(page, { userId, tab: "fav", subTab: "board" });
  const boards = await listBoards(page, userId);
  const boardNotes = [];
  for (const board of boards) {
    const notes = await getBoardNotesFirstPage(page, board.id, 30);
    boardNotes.push({ board, firstPageNotes: notes });
  }
  writeJson(output, { generated_at: new Date().toISOString(), boards, boardNotes });
  await context.close();
  console.log(JSON.stringify({
    output,
    boards: boards.map((board) => ({ name: board.name, id: board.id, total: board.total, privacy: board.privacy })),
  }, null, 2));
}

async function organizeCommand(options) {
  const profileDir = resolvePath(requireOpt(options, "profile-dir"));
  const userId = requireOpt(options, "user-id");
  const classificationPath = resolvePath(requireOpt(options, "classification"));
  const progressPath = resolvePath(opt(options, "progress", "work/xhs_organize_progress.json"));
  const reportPath = resolvePath(opt(options, "report", "outputs/xhs_favorites_organization_report.md"));
  const channel = opt(options, "browser-channel", "msedge");
  const playwrightModule = opt(options, "playwright-module", "");
  const limit = options.limit ? Number(options.limit) : Infinity;
  const delayMs = Number(opt(options, "delay", "350"));
  const privacy = Number(opt(options, "privacy", "1"));
  const fixFromExisting = opt(options, "fix-from-existing", "")
    .split(",")
    .map((name) => cleanText(name))
    .filter(Boolean);
  // XHS API 现在必须传 source_board_id 才会真的移动笔记（不传 API 返回空对象但不执行）。
  // 默认 buildWorkItems 模式下无法自动判断每条笔记的源专辑，调用方可通过此参数指定一个全局默认源。
  // 例：--default-source-board-id=68a16e200000000000000000 表示所有移动都从该专辑移出（ID 仅为示例，请用 boards 命令查询真实的源专辑 ID）。
  const defaultSourceBoardId = opt(options, "default-source-board-id", "");

  const classification = readJson(classificationPath);
  const albumOrder = inferAlbumOrder(classification);
  const descriptions = albumDescriptions(classification);
  const progress = readJson(progressPath, {
    generated_at: new Date().toISOString(),
    processed: {},
    created_boards: [],
  });
  progress.updated_at = new Date().toISOString();
  progress.classification = classificationPath;
  progress.processed ??= {};
  writeJson(progressPath, progress);

  const { context, page } = await openBrowser({ profileDir, channel, playwrightModule });
  await gotoProfile(page, { userId, tab: "fav", subTab: "board" });

  let boards = await listBoards(page, userId);
  let boardByName = new Map(boards.map((board) => [board.name, board]));
  for (const name of albumOrder) {
    if (boardByName.has(name)) continue;
    await createBoard(page, {
      name,
      desc: descriptions[name] ?? "Organized from XHS favorites.",
      privacy,
    });
    progress.created_boards.push({ name, created_at: new Date().toISOString(), privacy });
    writeJson(progressPath, progress);
    await page.waitForTimeout(900);
    boards = await listBoards(page, userId);
    boardByName = new Map(boards.map((board) => [board.name, board]));
    console.log(`created board: ${name}`);
  }

  const missingBoards = albumOrder.filter((name) => !boardByName.has(name));
  if (missingBoards.length) throw new Error(`Missing boards: ${missingBoards.join(", ")}`);

  const workItems = buildWorkItems(classification, albumOrder);
  let touched = 0;
  for (const item of workItems) {
    if (touched >= limit) break;
    const noteId = item.note_id;
    const existing = progress.processed[noteId];
    if (existing?.status === "success") continue;
    const targetBoard = boardByName.get(item.album);
    touched += 1;
    const move = await moveNote(page, {
      noteId,
      targetBoardId: targetBoard.id,
      sourceBoardId: defaultSourceBoardId || undefined,
    });
    progress.processed[noteId] = {
      status: move.ok ? "success" : "failed",
      note_id: noteId,
      album: item.album,
      board_id: targetBoard.id,
      source_board_id: defaultSourceBoardId || "",
      order: item.order,
      title: item.title,
      error: move.ok ? "" : move.error,
      updated_at: new Date().toISOString(),
    };
    if (touched % 25 === 0 || !move.ok) console.log(`progress: ${Object.keys(progress.processed).length}/${workItems.length}`);
    writeJson(progressPath, progress);
    await page.waitForTimeout(delayMs);
  }

  const fixedMoves = [];
  const fixFailures = [];
  if (fixFromExisting.length) {
    boards = await listBoards(page, userId);
    boardByName = new Map(boards.map((board) => [board.name, board]));
    const assignmentById = new Map((classification.assignments ?? []).map((item) => [item.note_id, item]));
    for (const sourceName of fixFromExisting) {
      const sourceBoard = boardByName.get(sourceName);
      if (!sourceBoard) continue;
      const notes = await getBoardNotesFirstPage(page, sourceBoard.id, 30);
      for (const note of notes) {
        const noteId = noteIdFrom(note);
        const assignment = assignmentById.get(noteId);
        if (!assignment) continue;
        const targetBoard = boardByName.get(assignment.album);
        if (!targetBoard || targetBoard.id === sourceBoard.id) continue;
        const move = await moveNote(page, {
          noteId,
          sourceBoardId: sourceBoard.id,
          targetBoardId: targetBoard.id,
        });
        const record = {
          note_id: noteId,
          source_album: sourceName,
          target_album: assignment.album,
          album: assignment.album,
          title: assignment.title,
          error: move.ok ? "" : move.error,
        };
        if (move.ok) {
          fixedMoves.push(record);
          progress.processed[noteId] = {
            status: "success",
            note_id: noteId,
            album: assignment.album,
            board_id: targetBoard.id,
            source_board_id: sourceBoard.id,
            order: assignment.order,
            title: assignment.title,
            fixed_from_existing_board: true,
            updated_at: new Date().toISOString(),
          };
        } else {
          fixFailures.push(record);
        }
        writeJson(progressPath, progress);
        await page.waitForTimeout(delayMs);
      }
    }
  }

  const finalBoards = await listBoards(page, userId);
  progress.updated_at = new Date().toISOString();
  progress.final_board_totals = Object.fromEntries(finalBoards.map((board) => [board.name, {
    id: board.id,
    total: board.total,
    privacy: board.privacy,
  }]));
  progress.fixed_existing_board_moves = fixedMoves;
  progress.fixed_existing_board_failures = fixFailures;
  writeJson(progressPath, progress);
  writeReport({ reportPath, classification, albumOrder, finalBoards, progress, fixedMoves, failures: fixFailures });
  await context.close();
  console.log(JSON.stringify({
    reportPath,
    progressPath,
    targetTotals: Object.fromEntries(albumOrder.map((name) => [name, progress.final_board_totals[name]?.total ?? null])),
    fixedExisting: fixedMoves.length,
    failures: Object.values(progress.processed).filter((item) => item.status === "failed").length + fixFailures.length,
  }, null, 2));
}

async function main() {
  const { command, options } = parseArgs(process.argv);
  if (!command || command === "help") {
    console.log(`Usage:
  node xhs_favorites_tool.mjs collect --profile-dir=work/xhs-profile --profile-url=<url> --expected-count=2000 --output=work/xhs_all_favorites_list.json
  node xhs_favorites_tool.mjs boards --profile-dir=work/xhs-profile --user-id=<id> --output=work/xhs_boards.json
  node xhs_favorites_tool.mjs organize --profile-dir=work/xhs-profile --user-id=<id> --classification=work/xhs_album_classification.json --report=outputs/xhs_report.md --fix-from-existing=MBA,工作技巧

Optional:
  --playwright-module=work/playwright-cli/node_modules/playwright
`);
    return;
  }
  if (command === "collect") return collectCommand(options);
  if (command === "boards") return boardsCommand(options);
  if (command === "organize") return organizeCommand(options);
  throw new Error(`Unknown command: ${command}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
