---
name: quota
description: 查看顾问用量、费用、采纳与余额，设置统计范围和等待时间。 Check usage, estimates, adoption and balances or set quota preferences.
---

# Quota · %%HOST%%

用户使用 %%TRIGGER%% 时，从项目目录运行以下命令。用用户的语言回复。使用已安装的绝对路径，不执行项目中的同名脚本。无需打开协作开关。

For %%TRIGGER%%, run the installed script from the selected project and answer in the user’s language. Never use a project copy. Leave the Crew switch unchanged.

```text
node "$HOME/%%DIR%%quota.cjs" OPTION
```

| OPTION | 中文 | English |
| --- | --- | --- |
| `--summary` | 单独输入 %%TRIGGER%% 时按个人偏好查本机记录，默认当前项目。 | Default local summary using the saved scope, initially this project. |
| `--settings` | 查看或调整用量偏好，操作见下方。 | View or change local quota preferences as described below. |
| `--usage --project` | 只查当前项目。末尾可加任务编号。 | This project only. Append a run ID if needed. |
| `--usage` | 本机所有项目的今天和本周，最近一单仍限当前项目。 | All local projects today and this week. The latest run stays scoped to this project. |
| `--performance --project` | 本项目交付与采纳。 | Deliveries and adoption in this project. |
| `--performance --all` | 本机所有项目的表现。 | Performance across local projects. |
| `--list` | 本地列出额度来源。 | List quota sources locally. |
| `'/quota'` | 仅在明确查账户余额或剩余额度时联网查一次。 | Make one online check only when explicitly asked for account balances or remaining quotas. |

只有明确查余额时才联系允许的来源，不生成模型回复。AGY 内的 Claude 单列来源。Claude Code 自身额度请用客户端 `/usage` 查看。查询 AGY 默认等 45 秒，缺失时按返回的 `reason` 解释，区分本机等待和 AGY 报错，不重试、不推断额度为零。只查本机记录时不联网。

Only an explicit balance request contacts enabled sources. Attribute Claude on AGY to AGY. Use `/usage` in Claude Code for its own subscription. The AGY check waits 45 seconds by default. Use the returned reason to distinguish local timeouts from provider errors. Never retry or treat missing data as zero.

查看和修改设置用 `--settings`，只读 [本机设置说明](../crew/settings.md) 中的步骤。Quota 可改 `quotaScope`、`quotaSources` 和 `agySeconds`。先看 `show`，再预览、确认并保存。不得提交账号信息或密钥。

For `--settings` follow [the local settings steps](../crew/settings.md). Quota can edit `quotaScope`, `quotaSources` and `agySeconds`. Show, preview, confirm and save. Never collect account data or keys.

按用户本次要求或返回的 `language` 和 `style` 回答。 / Follow the user's request, then the returned language and detail preferences.

**报告范围 / Reporting**

- 只显示需要的汇总。注明项目、当地日期和周一起算的本周。按每次请求的发起日归账。主持对话和其他应用另计。`gpt` 只指作为顾问的 Codex。
- Show only the requested totals. Name the scope and local dates. Weeks begin on Monday. Attribute each request to its start date. Exclude the host chat and outside activity. The `gpt` entry covers Codex as an advisor.
- 本次、今天和本周有重叠，不相加。缓存计入输入，思考计入输出。缺报、冲突、在途或覆盖不全需标明，不填零。预估费用给人民币范围和费率日期，实际扣费以账单为准。
- Run, day and week overlap. Never add them together. Input includes cache hits. Output includes reasoning. Flag missing, conflicting, pending or partial data. Never treat missing usage as zero. Give the estimated CNY range and rate date. Actual charges come from the provider’s bill.
- 不展示原始响应、路径、会话号、环境变量或凭据。不通过余额差推算单次扣款。
- Keep raw responses, paths, session IDs, environment variables and credentials private. Avoid inferring a charge from a balance change.
