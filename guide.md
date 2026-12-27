# 安装、顾问和恢复

## 不熟悉命令行时

先确认下载文件来自项目发布页，完整解压。按 README 的方法打开安装程序。数字 1 对应 Codex，2 是 Claude Code，3 是 Antigravity，4 是三个入口。按回车查看自检结果。安装前看到 absent 表示该入口尚未安装。current 表示已安装且文件相符。protected 表示同名文件需要保留，different 表示其他受管理版本。

若系统策略阻止运行，先找电脑管理员或核实来源。不要为安装本工具关闭系统保护。

## 在终端操作

在解压目录打开 PowerShell 或终端，按需执行其中一条。

~~~text
node install.cjs doctor
node install.cjs install codex
node install.cjs install claude
node install.cjs install agy
node install.cjs install all
~~~

只装对应应用就能在其中主持。安装程序将 crew 和 quota 放到个人技能目录。请检查新对话中能否看到两个名字。

| 主平台 | 个人技能目录 | 识别方式 |
| --- | --- | --- |
| [Codex](https://developers.openai.com/codex/skills/) | `~/.agents/skills/` | 入口和当前对话 ID 一致才启用 |
| [Claude Code](https://code.claude.com/docs/en/skills) | `~/.claude/skills/` | 技能展开的当前会话号。自定义模型服务需要另外确认模型 |
| [Antigravity](https://antigravity.google/docs/skills/) | `~/.gemini/config/skills/` | 专属入口优先。首次使用生成独立临时编号，每轮核对模型系列 |

如果 AGY 发现共享目录里的 Codex 入口，请执行 `node install.cjs install agy` 后重新打开应用。使用非默认配置目录、其他工具嵌套启动、会话号缺失或只装网页端可能导致识别失败。请从对应的原生应用单独打开。不要伪造环境变量。

## 需要谁就准备谁

- 只用本地检查时无需顾问。向 [Antigravity CLI](https://antigravity.google/docs/cli/reference/) 的 Gemini 或 Claude 请教前，确保本机安装 agy 并完成本人登录。可在本地运行 `agy models` 查看可用模型。本工具使用固定型号，实际可用性取决于版本、地区和订阅。对应型号不存在时会停止，不改用其他模型。两者可能共用同一平台额度。AGY 自己主持时整个 AGY 顾问入口停用。
- 请 Codex 做顾问时，使用支持 [Codex 非交互模式](https://developers.openai.com/codex/noninteractive/) 的新版本，在本机通过 ChatGPT 账号登录。仅识别标准位置的原生可执行文件，拒绝仅 API 密钥登录和项目里的脚本。预览显示已发现不保证订阅、登录或模型仍然可用。
- 可选 DeepSeek 用官方 HTTPS 接口，不需要 DSH CLI。只在你希望按量使用时，借助本机可信的密钥管理工具向启动的主应用注入专用环境变量 `CREW_DEEPSEEK_API_KEY`。请勿写入项目、对话、Git 或命令历史。移除变量并重启宿主即可停用。打开调试日志时可能拒绝使用。只有同意按量、预览列出 dsh 和确认本次派工后才允许调用生成接口。
- 自检只查安装目录。要看本次分工，请在主平台输入 crew 的「只预览」指令。明确询问账户余额时 quota 会读取 [Codex 额度](https://developers.openai.com/codex/app-server/)、AGY 额度和已配置的 [DeepSeek 余额](https://api-docs.deepseek.com/zh-cn/api/get-user-balance/)。Claude Code 自己的额度请用其 `/usage`。DeepSeek 估价参照 [官方价格](https://api-docs.deepseek.com/zh-cn/quick_start/pricing/)，缓存和思考不重复累加。

## 更换、卸载和撤销

重复安装相同版本不会重置记录。替换受管理的版本前，安装程序先检查文件是否改过，原文件移到 `~/.crew-quota/archives/`。发现同名的其他插件、链接、手动修改或目录异常时，先停止并核对原文件，不要强行覆盖。

~~~text
node install.cjs uninstall agy
node install.cjs uninstall all
node install.cjs restore 上一次输出的撤回编号
~~~

每次变更显示自己的撤回编号。恢复只适用于与变更后状态相同的目录，不能覆盖后续编辑。卸载只移动受管理的技能文件，保留本地数据。若要彻底清除本工具数据，先卸载并退出所有入口，确认不再需要账本、项目备份和撤回功能，再自行处理个人目录下的 `.crew-quota`。不要删除存放其他技能的目录。

## 核对下载

在 Windows 使用 `Get-FileHash -Algorithm SHA256 .\Crew-Quota-v1.0.0.zip`。在 macOS 把校验文件与 ZIP 放在一起，在该目录执行 `shasum -a 256 -c Crew-Quota-v1.0.0.zip.sha256`。核对发布页中的校验值。哈希只能证明内容与给定文件一致。

源码仓库包含离线测试和可复现打包脚本。使用 Node.js 24 执行 `node --test test/share.test.cjs test/integration.test.cjs test/paths.test.cjs test/flow.test.cjs test/release.test.cjs`，再用 `node release.cjs dist` 生成相同内容的 ZIP。
