# Plugin-crew-quota

[中文](#中文) · [English](#english)　|　[下载 ZIP · Download ZIP](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.1.0/Plugin-crew-quota-v1.1.0.zip)　|　[个人设置 · Preferences](preferences.md)　|　[安装指南 · Setup](guide.md)　|　[隐私 · Privacy](SECURITY.md)

## 中文

**Crew** 让你正在用的 AI 牵头，邀请其他助手提建议。**Quota** 让你按项目查看这些助手的用量和预估费用。

### 三步上手

1. 在 Windows 或 Mac 上安装 [Node.js 24 LTS](https://nodejs.org/)。从 [发布页](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/latest) 下载并解压 **Plugin-crew-quota-v1.1.0.zip**。
2. Windows 打开 `install-windows.cmd`，Mac 打开 `install-macos.command`。选择你常用的应用，也可以全选。每个人用自己的账号登录。
3. 在项目里新开对话，按下表选一句「先看分工」的指令试试。**预览不会联系其他助手。**

| 你用的应用 | 先看分工 | 查项目用量 |
| --- | --- | --- |
| Codex | `$crew 只预览，帮我润色一则读书会通知` | `$quota 看本项目用量` |
| Claude Code 或 Antigravity | `/crew 只预览，帮我润色一则读书会通知` | `/quota 看本项目用量` |

你可以先看会请谁、会分享哪些要点，再决定是否继续。Crew 会排除主持人和同系列模型。不确定当前模型时，Crew 会先向你确认。暂时没有可用顾问时，当前助手仍可独立完成任务。

**费用怎么算？** Quota 的项目小计只含通过 Crew 发起的顾问请求。主持对话另计。DeepSeek 按量调用默认关闭，需要自己的密钥和本次授权。费用为估算值，实际扣费请看服务商账单。

**按自己的习惯用。** 安装器选 `5`，或在对话里说 `$crew 设置，设计优先用 Claude，只用订阅`。Claude Code 和 Antigravity 用 `/crew`。保存前会列出改动供你确认。看 [个人设置](preferences.md#中文)。

[配置顾问与卸载](guide.md#中文) · [哪些内容会发出去？](SECURITY.md#中文) · [版本说明](RELEASES.md#中文)

## English

**Crew** lets the AI you already use ask other assistants for a second opinion. **Quota** tracks those requests and estimates costs by project.

### Get started

1. Install [Node.js 24 LTS](https://nodejs.org/) on Windows or macOS. Download **Plugin-crew-quota-v1.1.0.zip** from [Releases](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/latest) and unzip it.
2. Open `install-windows.cmd` on Windows or `install-macos.command` on Mac. Choose your usual app or install the skills for all three. Sign in with your own accounts.
3. Start a new chat in a project and try the preview below. **Previews never contact other assistants.**

| Your app | Preview a task | Check project usage |
| --- | --- | --- |
| Codex | `$crew Preview only. Help me polish a book club invitation.` | `$quota Show usage for this project` |
| Claude Code or Antigravity | `/crew Preview only. Help me polish a book club invitation.` | `/quota Show usage for this project` |

Review the proposed advisors and the summary before you decide whether to proceed. Crew excludes the host and its model family. If the active model is unclear, it asks you to confirm. If no advisors are available, your assistant can still work on its own.

**What counts?** Project totals cover advisor requests made through Crew. Your main chat uses its own quota. DeepSeek is off by default and requires your own API key and approval for each task. Costs are estimates. Check your provider’s bill for actual charges.

**Make it yours.** Choose `5` in setup or say `$crew Set my preferences. Prefer Claude for design and use subscriptions only.` Use `/crew` in Claude Code or Antigravity. Review the changes before saving. See [Preferences](preferences.md#english).

[Setup and uninstall](guide.md#english) · [What gets shared?](SECURITY.md#english) · [Release notes](RELEASES.md#english)

---

源自 CodePet 独立技能，采用 [MIT 许可](LICENSE)。本项目由社区维护。

Adapted from CodePet’s standalone skills. An independent, community-maintained project under the [MIT License](LICENSE).
