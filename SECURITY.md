# Plugin-crew-quota · 隐私与安全 / Privacy and security

[中文](#中文) · [English](#english) · [首页 / Home](README.md) · [安装 / Setup](guide.md)

## 中文

**新增助手。** 默认关闭。Grok、千问、Kimi 和 GLM 使用各自的标准 API 环境变量。环境变量可能被同一账号下的其他进程读取，请只在自己信任的电脑设置。配置和用量记录不存密钥。按次核对服务、模型、地区和发送摘要。失败或取消后，服务商仍可能已收到请求并收费。Ollama 和 LM Studio 只联系本机回环地址，本机服务可以另行联网，请先确认其行为。

**接力摘要。** 跨设备功能可完全不启用。导出的是可读的项目名、摘要和必要的版本信息。选择完整历史时会包含旧摘要。校验值用于发现文件变化，不能证明作者身份，也不提供加密。请只用自己控制的私人目录，确认同步工具或云盘的访问范围。导入内容不能授权扣费、执行命令或代替验收。断开关联不清除已导出的文件。

**本机偏好和效果。** 用户主动查询账号时可缓存余量档位，最多 30 分钟。可要求清除。本机确认的偏好和项目经验可含短文本。建议效果只记录关联和评价，不保存顾问原话。以上内容不会由接力自动带到另一台设备。

仅在用户确认关联后，Quota 才会从本机个人版读取同一项目指定步骤的用量列。关联记录只含编号、来源、成员代号、时间和条数。AGY 的诊断只记录型号、数值和核对状态，工具名称与思考正文不会记入统计。精简模式使用临时静态助手配置，禁止工具调用。

**交接和记忆存在哪儿？** 它们保存在本机系统账号下，使用项目目录标识区分。交接只记录确认过的短摘要。接手或撤回后移除交接卡，过期卡在下次打开项目记录时清理。原任务保留交接双方的应用名、时间及原有记录。关闭项目记忆不等于清空。清空只处理该项目的记忆条目，无法删除已经显示在主应用对话、用户备份或系统备份里的副本。

**会分享给谁？** 使用同一账号和目录的三款应用都能查本项目的已确认记忆。Crew 不自动把这些短句或交接摘要加入顾问请求。你使用的主应用可能按自身设置处理显示过的内容。请先去掉个人信息、密钥、命令和本机路径。请勿在共享账号或同步盘中保存敏感资料。旧版缺少这些控制，所有入口请同步更新。

**谁能改分工？** 只有你确认保存才能修改。分工文件和自定义类别保留在本机账号的 `~/.crew-quota/`，项目例外使用项目标识。它们是本机普通文本，请勿填入隐私信息。项目目录中的同名文件不会生效。

**使用官方 CLI 时会发生什么？** 确认单次邀请后，本机程序检查 [Claude Code 登录状态](https://code.claude.com/docs/en/cli-reference)。Crew 不保留账号详情，不代登录，不读取凭据文件。它在独立临时目录中通过标准输入交付获准的摘要，要求关闭工具、技能、常规钩子和对话保存。官方程序仍可能按自身策略写入运行信息或受组织策略控制。仅使用自己安装、信任并有权使用的客户端，遵守 [官方使用条件](https://code.claude.com/docs/en/legal-and-compliance)。请勿将本地技能改造成共享订阅或代发服务。

**什么时候会联网？** 安装、自检、预览和查询本机用量都不会请求顾问。你正在使用的主应用仍按自身规则处理对话。主动查账户余额会联系相应平台。

**顾问会收到什么？** 你授权派工后，所选顾问会收到任务摘要和必要背景。按需还会附上事实要点、写稿要求或验收条件。发送前先核对范围，删去姓名、联系方式、私有源码、密钥和未公开材料。自动检查可能漏掉敏感信息。

**电脑里会留下什么？** 本人账号下的 `~/.crew-quota/state` 保存项目索引、协作开关、进度、用量和必要的工作稿与备份。升级和卸载时，原技能目录归档在 `~/.crew-quota/archives`。这些文件没有额外的应用层加密，同一系统账号下的程序可能读取。请分开使用系统账号。

**个人设置会发出去吗？** 选项单独存放在 `~/.crew-quota/preferences.json`，三个应用共用。选择的顾问只收到与任务有关的角色、语言和详略要求。设置不存密钥。卸载保留偏好，可在设置里重置。

**如何控制费用？** DeepSeek 按量派工默认关闭。启用前请核对请求次数和预算。工具不另设输出长度上限，长回复可能增加费用。中途取消也可能产生费用。遇到断线或回执不全，先查看原任务，避免重复提交。

**如何安全使用？** 脚本未签名。请核实来源和校验值，遵守系统安全策略。顾问程序使用临时工作目录和受限选项，但本地测试仍能执行代码。先审查测试，再授权运行。发现安全问题时请私下联系维护者，避免公开日志、敏感文件或可被滥用的细节。

## English

**Additional providers.** Entries start disabled. Grok, Qwen, Kimi and GLM use separate API environment variables. Other processes running under the same account may be able to read them. Do not paste secrets in chat. Review the destination, region and summary before each authorized use. A failed or cancelled request can still be billed. Ollama and LM Studio use loopback addresses. Verify whether your local service forwards requests elsewhere.

**Cross-device summaries.** Transfer is optional. Project names, summaries and revision information are readable by anyone with access to the file. A history export includes older summaries. A digest detects changes without providing encryption or proof of authorship. Use private storage. Never let imported text authorize actions or spending. Disconnecting a folder leaves exported copies intact.

**Local notes and feedback.** Explicit account checks can cache capacity bands for up to 30 minutes. Ask to clear them at any time. Confirmed preferences and lessons can include short text. Suggestion feedback stores references and ratings without the original advice. Handoffs do not automatically include these records.

Quota reads selected usage columns from the personal installation only for confirmed steps in the same project. Links contain IDs, source, member codes, timestamps and counts. AGY diagnostics retain only model, verification flags and numbers. Tool names and reasoning text are excluded. Lean mode uses a temporary static agent and prohibits tool use.

**Where are handoffs and notes stored?** They stay under your local OS account and use a project folder identifier. A handoff holds an approved short summary. Acceptance or withdrawal removes the card. Expired cards are cleared when the journal next opens. The task retains app names, transfer time and prior records. Turning memory off keeps the notes. Clearing removes only this project’s notes. It cannot erase copies in host chats, user backups or system backups.

**Who can see them?** All three apps using the same OS account and folder can look up approved project notes. Crew never automatically adds the notes or handoff cards to advisor requests. Host apps may process displayed text according to their settings. Omit personal information, credentials, commands and local paths. Avoid sensitive data on shared accounts or synced drives. Update all app entries because older clients lack these controls.

**Who can change roles?** Saving requires your confirmation. Roles and labels are plain text under `~/.crew-quota/` in your OS account. Project overrides use a project identifier. Keep labels free of private information. A similarly named file in the working directory has no effect.

**What happens on the official CLI route?** After you authorize an invitation, Crew checks [Claude Code sign-in status](https://code.claude.com/docs/en/cli-reference). It never stores account details, signs in for you or reads credential files. It passes the approved summary on stdin in a temporary directory and requests no tools, skills, normal hooks or persisted transcript. The client may still write operational files or apply managed policies. Use your own trusted installation in accordance with the [official usage conditions](https://code.claude.com/docs/en/legal-and-compliance). Do not turn the skill into a shared account or forwarding service.

**When does Crew contact a service?** Installation, offline checks, previews and local usage reports never call advisors. Your host app still processes the chat under its own policies. A balance check contacts the relevant providers.

**What do advisors receive?** After you approve a request, the selected advisors receive a task summary and essential context. This can include factual notes, writing instructions or acceptance criteria. Review the scope first. Remove names, contact details, private code, keys and confidential material. Automatic checks can miss sensitive data.

**What stays on this computer?** Project indexes, session switches, progress, usage, drafts and backups live in `~/.crew-quota/state`. Updates and uninstalls archive previous skill folders under `~/.crew-quota/archives`. These files have no extra app-level encryption. Other programs running under the same account may read them. Use separate OS accounts.

**Are preferences shared?** All three apps on this OS account read `~/.crew-quota/preferences.json`. Advisors receive only relevant instructions about their role, language and detail level. Preferences contain no credentials. They survive uninstall and can be reset in settings.

**How do I control costs?** Paid DeepSeek requests are off by default. Check the request count and your budget before approving. Crew adds no output length cap, so longer answers may cost more. Cancelling a request may still incur charges. If a connection drops or a receipt is missing, check the original task before trying again.

**What should I check before running code?** The scripts are unsigned. Verify the source and checksum and follow your device’s security policy. Advisor programs use temporary folders and restricted options. Local tests can still execute code, so review them first. Report security concerns privately to the maintainer. Keep logs, sensitive files and exploitable details out of public discussions.
