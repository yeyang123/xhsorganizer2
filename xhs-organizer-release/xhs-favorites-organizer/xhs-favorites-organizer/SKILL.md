---
name: xhs-favorites-organizer
description: Organize Xiaohongshu/XHS/小红书 favorites into albums/boards with Playwright browser automation. Use when the user asks to read or export XHS favorites, classify saved notes, create albums/专辑, move favorites into albums, fix notes stuck in old albums, verify album totals, or package/share the workflow for other XHS accounts.
---

# XHS Favorites Organizer

Use this skill to turn a XHS favorites collection into a classified album structure and execute the moves safely through the logged-in web app.

## Core Workflow

1. **Set up Playwright in the current workspace.**
   - Prefer a workspace-local install such as `work/playwright-cli`.
   - Use a persistent browser profile under `work/` so the user can log in once.
   - Use Edge/Chrome with `--no-proxy-server` if XHS closes connections.

2. **Open the user's XHS profile favorites page.**
   - Ask the user to log in only if the browser is not already logged in.
   - Capture the profile user id from `https://www.xiaohongshu.com/user/profile/<userId>`.
   - Record the displayed total favorites count and the web-readable count separately.

3. **Collect the readable favorites list.**
   - Use `scripts/xhs_favorites_tool.mjs collect`.
   - The script listens for `/api/sns/web/v2/note/collect/page` responses while scrolling.
   - Save the result as `work/xhs_all_favorites_list.json`.
   - If XHS displays more favorites than the web API yields, state the gap and continue only with the readable list unless the user asks for a different source.

4. **Create a classification JSON.**
   - If the user gives album names, use exactly those names.
   - Otherwise draft sensible album names from the note titles, authors, tags, and details.
   - Save the plan as `work/xhs_album_classification.json`.
   - Follow the schema in `references/data-format.md`.

5. **Review existing albums before moving.**
   - Run `scripts/xhs_favorites_tool.mjs boards` to list existing board ids, totals, names, and privacy.
   - Preserve existing album privacy by default. Create new albums as private unless the user asks for public albums.
   - Identify old/source albums whose notes should be migrated into new target albums.

6. **Organize into target albums.**
   - Run `scripts/xhs_favorites_tool.mjs organize`.
   - The normal move payload is `target_board_id + notes_id`.
   - For notes already inside another album, pass `--fix-from-existing=<album names>` so the script uses `source_board_id + target_board_id + notes_id`.
   - Keep the progress JSON. The process is resumable and skips successful notes.

7. **Verify and report.**
   - Trust the board-list `total` values for final album counts; first-page board-note reads can undercount large albums.
   - Compare each target album's XHS total with the classification plan.
   - Save a user-facing report under `outputs/`.

## Script Commands

Run from the user's task workspace after installing Playwright:

```bash
node <skill-dir>/scripts/xhs_favorites_tool.mjs collect \
  --profile-dir=work/xhs-edge-profile \
  --profile-url=https://www.xiaohongshu.com/user/profile/<userId>?tab=fav&subTab=note \
  --expected-count=<displayed-count> \
  --output=work/xhs_all_favorites_list.json
```

```bash
node <skill-dir>/scripts/xhs_favorites_tool.mjs boards \
  --profile-dir=work/xhs-edge-profile \
  --user-id=<userId> \
  --output=work/xhs_boards.json
```

```bash
node <skill-dir>/scripts/xhs_favorites_tool.mjs organize \
  --profile-dir=work/xhs-edge-profile \
  --user-id=<userId> \
  --classification=work/xhs_album_classification.json \
  --progress=work/xhs_organize_progress.json \
  --report=outputs/xhs_favorites_organization_report.md \
  --privacy=1 \
  --delay=350
```

Add `--fix-from-existing=MBA,工作技巧` when notes must be moved out of already-created albums.

## Safety Rules

- Never delete albums, uncollect notes, or change existing album privacy unless the user explicitly asks.
- Do not run the full move before a small test batch succeeds.
- Keep progress files and reports so work can resume after browser refreshes or network errors.
- Use `--limit=<n>` for test batches.
- If XHS changes its internal API and `note/move` stops working, use the UI fallback in `references/xhs-flow-notes.md` to rediscover the payload.

## References

- Read `references/data-format.md` before writing or consuming a classification file.
- Read `references/xhs-flow-notes.md` when debugging XHS API behavior, old-album migration, or UI fallback.
