# Plugin-crew-quota

**选择系统，直接下载 ZIP** · Choose your download

| Windows | macOS |
| :---: | :---: |
| **[↓ 下载 Windows 版 · Download](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.2-windows/Plugin-crew-quota-v1.3.2-windows.zip)** | **[↓ 下载 Mac 版 · Download](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.1-macos/Plugin-crew-quota-v1.3.1-macos.zip)** |
| [`v1.3.2-windows`](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/tag/v1.3.2-windows) · [SHA-256](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.2-windows/Plugin-crew-quota-v1.3.2-windows.zip.sha256) | [`v1.3.1-macos`](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/tag/v1.3.1-macos) · [SHA-256](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.1-macos/Plugin-crew-quota-v1.3.1-macos.zip.sha256) |
| Codex · Claude Code · Antigravity | Codex · Apple Silicon / Intel |
| 内置 Node.js · x64 / ARM64 | 内置 Node.js · macOS 13.5+ |
| 解压后双击 `Crew-Quota.exe` | 解压后双击 `Crew + Quota.app` |

两版均可跳过 DeepSeek 密钥。**Windows 一键版未签名**，首次打开可能出现安全提示。[Windows 安装说明](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/tag/v1.3.2-windows) · [一键版源码](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.2-windows/Plugin-crew-quota-source-v1.3.2-windows.zip) · [旧版脚本 v1.3.1-windows](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/tag/v1.3.1-windows)

Mac 一键版尚未经过 Apple 公证，首次打开可能受到系统拦截。[Mac 安装说明](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/tag/v1.3.1-macos) · [Mac setup in English](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/tag/v1.3.1-macos)

[中文](#中文) · [English](#english)　|　[个人设置 · Preferences](preferences.md)　|　[安装指南 · Setup](guide.md)　|　[隐私 · Privacy](SECURITY.md)

## 中文

Gemini 用中档发散创意，Codex 和 Claude 负责深入分析与复核。说“调整 Gemini 分工”就能更改。项目接力和 DeepSeek 批量处理照常可用。[版本说明](RELEASES.md#中文)

**Crew** 让你正在用的 AI 牵头，邀请其他助手提建议。**Quota** 让你按项目查看这些助手的用量和预估费用。

### 安装后试一试

- **Windows** · [下载一键安装包](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.2-windows/Plugin-crew-quota-v1.3.2-windows.zip)，解压后双击 `Crew-Quota.exe`，选择应用。选「不使用 DeepSeek」即可完成，或选「接入 DeepSeek」在本机录入密钥。以后可重新打开安装器更改。
- **macOS** · [下载安装包](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.1-macos/Plugin-crew-quota-v1.3.1-macos.zip)，解压并打开 `Crew + Quota.app`。可选择「不使用 DeepSeek」，以后重新打开安装器即可接入。
- 安装后，在项目里新开对话，按下表试一句「先看分工」。**预览不会联系其他助手。**

<details>
<summary>旧版脚本与 Mac 上的 Claude Code 或 Antigravity 安装</summary>

使用 [旧版通用脚本包](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.1/Plugin-crew-quota-v1.3.1.zip)（[校验文件](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.1/Plugin-crew-quota-v1.3.1.zip.sha256)）。脚本版需先安装 Node.js 24，解压后在 Mac 运行 `install-macos.command`，在 Windows 运行 `install-windows.cmd`。下文的编号菜单适用于脚本安装器。

</details>

| 你用的应用 | 先看分工 | 查项目用量 |
| --- | --- | --- |
| Codex | `$crew 只预览，帮我润色一则读书会通知` | `$quota 看本项目用量` |
| Claude Code 或 Antigravity | `/crew 只预览，帮我润色一则读书会通知` | `/quota 看本项目用量` |

你可以先看会请谁、会分享哪些要点，再决定是否继续。Crew 会排除主持人和同系列模型。不确定当前模型时，Crew 会先向你确认。暂时没有可用顾问时，当前助手仍可独立完成任务。

### 让助手分担重复工作

试试 `$crew 先预览，按编号整理 100 条界面设计反馈，只列重复项`。本次授权 DeepSeek 后，简单整理可以只请它做。还要重新设计界面时，再让设计负责人参与。预览会分开显示首轮和可选复核次数。[查看分工和核对方法](guide.md#中文)。

### 在另一个应用接着做

在原对话说 `$crew 交给 Claude Code 继续`，看过摘要后确认。然后在这台电脑上用 Claude Code 打开同一项目，说 `/crew 查看交接`，确认接手。三个应用都能互相接力。[了解交接范围和操作](guide.md#中文)。

- **省调用**　均衡模式让当前助手处理简单的短句编辑。复杂任务照常协作。派工前可以看到各位助手预计调用几次。
- **记决定**　试试 `$crew 记住，给同学写信时用“大家好”开头`。看过短句再确认。三款应用在同一项目里都能查，也能随时修改或清空。

**费用怎么算？** Quota 的项目小计只含通过 Crew 发起的顾问请求。主持对话另计。DeepSeek 按量调用默认关闭，需要自己的密钥和本次授权。费用为估算值，实际扣费请看服务商账单。

**谁负责什么，由你定。** 首次协作可以先跳过。随时说 `$crew 设置分工` 或 `/crew 设置分工`，也可以在 Windows 安装器选「分工与渠道」（旧版菜单 `6`）。先选助手，再逐位安排职责。还可以给某个项目单独安排人选。其他偏好在「个人设置」（旧版菜单 `5`）。详见 [分工与偏好](preferences.md#中文)。

**Claude 怎么接？** 用 Claude Code 主持就点击「Claude Code」安装，在里面输入 `/crew`。从 Codex 等应用邀请 Claude 时，在「分工与渠道」里选 AGY CLI 或本机 Claude Code CLI。只用后者时，邀请 Claude 无需安装 AGY。两条渠道只选一条，切换要由你确认。

[配置顾问与卸载](guide.md#中文) · [哪些内容会发出去？](SECURITY.md#中文) · [版本说明](RELEASES.md#中文)

## English

Gemini brainstorms at Medium. Codex and Claude handle deeper analysis and review. Say “Change Gemini’s role” to customize it. Hand off projects and delegate approved batches to DeepSeek as before. [Release notes](RELEASES.md#english)

**Crew** lets the AI you already use ask other assistants for a second opinion. **Quota** tracks those requests and estimates costs by project.

### Get started

- **Windows** · [Download ZIP](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.2-windows/Plugin-crew-quota-v1.3.2-windows.zip), extract it and open `Crew-Quota.exe`. Choose your app, then **不使用 DeepSeek** to skip or **接入 DeepSeek** to save a key. Node.js is included. Windows may display a security warning because the installer is unsigned. [Source](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.2-windows/Plugin-crew-quota-source-v1.3.2-windows.zip) · [Previous Windows release](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/tag/v1.3.1-windows)
- **macOS** · [Download ZIP](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.1-macos/Plugin-crew-quota-v1.3.1-macos.zip) for Codex on macOS 13.5 or later. Unzip and open `Crew + Quota.app`. Node.js is included. Choose **不使用 DeepSeek** to skip the API key. You can reopen the installer later. This build is not notarized and macOS may block it.
- Start a new chat in a project and try a preview below. **Previews never contact other assistants.**

<details>
<summary>Legacy scripts and Mac setup for Claude Code or Antigravity</summary>

Use the [original script package](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.1/Plugin-crew-quota-v1.3.1.zip) ([checksum](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.1/Plugin-crew-quota-v1.3.1.zip.sha256)). These scripts require Node.js 24. Extract and run `install-macos.command` on Mac or `install-windows.cmd` on Windows. Numbered options below apply to the script installer.

</details>

| Your app | Preview a task | Check project usage |
| --- | --- | --- |
| Codex | `$crew Preview only. Help me polish a book club invitation.` | `$quota Show usage for this project` |
| Claude Code or Antigravity | `/crew Preview only. Help me polish a book club invitation.` | `/quota Show usage for this project` |

Review the proposed advisors and the summary before you decide whether to proceed. Crew excludes the host and its model family. If the active model is unclear, it asks you to confirm. If no advisors are available, your assistant can still work on its own.

### Share repetitive work

Try `$crew Preview only. List duplicate IDs in 100 design comments.` After approval, DeepSeek can handle routine sorting alone. A redesign also calls for a designer. The preview separates initial calls from optional reviews. [See how to check results](guide.md#english).

### Continue in another app

Say `$crew Hand off to Claude Code` and confirm the summary. On this computer, open the same folder in Claude Code, say `/crew Show handoffs` and confirm before taking over. Any of the three apps can pass a task to either of the others. [How handoffs work](guide.md#english).

- **Save calls.** Balanced mode lets your current assistant handle short edits and keeps collaboration for complex work. Preview the request count for each advisor.
- **Keep decisions.** Try `$crew Remember to open class emails with “Hello everyone”`. Review the exact sentence before saving. Look up, edit or clear it from any of the three apps in this project.

**What counts?** Project totals cover advisor requests made through Crew. Your main chat uses its own quota. DeepSeek is off by default and requires your own API key and approval for each task. Costs are estimates. Check your provider’s bill for actual charges.

**Choose your own roles.** Skip setup on your first task or say `$crew Set up roles` or `/crew Set up roles` anytime. Choose **分工与渠道** on Windows (legacy option `6`). The installer asks about one advisor at a time. You can override individual duties for a project. Use **个人设置** for preferences (legacy option `5`). See [Roles and preferences](preferences.md#english).

**Where does Claude run?** To lead from Claude Code, choose Claude Code in setup and use `/crew` there. To invite Claude from another app such as Codex, choose AGY CLI or your own Claude Code CLI under **分工与渠道**. The second route works independently of AGY. Crew uses only the route you confirm.

[Setup and uninstall](guide.md#english) · [What gets shared?](SECURITY.md#english) · [Release notes](RELEASES.md#english)

---

源自 CodePet 独立技能，采用 [MIT 许可](LICENSE)。本项目由社区维护。

Adapted from CodePet’s standalone skills. An independent, community-maintained project under the [MIT License](LICENSE).
