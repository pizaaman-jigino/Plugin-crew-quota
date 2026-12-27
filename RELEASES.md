# Plugin-crew-quota · 版本说明 / Release notes

[中文](#中文) · [English](#english) · [首页 / Home](README.md) · [安装 / Setup](guide.md)

## 中文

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
