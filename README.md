# Plugin-crew-quota

[中文](#中文) · [English](#english)　|　[个人设置 · Preferences](preferences.md)　|　[安装指南 · Setup](guide.md)　|　[隐私 · Privacy](SECURITY.md)

## 中文

**v1.3.1**　Gemini 用中档发散创意，Codex 和 Claude 负责深入分析与复核。说“调整 Gemini 分工”就能更改。项目接力和 DeepSeek 批量处理照常可用。[版本说明](RELEASES.md#中文)

**Crew** 让你正在用的 AI 牵头，邀请其他助手提建议。**Quota** 让你按项目查看这些助手的用量和预估费用。

### 三步上手

1. 在 Windows 或 Mac 上安装 [Node.js 24 LTS](https://nodejs.org/)。下载并完整解压 [Plugin-crew-quota-v1.3.1.zip](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.1/Plugin-crew-quota-v1.3.1.zip)。[校验文件](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.1/Plugin-crew-quota-v1.3.1.zip.sha256)
2. Windows 打开 `install-windows.cmd`，Mac 打开 `install-macos.command`。选择你常用的应用，也可以全选。每个人用自己的账号登录。
3. 在项目里新开对话，按下表选一句「先看分工」的指令试试。**预览不会联系其他助手。**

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

**谁负责什么，由你定。** 首次协作可以先跳过。随时说 `$crew 设置分工` 或 `/crew 设置分工`，也可以在安装器选 `6`。先选助手，再逐位安排职责。还可以给某个项目单独安排人选。其他偏好在第 `5` 项。详见 [分工与偏好](preferences.md#中文)。

**Claude 怎么接？** 用 Claude Code 主持就选第 `2` 项安装，在里面输入 `/crew`。从 Codex 等应用邀请 Claude 时，在第 `6` 项选 AGY CLI 或本机 Claude Code CLI。只用后者时，邀请 Claude 无需安装 AGY。两条渠道只选一条，切换要由你确认。

[配置顾问与卸载](guide.md#中文) · [哪些内容会发出去？](SECURITY.md#中文) · [版本说明](RELEASES.md#中文)

## English

**v1.3.1**　Gemini brainstorms at Medium. Codex and Claude handle deeper analysis and review. Say “Change Gemini’s role” to customize it. Hand off projects and delegate approved batches to DeepSeek as before. [Release notes](RELEASES.md#english)

**Crew** lets the AI you already use ask other assistants for a second opinion. **Quota** tracks those requests and estimates costs by project.

### Get started

1. Install [Node.js 24 LTS](https://nodejs.org/) on Windows or macOS. Download and extract [Plugin-crew-quota-v1.3.1.zip](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.1/Plugin-crew-quota-v1.3.1.zip). [SHA-256](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.1/Plugin-crew-quota-v1.3.1.zip.sha256)
2. Open `install-windows.cmd` on Windows or `install-macos.command` on Mac. Choose your usual app or install the skills for all three. Sign in with your own accounts.
3. Start a new chat in a project and try the preview below. **Previews never contact other assistants.**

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

**Choose your own roles.** Skip setup on your first task or say `$crew Set up roles` or `/crew Set up roles` anytime. Option `6` in setup asks about one advisor at a time. You can override individual duties for a project. Option `5` handles other preferences. See [Roles and preferences](preferences.md#english).

**Where does Claude run?** To lead from Claude Code, install option `2` and use `/crew` there. To invite Claude from another app such as Codex, choose AGY CLI or your own Claude Code CLI under option `6`. The second route works independently of AGY. Crew uses only the route you confirm.

[Setup and uninstall](guide.md#english) · [What gets shared?](SECURITY.md#english) · [Release notes](RELEASES.md#english)

---

源自 CodePet 独立技能，采用 [MIT 许可](LICENSE)。本项目由社区维护。

Adapted from CodePet’s standalone skills. An independent, community-maintained project under the [MIT License](LICENSE).
