# Plugin-crew-quota · 安装指南 / Setup

[中文](#中文) · [English](#english) · [首页 / Home](README.md) · [隐私 / Privacy](SECURITY.md)

## 中文

### 安装与自检

准备 [Node.js 24 LTS](https://nodejs.org/) 和至少一款支持本机技能的应用。请从 [发布页](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/latest) 下载带项目名的 ZIP，完整解压。网页聊天窗口无法运行这些本地脚本。

Windows 打开 `install-windows.cmd`，Mac 打开 `install-macos.command`。也可以在解压目录的终端运行 `node install.cjs`。无需管理员权限。安装器不会替你登录或安装顾问程序。

| 选项 | 主平台 | 技能目录 |
| --- | --- | --- |
| 1 | [Codex](https://developers.openai.com/codex/skills/) | `~/.agents/skills/` |
| 2 | [Claude Code](https://code.claude.com/docs/en/skills) | `~/.claude/skills/` |
| 3 | [Antigravity](https://antigravity.google/docs/skills/) | `~/.gemini/config/skills/` |
| 4 | 全部安装 | 分别写入以上目录 |
| 5 | [个人设置](preferences.md#中文) | 只调整偏好，不安装 |

直接按回车只做离线自检。安装后新开对话，在项目里 [试一次预览](README.md#中文)。菜单找不到技能时，检查是否选择了当前应用，尤其是 Antigravity 的专属入口。

### 选择顾问

- **Codex 主持**时，可请 Gemini 或 Claude。两者通过 [Antigravity CLI](https://antigravity.google/docs/cli/reference/) 接入，须先登录。用 `agy models` 核对可用型号，两个模型可能共用平台额度。
- **Claude Code 主持**时，可请 Gemini 或 Codex。AGY 中的 Claude 也会排除。
- **Antigravity 主持**时，整个 AGY 顾问通道停用。当前模型是 Gemini 或 Claude 时，可请 Codex。若是 GPT，Codex 也会排除。模型不明时请先确认。
- 要请 **Codex** 做顾问，请用 ChatGPT 账号登录支持 [非交互模式](https://developers.openai.com/codex/noninteractive/) 的本机 Codex。仅 API 密钥登录不适用。检查只识别标准位置的本机程序，发现程序不代表账号有可用额度。
- **DeepSeek** 可选。用本机可信的密钥管理工具为主应用提供环境变量 `CREW_DEEPSEEK_API_KEY`，再重启应用。调用前检查计划中的次数，只授权你需要的请求。移除变量并重启即可停用。不要把密钥发到对话里。

### 看懂用量

想知道“这个项目用了多少”，请查项目用量。想知道“账号还剩多少”，请明确查询余额。后者只会联系你在设置中允许的来源，默认包括 [Codex](https://developers.openai.com/codex/app-server/)、AGY 和已配置的 [DeepSeek](https://api-docs.deepseek.com/zh-cn/api/get-user-balance/)。Claude Code 自己的订阅请在客户端输入 `/usage` 查看。

今天和本周按顾问请求发起时的本地日期统计，每周从周一开始。缓存已计入输入，思考已计入输出。缺少回执时用量可能不完整。DeepSeek 费用参考 [公开费率](https://api-docs.deepseek.com/zh-cn/quick_start/pricing/)，实际扣费请查账单。

### 更新与撤回

升级时重新安装原来选过的入口。已有目录会先检查再归档。自检显示 `current` 表示已是当前版本，`absent` 表示未安装，`different` 表示其他受管理版本，`protected` 表示需要保留现有文件。请先核对并备份改动，避免强行覆盖。

卸载保留记录和备份。想撤回一次变更，请用该次输出的编号。后续有编辑时恢复会停止。具体命令见 [命令表](#commands)。

## English

### Install and check

You need [Node.js 24 LTS](https://nodejs.org/) and at least one supported local app. Download the ZIP named after this project from [Releases](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/latest) and extract it. A web chat alone cannot run these scripts.

Open `install-windows.cmd` on Windows or `install-macos.command` on Mac. Alternatively, run `node install.cjs` from the extracted folder. The installer runs under your account without administrator access. You install and sign in to each advisor app separately.

| Option | Host app | Skills folder |
| --- | --- | --- |
| 1 | [Codex](https://developers.openai.com/codex/skills/) | `~/.agents/skills/` |
| 2 | [Claude Code](https://code.claude.com/docs/en/skills) | `~/.claude/skills/` |
| 3 | [Antigravity](https://antigravity.google/docs/skills/) | `~/.gemini/config/skills/` |
| 4 | All three | Each folder above |
| 5 | [My preferences](preferences.md#english) | Edit preferences without installing |

Press Enter without choosing a number to run an offline check. After installation, open a new chat in a project and [try a preview](README.md#english). If the skills are missing, check that you installed the right entry for your app. Antigravity has its own folder.

### Choose advisors

- **Codex as host** can ask Gemini or Claude through the [Antigravity CLI](https://antigravity.google/docs/cli/reference/). Sign in and run `agy models` to check availability. Both models may share a quota.
- **Claude Code as host** can ask Gemini or Codex. Crew also excludes Claude served through AGY.
- **Antigravity as host** disables the AGY advisor channel. With Gemini or Claude active, you can ask Codex. With GPT active, Crew excludes Codex too. Confirm the active model if prompted.
- To invite **Codex**, sign in with a ChatGPT account on a version that supports [non-interactive mode](https://developers.openai.com/codex/noninteractive/). API-key-only sign-in is unsupported. The check looks for native programs in standard locations. It cannot confirm your remaining quota.
- **DeepSeek** is optional. Use a trusted local secret manager to set `CREW_DEEPSEEK_API_KEY` for the host app, then restart the app. Review the number of requests before approving. Remove the variable and restart to disable access. Keep keys out of chat.

### Understand usage

Ask for project usage to see local records. Your balance settings control which providers are contacted. The default sources are [Codex](https://developers.openai.com/codex/app-server/), AGY and [DeepSeek](https://api-docs.deepseek.com/zh-cn/api/get-user-balance/) when configured. For Claude Code’s own subscription, use `/usage` in that app.

The start time of each advisor request determines its local day and week. Weeks begin on Monday. Input includes cache hits. Output includes reasoning tokens. Missing receipts can leave totals incomplete. DeepSeek estimates use [published rates](https://api-docs.deepseek.com/zh-cn/quick_start/pricing/). Check your bill for actual charges.

### Update or undo

Reinstall the same entries to update. The installer checks existing files before archiving them. The offline check reports `current` for a match, `absent` for a missing entry, `different` for a different managed version and `protected` for files that need review. Back up any edits before proceeding.

Uninstalling keeps records and backups. To undo a change, use the ID printed at the time. Restore stops if files have changed since then. See [Commands](#commands).

## Commands

在解压目录运行。单独安装或卸载时，将 `all` 换成 `codex`、`claude` 或 `agy`。把 `UNDO_ID` 换成实际编号。

Run these in the extracted folder. Replace `all` with `codex`, `claude` or `agy` to select one app. Replace `UNDO_ID` with your actual ID.

```text
node install.cjs settings
node install.cjs doctor
node install.cjs install all
node install.cjs uninstall all
node install.cjs restore UNDO_ID
```

**下载校验 / Verify a download**

Windows PowerShell

```powershell
Get-FileHash -Algorithm SHA256 .\Plugin-crew-quota-v1.1.0.zip
```

macOS · 将 ZIP 和校验文件放在同一目录 / Keep both files together

```sh
shasum -a 256 -c Plugin-crew-quota-v1.1.0.zip.sha256
```

**从源码测试和打包 / Test and build from source**

以下两条命令在源码仓库中运行。安装包不含测试文件。

Run these two commands in the source repository. The installer ZIP omits the test files.

```sh
node --test test/*.test.cjs
node release.cjs dist
```
