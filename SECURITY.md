# Plugin-crew-quota · 隐私与安全 / Privacy and security

[中文](#中文) · [English](#english) · [首页 / Home](README.md) · [安装 / Setup](guide.md)

## 中文

**什么时候会联网？** 安装、自检、预览和查询本机用量都不会请求顾问。你正在使用的主应用仍按自身规则处理对话。主动查账户余额会联系相应平台。

**顾问会收到什么？** 你授权派工后，所选顾问会收到任务摘要和必要背景。按需还会附上事实要点、写稿要求或验收条件。发送前先核对范围，删去姓名、联系方式、私有源码、密钥和未公开材料。自动检查可能漏掉敏感信息。

**电脑里会留下什么？** 本人账号下的 `~/.crew-quota/state` 保存项目索引、协作开关、进度、用量和必要的工作稿与备份。升级和卸载时，原技能目录归档在 `~/.crew-quota/archives`。这些文件没有额外的应用层加密，同一系统账号下的程序可能读取。请分开使用系统账号。

**个人设置会发出去吗？** 选项单独存放在 `~/.crew-quota/preferences.json`，三个应用共用。选择的顾问只收到与任务有关的角色、语言和详略要求。设置不存密钥。卸载保留偏好，可在设置里重置。

**如何控制费用？** DeepSeek 按量派工默认关闭。启用前请核对请求次数和预算。工具不另设输出长度上限，长回复可能增加费用。中途取消也可能产生费用。遇到断线或回执不全，先查看原任务，避免重复提交。

**如何安全使用？** 脚本未签名。请核实来源和校验值，遵守系统安全策略。顾问程序使用临时工作目录和受限选项，但本地测试仍能执行代码。先审查测试，再授权运行。发现安全问题时请私下联系维护者，避免公开日志、敏感文件或可被滥用的细节。

## English

**When does Crew contact a service?** Installation, offline checks, previews and local usage reports never call advisors. Your host app still processes the chat under its own policies. A balance check contacts the relevant providers.

**What do advisors receive?** After you approve a request, the selected advisors receive a task summary and essential context. This can include factual notes, writing instructions or acceptance criteria. Review the scope first. Remove names, contact details, private code, keys and confidential material. Automatic checks can miss sensitive data.

**What stays on this computer?** Project indexes, session switches, progress, usage, drafts and backups live in `~/.crew-quota/state`. Updates and uninstalls archive previous skill folders under `~/.crew-quota/archives`. These files have no extra app-level encryption. Other programs running under the same account may read them. Use separate OS accounts.

**Are preferences shared?** All three apps on this OS account read `~/.crew-quota/preferences.json`. Advisors receive only relevant instructions about their role, language and detail level. Preferences contain no credentials. They survive uninstall and can be reset in settings.

**How do I control costs?** Paid DeepSeek requests are off by default. Check the request count and your budget before approving. Crew adds no output length cap, so longer answers may cost more. Cancelling a request may still incur charges. If a connection drops or a receipt is missing, check the original task before trying again.

**What should I check before running code?** The scripts are unsigned. Verify the source and checksum and follow your device’s security policy. Advisor programs use temporary folders and restricted options. Local tests can still execute code, so review them first. Report security concerns privately to the maintainer. Keep logs, sensitive files and exploitable details out of public discussions.
