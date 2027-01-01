# Plugin-crew-quota

[中文](#中文) · [English](#english)　|　[个人设置 · Preferences](preferences.md)　|　[安装指南 · Setup](guide.md)　|　[隐私 · Privacy](SECURITY.md)

**[下载 v1.4.0 · Windows / macOS · Download](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.4.0/Plugin-crew-quota-v1.4.0.zip)**　[SHA-256](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.4.0/Plugin-crew-quota-v1.4.0.zip.sha256)

用现有的 AI 聊天窗口，按需请其他助手帮忙。需要 [Node.js 24](https://nodejs.org/)。

Work with other assistants in your usual chat. Install [Node.js 24](https://nodejs.org/) first.

<details>
<summary>旧版一键安装包，内置 Node.js，未包含 1.4 功能 · Earlier installers with bundled Node.js</summary>

| Windows | macOS |
| :---: | :---: |
| **[↓ 下载 Windows 版 · Download](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.2-windows/Plugin-crew-quota-v1.3.2-windows.zip)** | **[↓ 下载 Mac 版 · Download](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.1-macos/Plugin-crew-quota-v1.3.1-macos.zip)** |
| [`v1.3.2-windows`](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/tag/v1.3.2-windows) · [SHA-256](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.2-windows/Plugin-crew-quota-v1.3.2-windows.zip.sha256) | [`v1.3.1-macos`](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/tag/v1.3.1-macos) · [SHA-256](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.1-macos/Plugin-crew-quota-v1.3.1-macos.zip.sha256) |
| Codex · Claude Code · Antigravity | Codex · Apple Silicon / Intel |
| 内置 Node.js · x64 / ARM64 | 内置 Node.js · macOS 13.5+ |
| 解压后双击 `Crew-Quota.exe` | 解压后双击 `Crew + Quota.app` |

两版均可跳过 DeepSeek 密钥。**Windows 一键版未签名**，首次打开可能出现安全提示。[Windows 安装说明](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/tag/v1.3.2-windows) · [一键版源码](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.2-windows/Plugin-crew-quota-source-v1.3.2-windows.zip) · [旧版脚本 v1.3.1-windows](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/tag/v1.3.1-windows)

Mac 一键版尚未经过 Apple 公证，首次打开可能受到系统拦截。[Mac 安装说明](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/tag/v1.3.1-macos) · [Mac setup in English](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/tag/v1.3.1-macos)

These installers ship the earlier skill versions. Windows is unsigned and the macOS app is not notarized. Keep system protections on. [Windows setup](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/tag/v1.3.2-windows) · [macOS setup](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/tag/v1.3.1-macos)

</details>

## 中文

在你正在用的 Codex、Claude Code 或 Antigravity 里说一句“大家一起讨论一下”，**Crew** 会邀请你选好的助手各自给意见。拿定主意后，说“用第二个办法”，让当前助手接着做。**Quota** 帮你看大家用了多少额度。

### 安装与第一次试用

1. 安装 Node.js 24，下载 [Plugin-crew-quota-v1.4.0.zip](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.4.0/Plugin-crew-quota-v1.4.0.zip)（[SHA-256](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.4.0/Plugin-crew-quota-v1.4.0.zip.sha256)），完整解压。
2. Windows 打开 `install-windows.cmd`，Mac 打开 `install-macos.command`，按提示选择平时用的应用。也可在解压目录运行 `node install.cjs`。如果提示已存在其他安装，先保留原件并查看[升级说明](guide.md#中文)。
3. 在项目里新开对话。先试预览，看看会请谁、发哪些内容。预览不会联系其他助手。

| 你用的应用 | 先看分工 | 查项目用量 |
| --- | --- | --- |
| Codex | `$crew 只预览，帮我润色一则读书会通知` | `$quota 看本项目用量` |
| Claude Code 或 Antigravity | `/crew 只预览，帮我润色一则读书会通知` | `/quota 看本项目用量` |

你可以先看会请谁、会分享哪些要点，再决定是否继续。Crew 会排除主持人和同系列模型。不确定当前模型时，Crew 会先向你确认。暂时没有可用顾问时，当前助手仍可独立完成任务。

### 你可以这样说

| 想做的事 | 试着说 |
| --- | --- |
| 用已有套餐 | `$crew 看看有哪些助手，这次只用订阅` |
| 自己加人 | `$crew 加一个千问，平时帮我核对数字` |
| 各自出主意 | `$crew 大家一起讨论一下，读书会第一场办什么活动？先给建议` |
| 选一条继续做 | `$crew 采用第二个点子，先写一版邀请函` |
| 换台电脑 | `$crew 整理这次定下来的事，只导出一份接力摘要给我确认` |

可选 Grok、千问、Kimi、GLM、Ollama 和 LM Studio。每个助手都能单独开关，按量接口要本人确认。Codex 主持时，还可以记录哪条建议实际管用，给同类创意工作分工时参考近期余量。接力按需开启，文件夹由你选。[新助手设置](skills/crew/providers.md) · [版本说明](RELEASES.md#中文)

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

Use **Crew** in Codex, Claude Code or Antigravity to ask selected assistants for independent suggestions. Choose the parts you want and let your current assistant continue. **Quota** reports usage by project.

### Get started

1. Install Node.js 24, download [Plugin-crew-quota-v1.4.0.zip](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.4.0/Plugin-crew-quota-v1.4.0.zip) ([SHA-256](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.4.0/Plugin-crew-quota-v1.4.0.zip.sha256)) and extract the whole folder.
2. Run `install-windows.cmd` on Windows or `install-macos.command` on macOS. You can also run `node install.cjs` in the extracted folder. Choose your usual host. If you already have another installation, read [Update or undo](guide.md#english) first.
3. Open a new chat in your project. A preview shows the proposed participants without contacting them.

| Your app | Preview a task | Check project usage |
| --- | --- | --- |
| Codex | `$crew Preview only. Help me polish a book club invitation.` | `$quota Show usage for this project` |
| Claude Code or Antigravity | `/crew Preview only. Help me polish a book club invitation.` | `/quota Show usage for this project` |

Review the proposed advisors and the summary before you decide whether to proceed. Crew excludes the host and its model family. If the active model is unclear, it asks you to confirm. If no advisors are available, your assistant can still work on its own.

### Try it in a chat

| Goal | Example |
| --- | --- |
| Use subscriptions | `$crew Show my assistants. Use subscriptions only.` |
| Add an advisor | `$crew Add Qwen to check numbers.` |
| Hear different views | `$crew Everyone, suggest an activity for our first book club meeting. Advice only.` |
| Reuse a suggestion | `$crew Take the second idea and draft an invitation.` |
| Continue elsewhere | `$crew Prepare a summary of our decisions for me to check before export.` |

Grok, Qwen, Kimi, GLM, Ollama and LM Studio are optional. Enable each separately and approve metered use for each task. In Codex, confirmed outcomes and recent capacity can inform simple creative assignments. You choose if and where to transfer a summary. [Provider setup](skills/crew/providers.md) · [Release notes](RELEASES.md#english)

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
