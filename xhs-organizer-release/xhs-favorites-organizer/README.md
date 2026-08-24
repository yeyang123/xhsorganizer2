# XHS Favorites Organizer

> A Codex skill that organizes Xiaohongshu / XHS favorites into albums with Playwright browser automation.

把堆成山的小红书收藏夹，交给 Codex 自动读取、分类、创建专辑、批量归档，并生成核对报告。

## Why This Exists

小红书收藏很好用，但收藏多了以后很难再找回真正有用的内容。这个项目把一次真实整理流程做成了可复用的 Codex skill：

- 读取网页端可访问的收藏笔记
- 让 Codex 按内容生成或执行分类方案
- 自动创建缺失专辑
- 批量移动收藏笔记到目标专辑
- 处理旧专辑里的笔记迁移
- 保存进度，支持中断后续跑
- 生成最终核对报告

真实跑通案例：

```text
1495 readable favorites organized
19 target albums
0 failed moves
```

## Quick Start

Copy the `xhs-favorites-organizer` folder into your Codex skills directory.

Windows:

```powershell
%USERPROFILE%\.codex\skills\xhs-favorites-organizer
```

macOS / Linux:

```bash
~/.codex/skills/xhs-favorites-organizer
```

Then start a new Codex conversation and ask:

```text
Use $xhs-favorites-organizer to organize my Xiaohongshu favorites into albums.
```

中文也可以：

```text
用 $xhs-favorites-organizer 整理我的小红书收藏。先生成分类方案给我确认，再移动。
```

## Example Prompts

```text
用 $xhs-favorites-organizer 读取我的小红书收藏，先生成分类方案和报告，不要移动笔记。
```

```text
用 $xhs-favorites-organizer 把我的小红书收藏按这些专辑整理：
旅行、自驾、AI效率、职场、装修、美食、购物、摄影、学习、健康、婚礼、生活杂项。
先生成方案给我确认，然后再移动。
```

```text
Use $xhs-favorites-organizer to classify my XHS favorites, create private albums, move readable notes, and generate a verification report.
```

## Requirements

- A logged-in Xiaohongshu / XHS web account
- Codex with filesystem access
- Playwright available in the task workspace
- A Chromium-based browser such as Edge or Chrome

If Playwright is not installed yet, ask Codex to install it before running the skill.

## How It Works

The skill uses Playwright to operate the logged-in XHS web app. It listens to the favorites list API while scrolling, creates a classification JSON, then uses XHS web's internal board operations to create albums and move notes.

Important implementation details are documented in:

- `xhs-favorites-organizer/references/data-format.md`
- `xhs-favorites-organizer/references/xhs-flow-notes.md`

## Safety

This repository does not contain accounts, cookies, tokens, browser profiles, or personal favorite data.

By default, the skill:

- does not delete albums
- does not uncollect notes
- does not change existing album privacy
- creates new albums as private
- keeps progress files so work can resume after interruption

Users are responsible for following Xiaohongshu's terms and platform rules.

## Advanced CLI

Usually Codex runs these commands for you. They are exposed for debugging and reproducible workflows.

Collect readable favorites:

```bash
node <skill-dir>/scripts/xhs_favorites_tool.mjs collect \
  --profile-dir=work/xhs-edge-profile \
  --profile-url=https://www.xiaohongshu.com/user/profile/<userId>?tab=fav&subTab=note \
  --expected-count=<displayed-count> \
  --output=work/xhs_all_favorites_list.json
```

List existing albums:

```bash
node <skill-dir>/scripts/xhs_favorites_tool.mjs boards \
  --profile-dir=work/xhs-edge-profile \
  --user-id=<userId> \
  --output=work/xhs_boards.json
```

Organize into albums:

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

If notes are already stuck in old albums, add:

```bash
--fix-from-existing=MBA,工作技巧
```

## Repository Structure

```text
xhs-favorites-organizer/
  SKILL.md
  agents/openai.yaml
  scripts/xhs_favorites_tool.mjs
  references/data-format.md
  references/xhs-flow-notes.md
```

## Roadmap

- Add more robust UI fallback flows for future XHS web changes
- Add sample classification templates
- Add English-only README section for broader sharing
- Add screenshots or demo GIFs

## License

MIT
