# Plugin-crew-quota · 个人设置 / Preferences

[中文](#中文) · [English](#english) · [首页 / Home](README.md) · [安装 / Setup](guide.md)

## 中文

### 先选人，再安排工作

在 Codex 里说 `$crew 设置分工`，在 Claude Code 或 Antigravity 里说 `/crew 设置分工`。安装器第 `6` 项也能做同样的事。只想切换 Claude 渠道，选 `6` 再选 `2`。

1. 先选你愿意合作的助手。选 Claude 时可以指定 AGY CLI 或官方 Claude Code CLI。
2. 逐个说想让它主做什么。可多选、跳过或自定义一个短名称，比如“课程笔记”。自定义名称只在本机用于选分工，需要你或主持人明确指出所属类别。
3. 想细分时说“也指定复核和不参与的工作”。在安装器里，主做编号末尾加 `+` 即可展开，比如 `2 3 +`。用 `0` 跳过这一项，直接回车放弃此次编辑。
4. 只有多位助手主做同一件事时，才需要给他们排序。确认前会列出分工。向导会替换所选范围的整份分工，只想改一项时直接在对话里说明。

第一次协作可以跳过，先由当前助手独立处理。查用量、只看预览都不弹出引导。遇到新任务或分类不清，主持人先给建议，由你选“自己做”“只请这一次”或“以后都这样”。只有最后一项会进入保存确认。

个人分工由同一电脑账号下的三个应用共用。说“只在这个项目，课程笔记交给我指定的人”可单独调整。其他类别继续沿用个人分工，禁用和明确排除仍有效。终端用户可以在项目目录执行 `node "/path/to/install.cjs" roles --project`，请把路径替换成解压目录中的安装脚本。


**想先试试？** 打开安装器，选 `5`。按编号修改一项或多项，按 `S` 查看完整结果，再按 `Y` 保存。回车退出不保存。选 `R` 再保存可以恢复默认值。也可在解压目录运行 `node install.cjs settings`。

**想直接说？** 在安装好的应用里用下面任意一句。先看助手列出的改动，确认后才保存。设置本身不联系顾问。只想临时换人时，说“仅这次”即可。

| 应用 | 试着说 |
| --- | --- |
| Codex | `$crew 帮我设置，创意首选 Gemini，设计首选 Claude。不要按量付费。` |
| Claude Code | `/crew 修改个人设置，编程优先请 Codex，学习由当前助手独立完成。` |
| Antigravity | `/quota 设置，AGY 查额度最多等 90 秒，默认只看当前项目。` |

### Gemini 做哪些事？

说“调整 Gemini 分工”，或在安装器选择 **6 设置分工 → 6 调整 Gemini**。先核对选项再确认。你可以只改这次、这个项目或这台电脑上的个人设置。

- **创意发散，最高中档**（默认）。Gemini 给出不同思路，Codex 和 Claude 做复杂分析与复核。混合任务会拆开分工。
- **参与更多任务，最高中档**。Gemini 可以参与讲解、调研等工作，仍以中档为上限。
- **参与更多任务，跟随难度**。恢复原来的自动分配，允许 Gemini 在较难任务中用高档。
- **沿用上层**。项目跟随个人，个人跟随默认值。降级前，请把设置过的两个范围都恢复为这一项。

这些选项只调整 Crew 邀请的助手。当前应用正在使用的模型不会被切换。明确点名、已设置的分工和必需的独立复核优先。没有合适的助手时先看预览，按量服务一直需要授权。

### 节流方式

说 `$crew 设置节流`，或在安装器选 `6` 再选 `5`。临时选择优先于项目设置，项目设置优先于个人设置。换模式不会改变你定的职责，也不能授权付费。

| 方式 | 何时少用助手 |
| --- | --- |
| 均衡（默认） | 简单润色、短句翻译等由当前助手处理 |
| 优先节省 | 把简短的概括、列举等常规工作也交给当前助手 |
| 只提示 | 仍看原有协作方案，由你决定要不要省 |

点名、复核、复杂任务、资料核验和批量工作保留原有要求。开启自适应时，同项目同类任务至少有三条可比较的成功回执，才显示历史首轮用量中位数供参考。实际用量请查 Quota。

### 项目记忆

试着说“记住本项目默认用简体中文”“查一下关于用语的决定”或“忘掉刚才这条”。保存前会先显示主题和短句。相同主题出现不同说法时，由你选择保留原文或更新。系统只能检查文字匹配，近义说法还需你核对。

默认在长期决定明确时先问一句，也可以改成“只在我说记住时提醒”或“关闭项目记忆”。关闭会保留旧条目，重新打开后可以继续查。清空会移除本项目的记忆，保留工作进度和用量记录。每个项目最多 64 条，不自动淘汰。

### 哪些可以改？

| 编号 | 选项 | 用途 |
| --- | --- | --- |
| 1 | 可邀请的顾问 | 只选你要用的服务，填 0 只由当前助手处理 |
| 2 | 旧版首选 | 沿用旧版时生效。逐位分工请用安装器首页第 6 项 |
| 3 | 每单 DeepSeek 次数 | 0 禁用，正整数限制次数，`*` 不另设上限。批次和复核都计入 |
| 4 | 参考历史 | 自动选人时是否参考当前项目里的表现 |
| 5 | 协作时长 | 请求协作后，默认只合作这一次，或沿用至本次对话关闭协作 |
| 6、7 | 回复习惯 | 语言跟随提问、中文或英文。详略可选简短、常规、详细 |
| 8 | 默认用量范围 | 当前项目或本机全部项目。最近一次始终限当前项目 |
| 9 | 余额查询来源 | 只在明确查余额时联系选中的服务。可和顾问名单分开设置 |
| 10 | AGY 额度等待 | 默认 45 秒，可设 15 到 300 秒。超时不自动重试 |

**谁来处理？** 正在使用的应用主持，跳过自身和同系列模型。首选或复核人缺席时，由你决定是否换人。手动点名和全员请求只限当次。使用逐位分工后，历史记录和任务难度都不能私自增加助手。

**会扣费吗？** 设置不授予付费权限。即使已配置 DeepSeek，也要明确同意本次调用和次数。次数上限按一项 Crew 任务计算，不限制金额或订阅额度。超过上限会停下。查看账号余额和发起顾问请求分开控制。

**设置存在哪？** 三个应用共用本机的 `~/.crew-quota/`。`preferences.json` 保存通用偏好，`assignments.json` 保存个人分工和 Claude 渠道，`assignments-<项目标识>.json` 保存单个项目的例外。它们独立于项目和安装包，升级与卸载时保留。第 5 项重置一般偏好，第 6 项重置分工，渠道需单独切换。旧版本不会读取新版分工。

## English

### Pick people, then duties

Say `$crew Set up roles` in Codex or `/crew Set up roles` in Claude Code and Antigravity. Option `6` in setup does the same thing. To change only the Claude channel, choose `6`, then `2`.

1. Select the advisors you want. For Claude, choose AGY CLI or the official Claude Code CLI.
2. Give each advisor one or more lead duties, skip a field, or enter a short label such as “Course notes.” Labels stay local. You or the host must identify a matching custom category explicitly.
3. Optionally specify review duties and exclusions. In setup, end the lead answer with `+`, for example `2 3 +`. Enter `0` to skip a duty. A blank line cancels the edit.
4. Rank people only when several lead the same duty. Review the list before saving. The wizard replaces the chosen scope. To change just one duty, ask in chat.

Skip the first invitation to let your current app handle the task. Quota checks and previews never start setup. For unfamiliar or unclear work, consider the host’s suggestion and choose the host alone, a one-time invitation or a standing rule. Only the last option needs a save confirmation.

All three apps share personal roles under one OS account. To override one duty, ask for a change “for this project only.” Other duties still use personal rules. Personal exclusions still apply. You can also run `node "/path/to/install.cjs" roles --project` from the project directory with the actual path to your extracted installer.


**Prefer a menu?** Open setup and choose `5`. Edit one or more options, press `S` to review, then `Y` to save. Leave the main choice blank to exit without saving. Choose `R` and save to restore defaults. You can also run `node install.cjs settings` from the extracted folder.

**Prefer chat?** Try one of these prompts after installation. Review the proposed changes before confirming. Editing preferences does not call advisors. Say “just this time” for a one-off request.

| App | Try saying |
| --- | --- |
| Codex | `$crew Set my preferences. Prefer Gemini for ideas and Claude for design. Use subscriptions only.` |
| Claude Code | `/crew Change my preferences. Prefer Codex for coding and handle study questions yourself.` |
| Antigravity | `/quota Set the AGY quota wait to 90 seconds. Show this project by default.` |

### When should Gemini help?

Say “Change Gemini’s role” or choose **6 Assignments → 6 Gemini role and reasoning level** in the installer. Review the choices before saving. You can change a single request, a project or your personal default.

- **Ideas, up to Medium** (default). Gemini suggests alternatives. Codex and Claude handle complex analysis and review. Mixed requests split the work.
- **Wider role, up to Medium**. Include other work such as tutoring or research without increasing Gemini’s reasoning level.
- **Wider role, scale with difficulty**. Restore the previous automatic selection and allow higher Gemini levels on harder tasks.
- **Inherit**. A project follows your personal choice. Your personal choice follows the default. Reset both scopes to Inherit before a downgrade if you changed them.

These controls affect invited advisors only. Your current host model stays the same. Named advisors, existing duties and required independent reviews take precedence. Check the preview if no suitable advisor is available. Paid services require approval.

### Call preferences

Say `$crew Set efficiency mode`, or select `6` then `5` in setup. A temporary choice overrides project settings, which override personal settings. Modes keep your roles and grant no permission to spend.

| Mode | When the host can help on its own |
| --- | --- |
| Balanced (default) | Simple edits and short translations |
| Economy | Also covers routine tasks such as short summaries and lists |
| Suggest only | See the usual plan and decide whether to skip optional help |

Explicit requests, reviews, complex tasks, sourcing and bulk work keep their requirements. Adaptive history can show the median token count for a first request after at least three comparable successful responses in this project. Check actual usage with Quota.

### Project memory

Try “Remember to use short headings”, “Find our decision on headings” or “Forget that note”. Check the topic and wording before saving. For a topic already on file, keep the old version or confirm the change. Matching uses text. Please check related topics expressed in different words.

The default is to ask before saving a lasting decision. Choose “only when I ask to remember” or “turn off project memory” if you prefer. Turning it off retains old notes until you enable it again or clear them. Clearing memory leaves progress and usage intact. Each project holds 64 notes with no automatic eviction.

### What can I change?

| Number | Option | How it works |
| --- | --- | --- |
| 1 | Allowed advisors | Select your services. Use 0 to keep the host alone |
| 2 | Legacy favorites | Applies to legacy routing. For per-advisor roles choose option 6 in the main menu |
| 3 | DeepSeek calls per task | 0 disables. A positive number caps calls. `*` removes the cap. Batches and reviews count |
| 4 | Project history | Let automatic choices consider past results in this project |
| 5 | Collaboration | When requested, work together once or keep collaborating in this chat until switched off |
| 6, 7 | Replies | Match your language, use Chinese or English. Choose brief, normal or detailed replies |
| 8 | Usage scope | This project or all projects on this account. The latest run always refers to this project |
| 9 | Balance sources | Choose which services to contact for explicit balance checks, independently of the advisor list |
| 10 | AGY quota wait | 45 seconds by default. Choose 15–300 seconds. No automatic retry |

**Who handles a task?** Your current app leads. It skips itself and its model family. You choose whether to replace an unavailable lead or reviewer. Explicit requests apply to one task. History and complexity cannot expand a roster you set in the wizard.

**Will this cost money?** Preferences never grant paid access. Approve the DeepSeek calls and their count for each task. A cap limits requests per Crew task. It does not cap costs or subscription use. Plans above the cap stop. Balance checks are independent of advisor requests.

**Where are my settings?** The three apps share `~/.crew-quota/`. Preferences live in `preferences.json`, personal roles and the Claude channel in `assignments.json`, and project overrides in `assignments-<project-id>.json`. Updates and uninstall leave them intact. Option 5 resets preferences, option 6 resets roles, and the channel is a separate choice. Older versions ignore the new roles.
