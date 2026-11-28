# 小红书收藏自动整理工具

自动抓取小红书网页版收藏，借助 AI 生成个性化分类方案，一键归档到专辑。

## 工作原理

```
扫码登录 → 抓取全部收藏 → AI 分析标题生成分类 → 自动创建专辑并移动笔记
```

支持两种 AI 分类方式：
- **自动模式**：调用大模型 API，全自动生成分类方案（需 API Key）
- **手动模式**：提取标题列表，交给任意 AI 助手（ChatGPT / Claude / Trae 等）生成分类

## 前置要求

- [Node.js](https://nodejs.org/) 18+（需支持 `fetch` 和顶层 `await`）
- Microsoft Edge 浏览器（Playwright 自动化用）

## 安装

```bash
git clone <仓库地址>
cd xhs-organizer
npm install
npx playwright install msedge
```

## 获取 API Key（自动模式需要）

项目支持 OpenAI / DeepSeek / 任何 OpenAI 兼容接口。

### 方式一：DeepSeek（推荐，便宜）

1. 打开 [https://platform.deepseek.com](https://platform.deepseek.com)
2. 注册并登录
3. 点击左侧「API Keys」→「创建 API Key」
4. 复制 `sk-` 开头的 Key
5. 充值至少 ¥1（1 元约可分类上万条收藏）

```bash
# 设置环境变量
# Windows PowerShell:
$env:AI_API_KEY = "sk-你的key"
$env:AI_BASE_URL = "https://api.deepseek.com"

# Linux / macOS:
export AI_API_KEY="sk-你的key"
export AI_BASE_URL="https://api.deepseek.com"
```

### 方式二：OpenAI

1. 打开 [https://platform.openai.com/api-keys](https://platform.openai.com/api-keys)
2. 创建 API Key
3. 设置环境变量：

```bash
export AI_API_KEY="sk-你的key"
export AI_BASE_URL="https://api.openai.com"
export AI_MODEL="gpt-4o"
```

### 方式三：其他兼容服务

任何兼容 OpenAI `/v1/chat/completions` 接口的服务均可：

```bash
export AI_API_KEY="你的key"
export AI_BASE_URL="https://你的服务地址"
export AI_MODEL="模型名"
```

> 不设置 API Key 也能用，走手动模式（见下文）。

## 使用方法

### 自动模式（推荐，需 API Key）

```bash
# 1. 扫码登录（首次）
node run.mjs login

# 2. 抓取收藏
node run.mjs collect

# 3. AI 自动分类
node run.mjs ai-classify

# 4. 小批量测试归档
node run.mjs organize --limit=5

# 5. 全量归档
node run.mjs organize
```

**一键全流程：**

```bash
# 需先设置 AI_API_KEY 环境变量
node run.mjs all
```

### 手动模式（无需 API Key）

```bash
# 1. 扫码登录
node run.mjs login

# 2. 抓取收藏
node run.mjs collect

# 3. 提取标题列表
node run.mjs analyze

# 4. 打开 work/xhs_titles.txt，把内容复制到任意 AI 助手，对它说：
#    "这是我小红书的所有收藏标题，请帮我归纳出 20-30 个专辑分类，
#     每个专辑给出名称、描述和匹配关键词，写成 classify.mjs 的格式"
#    参考 classify.mjs 的结构，用 AI 生成的结果替换 albums 数组

# 5. 生成分类方案
node run.mjs classify

# 6. 测试 + 全量归档
node run.mjs organize --limit=5
node run.mjs organize
```

## 通过 AI Agent 调用 Skill（第三种方式）

除了自动模式（API Key）和手动模式（复制标题到聊天窗口），本项目还内置了一个 **Skill 定义**，支持 AI Agent 直接调用。

### 什么是 Skill

Skill 是一种 AI Agent 能理解的工作流定义文件。本项目在 `xhs-favorites-organizer/` 目录下包含了完整的 skill 包：

| 文件 | 作用 |
|---|---|
| `SKILL.md` | Skill 定义，描述整理收藏的完整流程和安全规则 |
| `agents/openai.yaml` | Agent 配置，定义默认触发 prompt |
| `scripts/xhs_favorites_tool.mjs` | 底层自动化脚本（collect/boards/organize） |
| `references/data-format.md` | 分类 JSON 数据格式说明 |
| `references/xhs-flow-notes.md` | XHS 内部 API 调试笔记和 UI 兜底方案 |

### 使用方式

如果你使用支持 skill 的 AI Agent（如 Trae、Codex、Claude 等），只需对它说：

```
帮我整理小红书收藏
```

或更具体：

```
帮我整理小红书收藏，先抓取全部收藏，然后分类归档到专辑
```

AI Agent 会自动读取 `SKILL.md`，按以下流程执行：

1. 启动 Playwright 浏览器，引导你扫码登录
2. 抓取全部收藏笔记
3. 分析标题，生成分类方案
4. 创建专辑并移动笔记
5. 验证归档结果，生成报告

### Skill vs 命令行

| 对比 | Skill（AI Agent） | 命令行（run.mjs） |
|---|---|---|
| 谁执行 | AI Agent 全程自动 | 用户手动敲命令 |
| 分类方式 | AI 直接分析，无需 API Key | 需 API Key 或手动交给 AI |
| 适用场景 | 有 AI Agent 环境 | 普通命令行环境 |
| 灵活性 | AI 可处理异常和调整 | 固定流程 |

三种方式可以根据你的环境选择：
- **有 AI Agent** → 直接说"整理小红书收藏"
- **有 API Key** → `node run.mjs all`
- **都没有** → 手动 `analyze` + 复制标题给 AI 聊天窗口

## 命令一览

| 命令 | 作用 | 需要 API Key |
|---|---|:---:|
| `node run.mjs login` | 扫码登录，保存登录态 | 否 |
| `node run.mjs collect` | 抓取全部收藏 | 否 |
| `node run.mjs analyze` | 提取标题列表到 `work/xhs_titles.txt` | 否 |
| `node run.mjs ai-classify` | 调用大模型 API 自动生成分类 | 是 |
| `node run.mjs classify` | 按关键词规则生成本地分类方案 | 否 |
| `node run.mjs organize` | 归档笔记到专辑（断点续跑） | 否 |
| `node run.mjs boards` | 列出现有专辑 | 否 |
| `node run.mjs all` | 抓取 → AI分类 → 归档 一键 | 是 |

`organize` 支持额外参数：
- `--limit=N`：只处理前 N 条（测试用）
- `--delay=500`：移动间隔毫秒数（默认 400）
- `--default-source-board-id=<专辑ID>`：指定笔记的源专辑 ID（细分已有专辑时必填，见下文）

### 细分现有专辑（如"生活杂项"太大）

当某个专辑（如"生活杂项"）积累太多笔记时，可以细分到更具体的子专辑：

```bash
# 1. 修改 work/xhs_album_classification.json
#    把要细分的笔记 album 字段改成新专辑名
#    在 album_order 数组末尾加上新专辑名
#    在 album_descriptions 加上新专辑描述

# 2. 先跑 boards 命令拿到源专辑的 board_id
node run.mjs boards
#    输出里找到源专辑的 id（如 "生活杂项" 的 id 是 6a8816e2...）

# 3. 跑 organize 传 --default-source-board-id 从源专辑移出
node run.mjs organize --default-source-board-id=<源专辑id>

# 4. organize 会自动创建新专辑并移动笔记
```

> **重要**：XHS API 现在要求移动笔记必须传 `source_board_id` 才会真的执行（不传 API 返回空对象但不操作）。
> 新收藏的笔记（不在任何具体专辑里）不需要传，但已在具体专辑里的笔记必须传。

## AI 分类原理

采用 **AI 生成规则 + 本地匹配** 的混合方式，只需一次 API 调用：

1. `ai-classify.mjs` 把所有收藏标题发给大模型
2. 大模型返回 20-30 个专辑 + 每个专辑的匹配关键词
3. 脚本自动生成 `classify.mjs`（关键词规则文件）
4. 本地按关键词匹配分类（不再调用 API）
5. `organize` 按分类方案创建专辑并移动笔记

这种方式**成本极低**：无论多少条收藏，只需一次 API 调用（约几百 token 输出）。

`classify.mjs` 的核心结构：

```javascript
const albums = [
  { name: "专辑名", desc: "描述", kws: ["关键词1", "关键词2"] },
  // ... 最后一个是兜底分类，kws 为空数组
];

function classify(note) {
  const text = (note.title + " " + note.author).toLowerCase();
  for (const album of albums) {
    for (const kw of album.kws) {
      if (text.includes(kw)) return album.name;
    }
  }
  return "生活杂项"; // 兜底
}
```

## 项目结构

```
xhs-organizer/
├── run.mjs              # 一键入口脚本
├── login.mjs            # 扫码登录
├── collect.mjs          # (在 xhs-favorites-organizer 内) 抓取收藏
├── ai-classify.mjs      # AI 自动生成分类方案（需 API Key）
├── classify.mjs         # 关键词分类规则（AI 生成或手动编写）
├── analyze.mjs          # 提取标题列表（手动模式用）
├── package.json
├── .gitignore
├── xhs-favorites-organizer/   # 核心浏览器自动化工具
│   └── scripts/
│       └── xhs_favorites_tool.mjs   # collect / boards / organize
└── work/                # 运行时数据（已 gitignore）
    ├── xhs-edge-profile/              # 浏览器登录态
    ├── xhs_login.json                # 用户信息
    ├── xhs_all_favorites_list.json   # 抓取的收藏
    ├── xhs_titles.txt                # 标题列表
    ├── xhs_album_classification.json # 分类方案
    └── xhs_organize_progress.json    # 归档进度
```

## 特性

- **持久化登录**：浏览器 profile 保存登录态，只需扫码一次
- **断点续跑**：`organize` 记录进度，中断后重跑自动跳过已处理笔记
- **两种分类模式**：API 自动分类 或 手动交给 AI 聊天窗口
- **混合架构**：AI 生成规则 + 本地关键词匹配，API 调用成本极低
- **小批量测试**：`organize --limit=N` 先测少量再全量
- **兜底分类**：匹配不上的笔记归入"生活杂项"，不会丢失
- **细分大专辑**：`--default-source-board-id` 支持把"生活杂项"等大专辑细分到更具体的子专辑
- **隐私安全**：所有个人数据在 `work/` 目录，已被 `.gitignore` 忽略

## 注意事项

- 小红书可能对敏感专辑名风控（如含"维权"等词），创建失败时改名重试
- 大量归档时保持 400ms+ 延迟避免触发限流
- 如 XHS 更新导致 webpack 模块号变化，需更新 `xhs_favorites_tool.mjs` 中的模块号（当前为 25717）
- 登录态过期后重新运行 `node run.mjs login`
- `classify.mjs` 中包含你的个人分类，发布时请注意替换为通用模板

## 环境变量

| 变量 | 默认值 | 说明 |
|---|---|---|
| `AI_API_KEY` | - | API 密钥（必填，自动模式） |
| `AI_BASE_URL` | `https://api.deepseek.com` | API 地址 |
| `AI_MODEL` | `deepseek-chat` | 模型名称 |

也可通过命令行参数指定：

```bash
node run.mjs ai-classify --api-key=sk-xxx --base-url=https://api.openai.com --model=gpt-4o
```

## License

MIT
