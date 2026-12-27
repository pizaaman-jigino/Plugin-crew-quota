# Plugin-crew-quota · 个人设置 / Preferences

[中文](#中文) · [English](#english) · [首页 / Home](README.md) · [安装 / Setup](guide.md)

## 中文

**想先试试？** 打开安装器，选 `5`。按编号修改一项或多项，按 `S` 查看完整结果，再按 `Y` 保存。回车退出不保存。选 `R` 再保存可以恢复默认值。也可在解压目录运行 `node install.cjs settings`。

**想直接说？** 在安装好的应用里用下面任意一句。先看助手列出的改动，确认后才保存。设置本身不联系顾问。只想临时换人时，说“仅这次”即可。

| 应用 | 试着说 |
| --- | --- |
| Codex | `$crew 帮我设置，创意首选 Gemini，设计首选 Claude。不要按量付费。` |
| Claude Code | `/crew 修改个人设置，编程优先请 Codex，学习由当前助手独立完成。` |
| Antigravity | `/quota 设置，AGY 查额度最多等 90 秒，默认只看当前项目。` |

### 哪些可以改？

| 编号 | 选项 | 用途 |
| --- | --- | --- |
| 1 | 可邀请的顾问 | 只选你要用的服务，填 0 只由当前助手处理 |
| 2 | 各类任务的分工 | 创意、学习、调研、设计与表达、编程、核算、审查、其他，可分别选首选顾问、自动或只用主持人 |
| 3 | 每单 DeepSeek 次数 | 0 禁用，正整数限制次数，`*` 不另设上限。批次和复核都计入 |
| 4 | 参考历史 | 自动选人时是否参考当前项目里的表现 |
| 5 | 协作时长 | 请求协作后，默认只合作这一次，或沿用至本次对话关闭协作 |
| 6、7 | 回复习惯 | 语言跟随提问、中文或英文。详略可选简短、常规、详细 |
| 8 | 默认用量范围 | 当前项目或本机全部项目。最近一次始终限当前项目 |
| 9 | 余额查询来源 | 只在明确查余额时联系选中的服务。可和顾问名单分开设置 |
| 10 | AGY 额度等待 | 默认 45 秒，可设 15 到 300 秒。超时不自动重试 |

**谁来处理？** 你正在使用的应用负责主持。不能邀请自己或同系列模型。Antigravity 主持时会跳过整条 AGY 通道。首选顾问暂不可用时，请看预览中的实际名单。普通自动任务优先按偏好安排，明确点名或要求全员仅对本次生效，始终遵守禁用和授权限制。复杂任务可安排其他人复核。

**会扣费吗？** 设置不授予付费权限。即使已配置 DeepSeek，也要明确同意本次调用和次数。次数上限按一项 Crew 任务计算，不限制金额或订阅额度。超过上限会停下。查看账号余额和发起顾问请求分开控制。

**设置存在哪？** 同一电脑账号的三个应用共用 `~/.crew-quota/preferences.json`。设置不会写进项目、安装包或 GitHub。更新和卸载都会保留它。所有常用入口都要升级到 v1.1.0 或更新版本，旧版会忽略这些选项。恢复默认只改偏好，保留历史记录和登录状态。

## English

**Prefer a menu?** Open setup and choose `5`. Edit one or more options, press `S` to review, then `Y` to save. Leave the main choice blank to exit without saving. Choose `R` and save to restore defaults. You can also run `node install.cjs settings` from the extracted folder.

**Prefer chat?** Try one of these prompts after installation. Review the proposed changes before confirming. Editing preferences does not call advisors. Say “just this time” for a one-off request.

| App | Try saying |
| --- | --- |
| Codex | `$crew Set my preferences. Prefer Gemini for ideas and Claude for design. Use subscriptions only.` |
| Claude Code | `/crew Change my preferences. Prefer Codex for coding and handle study questions yourself.` |
| Antigravity | `/quota Set the AGY quota wait to 90 seconds. Show this project by default.` |

### What can I change?

| Number | Option | How it works |
| --- | --- | --- |
| 1 | Allowed advisors | Select your services. Use 0 to keep the host alone |
| 2 | Preferred advisors | Choose a favorite, auto or host only for ideas, study, research, design and writing, coding, calculations, review and other tasks |
| 3 | DeepSeek calls per task | 0 disables. A positive number caps calls. `*` removes the cap. Batches and reviews count |
| 4 | Project history | Let automatic choices consider past results in this project |
| 5 | Collaboration | When requested, work together once or keep collaborating in this chat until switched off |
| 6, 7 | Replies | Match your language, use Chinese or English. Choose brief, normal or detailed replies |
| 8 | Usage scope | This project or all projects on this account. The latest run always refers to this project |
| 9 | Balance sources | Choose which services to contact for explicit balance checks, independently of the advisor list |
| 10 | AGY quota wait | 45 seconds by default. Choose 15–300 seconds. No automatic retry |

**Who handles a task?** Your app leads. Crew excludes the host and its model family, including the whole AGY channel when Antigravity hosts. Check the preview if a favorite is unavailable. Preferences guide automatic selection. Named advisors and explicit requests for everyone apply only to that task. Disabled advisors and payment restrictions still apply. A complex task may need extra reviewers.

**Will this cost money?** Preferences never grant paid access. Approve the DeepSeek calls and their count for each task. A cap limits requests per Crew task. It does not cap costs or subscription use. Plans above the cap stop. Balance checks are independent of advisor requests.

**Where are my settings?** All three apps on this OS account share `~/.crew-quota/preferences.json`. Preferences stay outside projects, the download and GitHub. They survive upgrades and uninstalls. Upgrade every app entry you use to v1.1.0 or later. Older entries ignore these settings. Resetting preferences preserves history and sign-ins.
