# Plugin-crew-quota · 安装指南 / Setup

[中文](#中文) · [English](#english) · [首页 / Home](README.md) · [隐私 / Privacy](SECURITY.md)

## 中文

### 先装 v1.4.0 通用版

1. 安装 [Node.js 24](https://nodejs.org/)，下载 [Plugin-crew-quota-v1.4.0.zip](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.4.0/Plugin-crew-quota-v1.4.0.zip) 和 [Plugin-crew-quota-v1.4.0.zip.sha256](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.4.0/Plugin-crew-quota-v1.4.0.zip.sha256)。先核对 ZIP 的 SHA-256，再解压整个目录。Windows 可用 PowerShell 的 `Get-FileHash .\Plugin-crew-quota-v1.4.0.zip`，Mac 可用 `shasum -a 256 Plugin-crew-quota-v1.4.0.zip`。
2. 在解压后的文件夹打开终端，用 `node install.cjs doctor` 检查已有安装。运行 `node install.cjs`，选 Codex、Claude Code、Antigravity 或全部。也可使用下方的系统脚本。保留最后打印的撤回命令。如果系统拦截下载的启动脚本，请先核对来源和完整性，保持系统防护开启。
3. 从旧版通用脚本升级时选原来的应用。若提示文件已被编辑或不属于这个安装器，请先备份并检查旧安装。用原安装器管理旧版入口，切勿手动覆盖其他版本的目录。通用脚本不会读取一键版保管的密钥。
4. 在所选应用的新对话里说“只预览分工”。想查看原有助手就说“看看我的助手”。想加别家的服务，再说“加一个千问帮我核算”或“只用我电脑里的 Ollama”。添加后先停用，另行确认开启。设置只保存在当前电脑的系统账号内。

| 可选助手 | 准备好什么 |
| --- | --- |
| Grok、千问、Kimi、GLM | 自己的标准 API、可用地区和文字模型编号。每种服务一个模型。变量名见[自由组队](skills/crew/providers.md)。 |
| Ollama、LM Studio | 已安装并运行的本机服务和文字模型。只使用固定回环端口。先确认服务本身不转发到云端。 |

**先看名单，再决定是否发送。** 模型会员和 API 授权分开。添加、开启、查用量不会自动批准收费。涉及按量请求时核对名单、摘要和次数。用户明确要求只用订阅时，排除所有新增接口。服务报错或用量不明时不自动重发。

**讨论和继续做。** 说“大家各自给一个建议”，接着说“用第二个方案，先写出正文”。Codex 主持时可单独记下哪条建议解决了问题。你说“以后所有项目都先给结论”时会先确认保存范围。项目经验只在项目里起作用，明说“只限这次”就不保存。

**换电脑继续。** 在两台电脑安装通用版。让原助手“只导出我确认过的进度摘要”，核对内容和路径，自己把文件交给另一台电脑。在目标项目说“先看看这份接力文件”。也可在两端分别选择同一个私人同步目录，文件夹的名字由你决定。程序不负责同步目录。可选的 Google Drive 方式要求主持应用已有能核对私人权限的连接器。两边各自登录，另行准备工程文件和助手权限。[操作说明](skills/crew/portable.md) · [隐私说明](SECURITY.md#中文)

### 短文和用量

- 说“请 Gemini 把这段改成 100 字以内的邀请，只给正文”。符合条件时，预览会写明精简档和型号。只邀请 Gemini 的短文可以减少上下文和思考量。你可以要求保留原档。复杂任务不使用短文档。默认 Gemini 最高中档。需要让它跟着任务升档时，说“调整 Gemini 分工”，选择“跟随难度”。
- 发送前看 AGY 返回的型号和档位。无法核对时会停下。切换会话的设置与生成请求分别核对。不会仅凭助手自称来确认，也无法证明服务商内部用了哪台服务器。
- 说“把这个项目的三个步骤归在这次用量里”。确认对应的任务、步骤和来源后，只读匹配的回执。已关联的个人版步骤只计一次。缺失、冲突或未知金额都会提示。思考包含在输出里，模型总量不等于可见字数。按量价格仅作估算。

### 启动脚本和旧版一键安装包

**Mac 一键版 · Codex**　[下载 v1.3.1-macos](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.1-macos/Plugin-crew-quota-v1.3.1-macos.zip)，在 macOS 13.5 或更高版本上解压并打开 `Crew + Quota.app`。安装器内置 Node.js。可跳过 DeepSeek，或把自己的密钥存到本机钥匙串。重新打开安装器可更换密钥、停用或恢复。此版本未经 Apple 公证。[查看兼容性与安全说明](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/tag/v1.3.1-macos)。安装完成后在 Codex 新开对话，此流程不使用下面的编号菜单。

**Windows 一键版**　[下载 v1.3.2-windows](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.2-windows/Plugin-crew-quota-v1.3.2-windows.zip)，完整解压后双击 `Crew-Quota.exe`。目标系统为 Windows 10 22H2 / 11 x64 或 Windows 11 ARM64。选择要用的应用后，可跳过 DeepSeek，或输入两次自己的密钥。安装完成后在应用中新开对话。内置 Node.js，无需管理员权限。安装器未经代码签名，Windows 可能显示安全提示。请核对下载来源和 [SHA-256](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.2-windows/Plugin-crew-quota-v1.3.2-windows.zip.sha256)，保留系统防护。

**v1.4.0 通用版**　Windows 用 `install-windows.cmd`，macOS 用 `install-macos.command`。也可以在解压目录运行 `node install.cjs`。安装器不代登录或安装顾问程序。下方菜单和脚本命令适用于通用版。

| 选项 | 主平台 | 技能目录 |
| --- | --- | --- |
| 1 | [Codex](https://developers.openai.com/codex/skills/) | `~/.agents/skills/` |
| 2 | [Claude Code](https://code.claude.com/docs/en/skills) | `~/.claude/skills/` |
| 3 | [Antigravity](https://antigravity.google/docs/skills/) | `~/.gemini/config/skills/` |
| 4 | 全部安装 | 分别写入以上目录 |
| 5 | [个人设置](preferences.md#中文) | 只调整偏好，不安装 |
| 6 | 分工与 Claude 渠道 | 逐位设置职责或只修改渠道 |

直接按回车只做离线自检。安装后新开对话，在项目里 [试一次预览](README.md#中文)。菜单找不到技能时，检查是否选择了当前应用，尤其是 Antigravity 的专属入口。

### 批量整理，少做重复工作

先说“只预览，按编号整理这批反馈”。看谁会收到材料、本次预计调用几次，再决定是否付费。按量调用默认关闭。已有分工或明确点名优先。

| 你想做什么 | 允许 DeepSeek 且没有另设分工时 |
| --- | --- |
| 给 100 条已有的界面反馈去重 | 一份材料交给 DeepSeek，首轮一次 |
| 从 80 份架构设计文档提取标题 | 交给 DeepSeek，不要求重写架构 |
| 整理反馈，再做界面设计 | DeepSeek 整理，设计负责人负责新方案 |
| 两批数据跨表核对冲突 | 首轮两次，另可确认一次汇总核对 |

主持人把已脱敏条目单独交给 DeepSeek。其他顾问只需任务摘要。请先检查共享说明里是否误放原文。若希望仅由主持人处理，请直接说“这次不要外发”。[批量分工与收费](skills/crew/workflows.md) · [核对编号与金额](skills/crew/local.md)

### 选择顾问

- **Codex 主持**时，Gemini 通过 [AGY CLI](https://antigravity.google/docs/cli/reference/) 接入。Claude 可以走 AGY，也可以单独走官方 CLI。在 AGY 中用 `agy models` 确认型号，Gemini 和 Claude 可能共用额度。
- **Claude Code 主持**时，在本机的 Claude Code 会话里输入 `/crew`。可以邀请 Gemini、Codex 或经授权的 DeepSeek。两个渠道的 Claude 都会跳过。
- **Antigravity 主持**时，AGY 顾问通道停用。使用 Gemini 主持时可请独立的 Claude Code CLI。若当前模型为 Claude，两条 Claude 路径都会跳过。若为 GPT 则跳过 Codex。模型不明时先确认。
- 要请 **Codex** 做顾问，请用 ChatGPT 账号登录支持 [非交互模式](https://developers.openai.com/codex/noninteractive/) 的本机 Codex。仅 API 密钥登录不适用。检查只识别标准位置的本机程序，发现程序不代表账号有可用额度。
- **DeepSeek** 可选。Windows 一键版使用当前用户的 DPAPI 加密，Mac 一键版使用钥匙串。重新打开安装器即可补录、更换或停用。Windows 停用后保留加密密钥。一键版无需设置环境变量。通用版脚本使用 `CREW_DEEPSEEK_API_KEY`。按量派工需另行授权。不要把密钥发到对话里。

### 想让 Claude 当顾问？

Windows 选「分工与渠道」（旧版选 `6`），再选 `2`，只修改邀请 Claude 的渠道。也可以对主助手说“设置分工，Claude 走官方 CLI”。保留 AGY 的用户无需操作。

1. 在自己的电脑上安装 [官方 Claude Code](https://code.claude.com/docs/en/setup)，在它自己的界面登录。Crew 识别 Windows 的 `~/.local/bin/claude.exe` 和 macOS 的 `~/.local/bin/claude`、`/opt/homebrew/bin/claude`、`/usr/local/bin/claude`。仅识别标准路径中的原生程序。
2. 用 `$crew 只预览，请 Claude 看一眼这段说明` 检查渠道。预览只查程序是否可见，不验证登录或剩余额度。实际邀请前，再确认这次可以使用该账号。
3. 你确认后，Crew 才在临时目录调用自己的 [Claude Code CLI](https://code.claude.com/docs/en/cli-reference)。使用支持 `--restricted` 的版本（2.1.248 起）。若无法确认官方账号登录、只检测到 API 凭据，或版本不兼容，邀请会停止。请自行在 Claude Code 里核对登录和用量，Crew 不自动重试、换平台或改用 API。

### 换个应用继续

1. 在同一台电脑、同一系统账号下更新用到的入口。打开同一项目文件夹。用本版开始一项任务。
2. 在原对话说 `$crew 交给 Claude Code 继续`，检查目标、进度、限制和下一步，确认后才交出。等待期间如要改主意，说“撤回交接”。
3. 去 Claude Code 说 `/crew 查看交接`。核对摘要后说“确认接手”。原窗口随即停止负责这项任务。转到 Codex 或 Antigravity 也一样，换成对应的应用名和前缀即可。

邀请保留 24 小时，确认页 10 分钟有效。换应用后，原编号、验收进度和已用额度不变，付费许可与原会话开关不会转移。需要另行确认新的执行计划。检查正在运行、文件有变、回执不明或原任务已结束时，先回原对话核对。旧版本没有绑定发起会话的任务请在原应用处理。接力不启动其他应用，也不在不同电脑间同步。

### 看懂用量

派工前显示插件预计发出的首轮请求和可选复核。比如两批整理加一次可选复核，首轮两次，最多三次。想省一点可说“设置节流”，想调整记忆可说“查看项目记忆”。详见 [偏好设置](preferences.md#中文)。

想知道“这个项目用了多少”，请查项目用量。想知道“账号还剩多少”，请明确查询余额。后者只会联系你在设置中允许的来源，默认包括 [Codex](https://developers.openai.com/codex/app-server/)、AGY 和已配置的 [DeepSeek](https://api-docs.deepseek.com/zh-cn/api/get-user-balance/)。Claude Code 自己的订阅请在客户端输入 `/usage` 查看。

今天和本周按顾问请求发起时的本地日期统计，每周从周一开始。缓存已计入输入，思考已计入输出。缺少回执时用量可能不完整。DeepSeek 费用参考 [公开费率](https://api-docs.deepseek.com/zh-cn/quick_start/pricing/)，实际扣费请查账单。

### 更新与撤回

升级时重新安装原来选过的入口。已有目录会先检查再归档。自检显示 `current` 表示已是当前版本，`absent` 表示未安装，`different` 表示其他受管理版本，`protected` 表示需要保留现有文件。请先核对并备份改动，避免强行覆盖。

卸载保留记录和备份。想撤回一次变更，请用该次输出的编号。后续有编辑时恢复会停止。具体命令见 [命令表](#commands)。

## English

### Install the v1.4.0 universal package

1. Install [Node.js 24](https://nodejs.org/). Download [Plugin-crew-quota-v1.4.0.zip](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.4.0/Plugin-crew-quota-v1.4.0.zip) and [Plugin-crew-quota-v1.4.0.zip.sha256](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.4.0/Plugin-crew-quota-v1.4.0.zip.sha256). Verify the archive with `Get-FileHash .\Plugin-crew-quota-v1.4.0.zip` on Windows or `shasum -a 256 Plugin-crew-quota-v1.4.0.zip` on Mac. Compare the digest, then extract the whole folder.
2. In that folder run `node install.cjs doctor`, then `node install.cjs`. Select Codex, Claude Code, Antigravity or all three. Save the undo command. The scripts below are optional launchers. Keep system protections enabled.
3. To upgrade a managed script installation, select the same hosts. If setup reports edited or unrecognized files, back them up and check the earlier installation. Use its original installer to manage existing entries. The universal package does not read keys from the bundled installers.
4. In a new chat, try “Preview only. Show who could help.” Ask to add a provider only when needed. New entries start disabled. Enabling and spending are separate decisions.

**Optional services.** For Grok, Qwen, Kimi and GLM, choose one supported text model per service and the right region. Use your own standard API credentials. See the [provider table](skills/crew/providers.md) for variable names. For Ollama or LM Studio, run a trusted local server and verify that it does not forward requests to a cloud service. Review the recipients and summary before dispatch. Approve metered use by name each time.

**Collect ideas and continue.** Try “Everyone, give me one idea”, then “Use the second idea to write the invitation”. In Codex, record which specific suggestion worked if you wish. Keep one-off instructions temporary. Confirm a broader scope before saving a preference across projects.

**Change devices.** Install the universal version on both devices. Ask the first host to preview and export an approved progress summary. Transfer the file yourself and ask the receiving host to inspect it. You may also choose a private folder synced by your own software. Google Drive handoffs require an authorized connector with private permission checks. Prepare working files and logins independently. [File transfer](skills/crew/portable.md) · [Privacy](SECURITY.md#english)

### Short writing and usage

- Try “Ask Gemini for one brief invitation under 100 words. Text only.” Check the profile in the preview. The lean profile is for one Gemini writer. Keep the standard profile on request. Complex tasks skip the short-text profile. Gemini normally stays at Medium or below. Say “Change Gemini’s role” and choose “Scale with difficulty” to opt in to higher levels.
- Crew verifies the AGY model and effort before sending. The session selection and the generation process have separate checks. A missing selection stops the request. These checks report the local client’s settings and cannot attest to the provider’s internal routing.
- Ask to group steps in the same project. Confirm the parent, steps and source first. Quota reads the matching counters, removes duplicates and flags missing or conflicting receipts. Output includes thinking when reported. Token totals differ from visible text length. Metered prices are estimates.

### Launchers and earlier bundled installers

**Mac installer for Codex** · On macOS 13.5 or later, [download v1.3.1-macos](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.1-macos/Plugin-crew-quota-v1.3.1-macos.zip), unzip and open `Crew + Quota.app`. Node.js is bundled. Skip DeepSeek or store your own key in the local Keychain. Reopen the installer to switch it off, re-enable it or change your key. This build is not notarized. [Read the compatibility and security notes](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/tag/v1.3.1-macos). Open a new Codex chat after setup. The numbered menu below applies to the script installer.

**Windows installer** · [Download v1.3.2-windows](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.2-windows/Plugin-crew-quota-v1.3.2-windows.zip), unzip and open `Crew-Quota.exe` on Windows 10 22H2 / 11 x64 or Windows 11 ARM64. Choose an app. Select **不使用 DeepSeek** to skip or **接入 DeepSeek** to enter the same key twice. Start a new chat after setup. Node.js is bundled. Windows may display a warning because the installer is unsigned. Check the [SHA-256](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.2-windows/Plugin-crew-quota-v1.3.2-windows.zip.sha256) and leave system protections enabled.

**v1.4.0 universal scripts** · Run `install-windows.cmd` on Windows or `install-macos.command` on macOS. Alternatively, run `node install.cjs` from the extracted folder. Sign in to each advisor separately.

| Option | Host app | Skills folder |
| --- | --- | --- |
| 1 | [Codex](https://developers.openai.com/codex/skills/) | `~/.agents/skills/` |
| 2 | [Claude Code](https://code.claude.com/docs/en/skills) | `~/.claude/skills/` |
| 3 | [Antigravity](https://antigravity.google/docs/skills/) | `~/.gemini/config/skills/` |
| 4 | All three | Each folder above |
| 5 | [My preferences](preferences.md#english) | Edit preferences without installing |
| 6 | Roles and Claude channel | Set roles one by one or change only the channel |

Press Enter without choosing a number to run an offline check. After installation, open a new chat in a project and [try a preview](README.md#english). If the skills are missing, check that you installed the right entry for your app. Antigravity has its own folder.

### Avoid repeating batch work

Start with “Preview only. Organize this feedback by ID.” Review the recipients and call count before deciding. Paid calls are off by default. Your saved roles and named choices take precedence.

| Goal | With DeepSeek approved and no custom roles |
| --- | --- |
| Deduplicate 100 existing design comments | One packet, one DeepSeek call |
| Extract titles from 80 architecture documents | DeepSeek extracts titles without rewriting the architecture |
| Sort feedback and redesign the screen | DeepSeek sorts. The designer proposes changes. |
| Resolve conflicts across two batches | Two initial calls, with one optional review upon confirmation |

The host sends sanitized rows separately to DeepSeek. Other advisors need only a common brief. Check that the brief contains no original rows. To keep the work with the host, say “Do not send this to advisors.” [Routing and calls](skills/crew/workflows.md) · [Check IDs and amounts](skills/crew/local.md)

### Choose advisors

- **Codex as host** invites Gemini via the [AGY CLI](https://antigravity.google/docs/cli/reference/). Claude can use AGY or a separate Claude Code CLI. Check AGY models with `agy models`. Gemini and Claude on AGY may share usage limits.
- **Claude Code as host** accepts `/crew` in a local session. It can invite Gemini, Codex or an approved DeepSeek advisor. It skips Claude on both channels.
- **Antigravity as host** disables AGY as an advisor channel. Gemini can invite the independent Claude Code CLI. An active Claude model excludes both Claude channels. An active GPT model excludes Codex. Confirm an unknown family first.
- To invite **Codex**, sign in with a ChatGPT account on a version that supports [non-interactive mode](https://developers.openai.com/codex/noninteractive/). API-key-only sign-in is unsupported. The check looks for native programs in standard locations. It cannot confirm your remaining quota.
- **DeepSeek** is optional. Windows encrypts your key with user-scoped DPAPI. Mac uses Keychain. Reopen setup to add, replace or disable a key. Disabling on Windows keeps the encrypted key. The universal scripts use `CREW_DEEPSEEK_API_KEY`. Approve paid tasks individually and keep keys out of chat.

### Invite Claude from another app

Select `6`, then `2` in setup to change only the Claude channel. Or ask your host to “Set up roles and use the official CLI for Claude.” Existing AGY users can keep their current channel.

1. Install [Claude Code](https://code.claude.com/docs/en/setup) on your own computer and sign in there. Crew looks for a native executable in `~/.local/bin/claude.exe` on Windows and `~/.local/bin/claude`, `/opt/homebrew/bin/claude` or `/usr/local/bin/claude` on macOS.
2. Try `$crew Preview only. Ask Claude to check this paragraph.` The preview checks for an executable. Sign-in and remaining usage are unverified. Confirm use of this account for the current task before sending.
3. Only after confirmation does Crew run your [local Claude Code CLI](https://code.claude.com/docs/en/cli-reference) in a temporary folder. Use a release with `--restricted` (v2.1.248 or later). An unverified login, API-only credentials or an incompatible CLI stops the invitation. Check your account and usage in Claude Code. Crew will never retry automatically or switch providers or credentials.

### Continue in another app

1. Update each app entry under the same OS account on one computer. Open the same project folder. Start a task with this version.
2. Say `$crew Hand off to Claude Code` in the original chat. Check the goal, progress, limits and next step before confirming. Say “cancel handoff” there if you change your mind.
3. In Claude Code, say `/crew Show handoffs`. Review the summary and confirm takeover. The previous chat releases the task. Use the same steps with the appropriate names and prefixes for Codex and Antigravity.

Offers expire after 24 hours and confirmation previews after 10 minutes. The run ID, completed checks and usage stay with the project. Approvals and chat switches stay behind. Review a fresh execution plan. Resolve running checks, changed files or uncertain receipts in the original chat. Completed tasks and older unbound tasks cannot transfer. Crew does not launch another app or sync across devices.

### Understand usage

Preview initial calls and optional follow-ups before consulting anyone. For example, two batches and one optional review mean two initial calls and at most three overall. Ask to “set efficiency mode” or “show project memory”. See [Preferences](preferences.md#english).

Ask for project usage to see local records. Your balance settings control which providers are contacted. The default sources are [Codex](https://developers.openai.com/codex/app-server/), AGY and [DeepSeek](https://api-docs.deepseek.com/zh-cn/api/get-user-balance/) when configured. For Claude Code’s own subscription, use `/usage` in that app.

The start time of each advisor request determines its local day and week. Weeks begin on Monday. Input includes cache hits. Output includes reasoning tokens. Missing receipts can leave totals incomplete. DeepSeek estimates use [published rates](https://api-docs.deepseek.com/zh-cn/quick_start/pricing/). Check your bill for actual charges.

### Update or undo

Reinstall the same entries to update. The installer checks existing files before archiving them. The offline check reports `current` for a match, `absent` for a missing entry, `different` for a different managed version and `protected` for files that need review. Back up any edits before proceeding.

Uninstalling keeps records and backups. To undo a change, use the ID printed at the time. Restore stops if files have changed since then. See [Commands](#commands).

## Commands

**Windows 一键版 / Windows installer**

在 PowerShell 中按架构选择目录。ARM64 用户将 `x64` 换为 `arm64`。以下命令只检查安装状态。下方通用版命令在通用版解压目录执行。

Use PowerShell and replace `x64` with `arm64` on ARM64. This command checks installed skills. The subsequent commands apply to the universal script package.

```powershell
$d = "$HOME/.crew-quota/windows/v1.3.2-x64"
& "$d/node.exe" "$d/install.cjs" doctor
```

**v1.4.0 通用脚本 / Universal scripts**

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
Get-FileHash -Algorithm SHA256 .\Plugin-crew-quota-v1.3.2-windows.zip
```

macOS · 将 ZIP 和校验文件放在同一目录 / Keep both files together

```sh
shasum -a 256 -c Plugin-crew-quota-v1.3.1-macos.zip.sha256
```

通用版校验文件 / ZIP digest · [Plugin-crew-quota-v1.4.0.zip.sha256](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.4.0/Plugin-crew-quota-v1.4.0.zip.sha256)

**从源码测试和打包 / Test and build from source**

Windows 一键版请解压[安装器源码包](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.2-windows/Plugin-crew-quota-source-v1.3.2-windows.zip)，在 `source` 目录按 README 使用 Go 和 Python 运行 `python3 -B build.py`。下方命令仅生成通用版脚本包。Mac 独立安装器使用 [macos 分支](https://github.com/pizaaman-jigino/Plugin-crew-quota/tree/macos) 的源码包，在解压后的 `source` 目录运行 `./build-release.sh`。

For Windows, extract the [installer source](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.2-windows/Plugin-crew-quota-source-v1.3.2-windows.zip) and run `python3 -B build.py` from `source` with Go installed. The commands below build the universal scripts. For Mac, extract the macOS source asset and run `./build-release.sh` from its `source` directory.

```sh
node --test test/*.test.cjs
node release.cjs dist windows
```
