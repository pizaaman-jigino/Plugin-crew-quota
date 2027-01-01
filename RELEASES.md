# Plugin-crew-quota · 版本说明 / Release notes

[中文](#中文) · [English](#english) · [首页 / Home](README.md) · [安装 / Setup](guide.md)

## 中文

### v1.4.0 · 自选助手和跨设备接力

- 在熟悉的聊天窗口里听取不同意见，选中已有建议可以直接继续。Codex 主持的讨论可核对分歧、组合建议和登记实际效果。
- 可分别添加 Grok、千问、Kimi、GLM、Ollama 和 LM Studio。新助手默认关闭。按量接口按本轮名单授权，缺少用量或单价时标为未知。
- 本机可按范围保存回答偏好、项目经验和建议效果。简单创意工作在两个合适的订阅人选中可参考近期余量和实际反馈。
- 跨设备只传确认过的摘要。支持手动文件、自选目录和有合适连接器的私人 Google 云端硬盘。
- [通用脚本包](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.4.0/Plugin-crew-quota-v1.4.0.zip) · [SHA-256](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.4.0/Plugin-crew-quota-v1.4.0.zip.sha256) · Windows 和 macOS 需要 Node.js 24。下方的旧版一键安装包保持原版本。

### 分平台下载

- [v1.3.2-windows](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/tag/v1.3.2-windows) · [Windows 安装包](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.2-windows/Plugin-crew-quota-v1.3.2-windows.zip) · [SHA-256](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.2-windows/Plugin-crew-quota-v1.3.2-windows.zip.sha256) · [Source](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.2-windows/Plugin-crew-quota-source-v1.3.2-windows.zip) · 正式版，解压后双击 `Crew-Quota.exe`，内置 Node.js，DeepSeek 密钥可跳过，未签名。Windows x64 已通过安装、跳过、模拟密钥加密保存、重开与停用测试。
- [v1.3.1-windows](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/tag/v1.3.1-windows) · [Windows 安装包](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.1-windows/Plugin-crew-quota-v1.3.1-windows.zip) · [SHA-256](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.1-windows/Plugin-crew-quota-v1.3.1-windows.zip.sha256) · 需 Node.js 24。
- [v1.3.1-macos](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/tag/v1.3.1-macos) · [Mac 一键安装包](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.1-macos/Plugin-crew-quota-v1.3.1-macos.zip) · [SHA-256](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.1-macos/Plugin-crew-quota-v1.3.1-macos.zip.sha256) · Codex 专用，内置 Node.js，DeepSeek 可选。未经 Apple 公证。

**后续发版规则**　Windows 和 macOS 独立更新。发布名称和 Git 标签分别固定为 `vX.Y.Z-windows` 与 `vX.Y.Z-macos`，安装包使用 `Plugin-crew-quota-<标签>.zip`，校验文件追加 `.sha256`。更新时只递增对应平台的数字版本，测试版使用 GitHub 的 Pre-release 标记。发布后更新首页该平台的中英文链接，保留另一平台和旧版下载地址。每次从相应标签直接下载并校验，不用跨平台共享的 latest 链接。

### v1.3.1 · Gemini 专注创意发散

- 默认由 Gemini 用中档提供创意和备选方向。深度推理与复杂复核优先交给 Codex 和 Claude，当前主持人承担自己的部分。已授权的批量基础工作仍优先交给 DeepSeek。
- 在“设置分工”里选择 Gemini 的参与范围和档位。可只改一次、当前项目或个人默认值。点名、已有分工和必需复核仍然有效。按量请求仍需授权。
- 创意任务使用精简上下文。运行回执区分启动、提交和返回，便于排查等待。不会因超时自动换人或重发。
- 升级时请更新用到的所有应用入口，再新开对话。要退回较早版本，先把新版的个人和项目 Gemini 选项设为“沿用上层”。

[下载 v1.3.1](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.1/Plugin-crew-quota-v1.3.1.zip) · [SHA-256](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.1/Plugin-crew-quota-v1.3.1.zip.sha256)

### v1.3.0 · 自定分工、跨应用接力与批量处理

- 第一次协作可按助手指定主做、复核和不参与的事项。可跳过引导，也能单独调整项目。邀请 Claude 时，可选择 AGY 或官方 Claude Code CLI。
- 在同一台电脑、同一用户的同一项目内，Codex、Claude Code 与 AGY 可以交接。交出和接手前分别确认摘要。项目记忆只保存你确认的决定。
- 派工前显示首轮和可选复核次数。短句编辑可由主持人完成，AGY 精简档用于合适的短文。可将已授权的批量明细只交给 DeepSeek，并在本机核对编号和金额。按量调用默认关闭，额外付费复核仍需确认。
- Quota 可合并同一项目中确认关联的回执。修复大批次回执合并问题。估价不等于账单，缺失回执单独标明。
- 从旧版升级请更新所有用到的入口，再开新对话。保留受管理的设置与记录。若发现同名自定义技能，安装器会停止并保留现有文件。

[下载 v1.3.0](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.0/Plugin-crew-quota-v1.3.0.zip) · [SHA-256](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.0/Plugin-crew-quota-v1.3.0.zip.sha256)

### v1.1.0 · 个人设置

- 选安装器的 `5`，或在对话中 [调整个人偏好](preferences.md#中文)。可选顾问、分工、协作时长、语言、答复详略、用量范围和余额来源。
- AGY 额度查询从 15 秒延长至 45 秒，可改为 15 至 300 秒。能区分本机等待超时和 AGY 返回的超时。
- DeepSeek 仍需逐单授权。新增每单次数上限，含分批和复核。修改设置后请重新预览派工。
- 从 v1.0.0 或 v1.0.1 升级时，请更新所有使用的应用入口。旧版不识别个人偏好。

### v1.0.1 · 项目改名与双语说明

- 仓库和新安装包统一使用 **Plugin-crew-quota**。原有指令、安装目录和本机记录保持不变。
- 首页、指南、隐私说明、技能说明和安装提示均提供中文和英文。两种语言都有只预览分工的例子。
- 已装 v1.0.0 的用户可直接安装相同入口，无需先卸载。遇到手动改过的文件，安装器会保留原件并停止。

### v1.0.0 · 首次发布

Windows 和 macOS 首版支持 Codex、Claude Code、Antigravity。Crew 根据主持平台选择其他顾问。Quota 按项目统计顾问用量。历史版本继续使用发布时的包名和校验值。

## English

### v1.4.0 · Bring your own assistants and resume on another device

- Ask for independent views and reuse earlier suggestions. Codex can check disagreements, combine specific points and track their outcomes.
- Choose Grok, Qwen, Kimi, GLM, Ollama or LM Studio. Each starts disabled. Approve metered services by name for the current request. Missing usage and prices stay unknown.
- Save preferences and project lessons within the requested scope. Recent capacity and confirmed feedback can guide interchangeable subscription choices for simple creative work.
- Transfer an approved progress summary manually, through a chosen folder, or with a compatible private Google Drive connector.
- [Universal script package](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.4.0/Plugin-crew-quota-v1.4.0.zip) · [SHA-256](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.4.0/Plugin-crew-quota-v1.4.0.zip.sha256) · Requires Node.js 24 on Windows and macOS. The bundled installers below remain at their previous versions.

### Downloads by platform

- [v1.3.2-windows](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/tag/v1.3.2-windows) · [Windows ZIP](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.2-windows/Plugin-crew-quota-v1.3.2-windows.zip) · [SHA-256](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.2-windows/Plugin-crew-quota-v1.3.2-windows.zip.sha256) · [Source](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.2-windows/Plugin-crew-quota-source-v1.3.2-windows.zip) · Stable release, unsigned. Open `Crew-Quota.exe` after extraction. Includes Node.js. The DeepSeek key is optional. Windows x64 passed tests for installation, skipping setup, saving an encrypted dummy key, reopening and disabling access.
- [v1.3.1-windows](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/tag/v1.3.1-windows) · [Windows ZIP](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.1-windows/Plugin-crew-quota-v1.3.1-windows.zip) · [SHA-256](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.1-windows/Plugin-crew-quota-v1.3.1-windows.zip.sha256) · Requires Node.js 24.
- [v1.3.1-macos](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/tag/v1.3.1-macos) · [Mac ZIP](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.1-macos/Plugin-crew-quota-v1.3.1-macos.zip) · [SHA-256](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.1-macos/Plugin-crew-quota-v1.3.1-macos.zip.sha256) · Codex only. Node.js included. DeepSeek optional. No Apple notarization.

**Release convention** · Publish each platform independently. Use `vX.Y.Z-windows` or `vX.Y.Z-macos` for both title and Git tag. Package as `Plugin-crew-quota-<tag>.zip` plus `.sha256`. Increment only that platform’s numeric version. Use the GitHub Pre-release flag for test builds. Verify the direct download and update only that platform’s links in both languages. Preserve previous URLs.

### v1.3.1 · Gemini for brainstorming

- Gemini uses Medium for ideas and alternatives by default. Codex and Claude handle deeper reasoning and review, with the host covering its own part. DeepSeek remains the first choice for approved routine batches.
- Choose a Gemini role and reasoning level for one request, one project, or your account. Named advisors, saved roles and required checks take precedence. Paid calls still need approval.
- A lean profile trims the context for brainstorming. Live receipts distinguish startup, submission and response. A timeout never starts an automatic retry or switches providers.
- Upgrade every host you use and open a new chat. Before rolling back, reset any new personal and project Gemini choices to Inherit.

[Download v1.3.1](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.1/Plugin-crew-quota-v1.3.1.zip) · [SHA-256](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.1/Plugin-crew-quota-v1.3.1.zip.sha256)

### v1.3.0 · Personal roles, handoffs and batch work

- Assign leads, reviewers and exclusions by advisor. Skip setup or customize one project. Invite Claude through AGY or the official Claude Code CLI.
- Hand off the same project between Codex, Claude Code and AGY under one account on this computer. Review the summary at both ends. Project memory stores only confirmed decisions.
- Preview initial and optional calls. The host can handle short edits. Suitable writing tasks can use a lean AGY profile. Send approved rows to DeepSeek alone and reconcile IDs and amounts locally. Paid calls are off by default. A paid follow-up requires separate approval.
- Quota combines receipts you link to a project task, including large batches. Missing records are flagged. See the provider’s bill for actual charges.
- Update all host entries you use, then open a new chat. Managed upgrades retain settings and records. The installer stops if it finds a custom skill with the same name.

[Download v1.3.0](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.0/Plugin-crew-quota-v1.3.0.zip) · [SHA-256](https://github.com/pizaaman-jigino/Plugin-crew-quota/releases/download/v1.3.0/Plugin-crew-quota-v1.3.0.zip.sha256)

### v1.1.0 · Personal preferences

- Choose `5` in setup or [edit preferences in chat](preferences.md#english). Pick advisors, assign tasks and choose collaboration scope, language, response length, usage scope and balance sources.
- AGY quota checks now wait 45 seconds by default, up from 15. Choose 15–300 seconds. Local timeouts and AGY errors have separate messages.
- DeepSeek still requires approval for each task. Set a per-task call cap including batches and reviews. Preview a new plan after edits.
- When upgrading from v1.0.0 or v1.0.1, update every app entry you use. Older versions ignore preferences.

### v1.0.1 · New project name and bilingual docs

- The repository and new download use **Plugin-crew-quota**. Commands, install paths and local records stay the same.
- The README, guides, privacy notes, skill instructions and installer prompts are available in Chinese and English. Both languages include a preview-only example.
- To upgrade from v1.0.0, reinstall the same entries. If the installer finds manual edits, it stops and preserves your files.

### v1.0.0 · First release

The first Windows and macOS release supports Codex, Claude Code and Antigravity. Crew selects advisors based on the host. Quota tracks advisor usage by project. The original download keeps its filename and checksum.
