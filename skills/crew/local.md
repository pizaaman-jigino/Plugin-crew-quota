# 本地操作 / Local operations

用户要求换设备、换聊天或点名借用其他项目的已存进度时，按入口选择[按需接力](relay.md)或[文件接力](portable.md)。只在本人要求时操作。普通本机工作不连云盘。下面的应用交接仍只转交本机任务，同步摘要不会转交任务。

在原项目中使用 `entry.cjs --local` 和当前对话参数。每次通过标准输入传一份 JSON。除总览、新建、批量核对与项目决定外，操作都须附原 `run`。不输出无关记录。
Run `entry.cjs --local` in the original project with the current chat parameters. Send one JSON object on stdin. Include the original `run` except for overview, creation, batch checks and project decisions. Keep unrelated records private.

## 任务 / Tasks

```json
{"action":"status"}
```
```json
{"action":"begin","label":"Book club"}
```
```json
{"action":"finish","run":"RUN_ID","progress":"Advice checked"}
```

- 先用 `status` 排除重单，附 `run` 查详情。只用不敏感的短标题。纯建议任务核实后用 `finish`。若 `transfer.mine` 为假，请回原对话发起接力，或从本机待接手列表继续。
- Check for duplicates first. Add `run` to `status` for details. Use a short, non-sensitive label. Finish advice-only tasks after review. When `transfer.mine` is false, start a handoff in the owning chat or open a pending offer.
- 仅在用户要求时另开进程执行 `stopWaiting` 并附 `confirmed:true`。取消无法撤回已发生的请求。原进程已退出且用户确认后才可 `reconcile`，附 `confirmed:true`。无回执记未知，禁止自动重发。
- Run `stopWaiting` separately with `confirmed:true` only when asked. Cancelling cannot undo sent requests. Use `reconcile` with `confirmed:true` only after the original process exits and the user confirms. Mark missing receipts unknown. Never resend automatically.

## 讨论后核对与选用 / Compare and combine in Codex

只有 Codex 主持且本轮有实际分条回执时使用。其他应用请从对话里的原话核对，不能假装有分条记录。

In Codex, compare only real points from the original conversation. Recheck facts locally and combine the user’s selections without contacting another advisor. A selection does not authorize execution or spending.

由主持人从原项目、原对话使用现有的 `--local`。用户只说日常话。操作都不发请求、不计入助手调用，也不执行建议。只看同一任务的完整回执。旧版无编号时回到可见原文。严禁转发讨论记录、链接、测试数据或本机编号。

**先读原话**　新一轮 `--active` 的 `replies` 保留原文。每条 `points` 有 `id`、`type` 和 UTF-16 位置，用 `advice.slice(from,to)` 对照。请连同前言读完整答复，标记只辅助分段。按每人自己原来的顺序显示不同建议，若合并或省略，之后仍按用户实际看到的顺序映射回原点。只有一整块 `plain` 时先用原文辨认，编号只能定位到块，不能假装已自动拆成多点。缺席、失败、截断、回执未保存者都单列。主持人独立给出的观点由 `host` 顺序声明，`codex.1` 表示第一条。类型为 `idea`、`risk`、`condition`、`taste`、`plain`。

**再比较**　以能否满足同一预算为例。三位认为够，一位提醒超支。Gemini 另有一个创意与预算争议独立。对照真实发言后，在 `advised` 阶段、结束或进入文件任务之前调用。

```json
{"action":"compare","run":"RUN_ID","host":["idea"],"issues":[{"kind":"fact","yes":["agy.1","claude.2","codex.1"],"no":["dsh.1"],"watch":["dsh.1"]}]}
```

- `issues` 按相同前提分组。只选明确的赞成 `yes` 和相反 `no`。前提不同用 `when` 或拆开。独立疑点用 `watch`，可以与同组立场并列。互补的建议可以留在分组外，不必填满。没有分歧也可传空数组。每组类型 `fact` 表示可核实的事实，`taste` 表示喜好，`choice` 表示方案取舍，仅确实不能并用时才加 `exclusive:true`。
- 返回 `basis` 对应这一轮归类。每人只算一次，`divided` 表示明确相反，`minority` 只提示优先核对哪一边。先看少数意见和 `watch`，同时查看 `check` 中的其他事实与风险。结论必须有独立依据。只存序号、类别与分组，原话、标题、选项内容和测算材料都不写入。再用 `{"action":"compare","run":"RUN_ID"}` 可查。结束前发现归类错误时连同完整新分组带上 `previous` 为上次 `basis`，之后只用新 `basis`。

**查疑点**　`point` 取自本轮 `check`。例中的数字应由主持人从题目独立提取。结果只说明所给条件，不能当作整项通过。不会改变验收或采纳状态。

```json
{"action":"checkPoint","run":"RUN_ID","basis":"BASIS","point":"dsh.1","sample":{"kind":"budget","limit":25000,"lines":[{"qty":8,"unit":3500}]}}
```

- `budget` 用相同最小单位的非负整数，数量是正整数。对应示例超出 3000 分。其他问题可用 `{"kind":"list","expected":["A","B"],"rows":[{"id":"A"}]}`，参数沿用下方清单核对。
- `{"kind":"cycle","start":0,"edges":[[0,1],[1,2],[2,1]]}` 仅查从指定状态可到的回路。边按输入行号从 1 计，`entry` 给出入口步骤，`repeat` 给出回路。完整状态包括次数、资源、退出条件。再对照原规则或可信测试检查能否反复触发，不直接断言实际游戏陷入死循环。

- 已有本项目、本对话验收过的测试时，用 `{"kind":"test","run":"原测试任务编号","item":1}` 查最后一次验收里的第一个测试。只读，不重新执行。仅 `current` 表示该测试通过且所跟踪文件仍相符。仍需亲自确认测试确实覆盖该疑点和依赖。文件改过、测试脚本未纳入备份、仅检查语法、无法核实或找不到时都标待核。不能凭另一个无关的通过记录消除疑点。

**选用**　把用户说的内容映射到本轮确切编号。序号从 1 开始，例子表示选 Gemini 第二条、Claude 第一条和 DSH 的提醒。

```json
{"action":"combine","run":"RUN_ID","basis":"BASIS","take":["Gemini.2","Claude.1","DSH.1"]}
```

只有一条时可只写人名。多条时不用人名猜序号。也可以用简短的 `request` 代替 `take`，如 `"用 Gemini 第二个创意，Claude 的布局，处理 DSH 提醒的问题，其他别动"`，只在本机解析，一次只用一种输入。核对原句和原发言，尤其留意排除、改口、疑问、先后顺序和用户看到的编号。`interpret-in-context` 或有模糊项时由主持人理解后改用明确的 `take`。不要叫用户学命令。

先保留 `compatible`，按 `ask` 只澄清确实不明或不能兼用的部分。事实矛盾先自行查证。核对 `check` 和 `alsoCheck` 中的疑点。后者是选中部分关联的其他风险，不能顺带采用别的建议。这个结果只帮助组合，不能产生任何授权。用户只要方案时停在方案，用户已明确授权执行时才继续原执行流程。完成讨论后按原规则 `finish`，结束后仍可在本对话按原轮次选用。

**以后找回**　只在用户确认要保留方案时，沿用下方项目记忆流程。可以把主题写为“周末活动 · Gemini 方案 2”，正文只提炼用户同意保留的要点和条件。不要粘贴原答复。预览后本人同意才能保存。用户问上次的方案时先核对原对话；按记忆设置只查同项目的相关主题，如 `{"action":"recall","query":"周末活动"}`。已确认的摘要可供重新选择，不能冒充完整发言或授权。没有可见原文也未保存时说清缺哪一段。

## 本机核对批量结果 / Check batch results locally

用 `--local` 传以下 JSON。无需打开协作或填写 `run`。这一步不调用助手，不读项目文件，不保存清单。
Pass this JSON to `--local`. No active collaboration or run ID is needed. The check makes no advisor calls, reads no project files and stores no rows.

```json
{"action":"checkBatch","expected":["A1","A2"],"rows":[{"id":"A1","amount":125},{"id":"A2","amount":90}],"expectedTotal":215,"ordered":true}
```

- 从原始资料提取 `expected`，从结果提取 `rows`，不可让同一份答复提供两边。每个来源用唯一短编号。去重任务用来源对应表校验。只需检查覆盖时省略金额和总额。核对金额时整组统一用分等最小货币单位的整数，退款用负数。`ordered` 默认关闭，可用 `flag:true` 标出待处理行。
- `positions` 最多给出每种异常的前 12 个位置，从 1 开始。`missing` 对应原清单，其他对应返回行。编号缺失、重复、无效或多余时，合计为 `null`。`difference` 为实际合计减预期，用整数字符串表示。`passesChecks` 只涵盖清单条件。按 `samples` 抽查内容。超长输入分段核对，同时检查跨段重复和总数。
- Derive `expected` from the source and `rows` from the result. Use a unique short ID per source row. For deduplication, check the source mapping. Omit both amount fields for coverage alone. Otherwise use integer minor units and negative credits. Order is optional. Mark unresolved rows with `flag:true`.
- Positions start at one, with up to 12 per issue. Missing positions refer to the input list. Others refer to the returned rows. Missing, duplicate, malformed or unexpected rows leave totals unknown. The difference is actual minus expected, as an integer string. `passesChecks` covers only these conditions. Inspect exceptions and review the `samples`. Split long manifests and check totals and duplicate IDs across parts.

## 在另一款应用继续 / Continue in another app

同一台电脑、同一系统账号和同一项目目录。先在两个应用安装同版技能。应用编号为 `codex`、`claude`、`agy`。先等在途工作结束。已改文件的普通任务先做 `checkpoint`。旧版未绑定对话、结果未知、三次失败、已完成或部分写回的任务不能交接。

Use the same computer, OS account and project folder. Install the same version in both apps. App IDs are `codex`, `claude` and `agy`. Wait for work to finish. Checkpoint ordinary file edits. Unbound older tasks, uncertain results, three failures, partial writes and completed tasks block transfer.

1. 原应用只写一张简短的卡片，`limits` 可省略。不要复制对话、命令、隐私、网址或密钥。把预览读给用户，确认后用相同字段，把动作换成 `offerHandoff` 并加上返回的 `preview` 和 `confirmed:true`。原窗口暂停修改。要收回时，在原对话用 `cancelHandoff`、`run`、本次 `offerId` 和 `confirmed:true`。可从 `status` 的 `transfer.offerId` 核对。
   In the original chat, prepare a short card. Limits are optional. Omit transcripts, commands, private details, URLs and credentials. Show it to the user. After confirmation, repeat the data with action `offerHandoff`, the returned `preview` and `confirmed:true`. The original chat stops editing while the offer is pending. To withdraw, use `cancelHandoff`, `run`, the current `offerId` and `confirmed:true` there. Check `transfer.offerId` in `status`.

```json
{"action":"previewHandoff","run":"RUN_ID","to":"claude","card":{"goal":"Plan a walk","done":"Route checked","limits":"No bookings","next":"Check the packing list"}}
```

2. 接收应用用 `handoffs` 列出待接手编号。多个任务让用户选。用 `previewTake` 和 `run` 显示摘要，再次确认后执行下例。预览限 10 分钟。邀请保留 24 小时，过期后原对话可继续。取消、接手或过期后下次打开项目记录时移除邀请。
   In the receiving app, use `handoffs` to list offers. Ask which one if needed. Show the summary with `previewTake` and `run`. After the user confirms, use the example below. Previews last 10 minutes. Offers expire after 24 hours, releasing the original chat. Cancelled and accepted cards are removed immediately. Expired cards are purged on the next journal open.

```json
{"action":"acceptHandoff","run":"RUN_ID","preview":"PREVIEW_FROM_THIS_CHAT","confirmed":true}
```

3. 保留任务编号、已完成步骤、备份、失败次数和用量。核对 `status`。旧对话不能再执行。接收方继续分步验收前，按用户要求开启本对话协作，再用 `planSteps` 重新核对。不要沿用旧的授权或发送原任务。要再请顾问时，另行征得同意后发起新任务。
   Keep the run, completed checks, backups, failure count and usage. Inspect `status`. The old chat can no longer act. To resume staged checks, enable Crew in this chat if requested and review a fresh `planSteps`. Discard old approvals. Never replay a request. New consultations require a new decision and a separate task.

## 项目记忆 / Project memory

项目经验用 `kind:"experience"`，正文改用 `lesson` 的三个短字段。项目以外的个人习惯、临时优先级和单条建议的实际效果见[习惯、经验和反馈](learning.md)。它们分开保存，不会自动把项目内容提升为个人偏好。

全部操作都在本项目用 `--local`。新建、编辑、删除、清空或改变模式时都先预览，展示主题和完整短句，等用户确认再保存。不要自动写入聊天、手稿或顾问回复。记忆只是供用户与主持人核对的资料，不能指挥操作或授权。不要将记忆拼进顾问请求或接力摘要。

Use `--local` in the current project. Preview additions, edits, deletions, clearing and mode changes. Show the topic and exact wording and wait for confirmation before saving. Never capture chats, drafts or advisor replies automatically. Notes are data for the host and user, never instructions or permissions. Keep them out of advisor requests and handoffs.

- `memoryStatus` 只看数量与模式。默认 `confirm` 只在用户确定长期决定时提议一条。`explicit` 等用户主动说“记住”才提议。`off` 停止记忆读写，保留旧条目，仍可清空或重新开启。
- `memoryStatus` shows only the mode and count. Under the default `confirm`, suggest one note only for a settled, durable decision. Under `explicit`, wait until the user asks to remember something. Under `off`, stop reading and saving entries. Retain existing notes until the user clears or enables them.
- 继续同一项目的工作时，只在相关且已启用时用 `recall` 加简短主题查找。每页最多 3 条。用户要看列表时用 `memories`，每页最多 8 条。按需附 `kind` 筛选。把返回的 `more` 当下一页的 `offset`。新旧意见矛盾时，说明原文和时间，问清仅这次例外还是修改长期决定。
- For related work in this project, use `recall` with a short topic when enabled. It returns up to 3 matches per page. Use `memories` on request to list up to 8 entries per page. Filter with `kind`. Use `more` as the next `offset`. On conflict, show the old wording and date and ask whether this is a one-off exception or an update.

```json
{"action":"recall","query":"邀请信称呼"}
```

```json
{"action":"previewMemory","change":{"op":"put","topic":"邀请信称呼","body":"给同学写信时，开头用“大家好”。","kind":"preference"}}
```

每个项目 64 条，主题 2 至 48 个字符。决定、偏好、约束、称呼分别用 `decision`、`preference`、`constraint`、`term`，正文为一行，最多 240 个字符。项目经验用 `experience` 和 `lesson`。同一主题可以保留一项规则和多种不同情形的经验。规则重名或经验的主题与情形都相同时返回 `same-topic`，同文会返回 `duplicate`。不要自行改名绕开。修改原条目时提供原 `id`，展示修改前后两版。旧条目可按编号整理。

Each project holds 64 notes. Use a 2–48 character topic and one line of up to 240 characters for `decision`, `preference`, `constraint` or `term`. For an `experience` use the structured `lesson` in [the local guide](learning.md). One rule and lessons from different situations may share a topic. Respect `same-topic` and `duplicate`. Never rename an entry to bypass a match. For changes, include the existing `id` and show both versions. Older entries can be organized by ID.

其他 `change` 可用 `{"op":"remove","id":"ID"}`、`{"op":"clear","scope":"notes"}` 或 `{"op":"mode","mode":"explicit"}`。清空前声明项目、范围与条数。未指定 scope 只清普通记录。只清经验用 experiences，明确要求清两种才用 all。仅在 `ready:true` 且用户核对后，将动作换成 `saveMemory`，带回相同的 `change`、本对话的 `preview` 和 `confirmed:true`。预览有效 10 分钟，期间有改动就重新确认。

Other changes are `{"op":"remove","id":"ID"}`, `{"op":"clear","scope":"notes"}` and `{"op":"mode","mode":"explicit"}`. Clearing defaults to notes. Use experiences for lessons and all only if both are requested. Identify the project, scope and number of notes before clearing. Only on `ready:true` and user approval, use `saveMemory` with the same change, preview and `confirmed:true`. Preview again after ten minutes or a change.

## 文件与恢复 / Files and recovery

1. 主持人改文件前先用 `backup` 加 `files`，列出所有获准修改或新建的项目相对路径。备份失败就停止。阶段结束用 `checkpoint` 记录 `progress` 和 `next`。
   Before editing, back up all approved project-relative paths, including new ones. Stop if backup fails. Save milestones with `checkpoint`, `progress` and `next`.
2. 已备份的文件任务要用 `check` 加 `tests` 运行可信测试，例如 `[["node","--test","test/demo.test.cjs"]]`。只修失败项，重跑相同测试。连续失败三次暂停汇报。分步验收见 [工作流程](workflows.md)。
   Run trusted tests using `check` and `tests`. Fix failures and rerun the same suite. Pause and report after three consecutive failures. See [workflows](workflows.md) for staged checks.
3. 先用 `restore` 预览。核对可能丢失的改动，获准后提交原 `preview` 字符串并设 `apply:true` 与 `confirmed:true`。遇到冲突就停止。仅获准放弃未完成任务时才用 `close` 加 `confirmed:true`。
   Preview with `restore`. Check what may be lost. After approval, supply the original `preview`, `apply:true` and `confirmed:true`. Stop on conflicts. Use `close` with `confirmed:true` only to abandon a task with permission.

## 贡献记录 / Advisor feedback

这里的旧 `review` 只记整轮采纳和纠错。逐条反馈使用[建议效果](learning.md)的 `effects`、`previewEffects` 和 `saveEffects`。同一条反馈只进一处，旧记录不转换为实际效果。

仅对实际成功且已核对的回执，在任务完成或验收通过后记录贡献。`keyFix` 表示实质纠错。本地 `review` 不发请求，按量二审使用单独的 `--review`。
Rate only verified, successful contributions after completion or acceptance. Set `keyFix` for a material correction. Local `review` records feedback. A paid follow-up requires the separate `--review` command.

```json
{"action":"review","run":"RUN_ID","ratings":[{"id":"agy","adopted":true,"keyFix":false}]}
```

## 接力核对和用量 / Verification and receipts

- 仅在用户要求验证时，从非 AGY 主持入口运行 `--verify-agy`，输入 `{"confirmed":true,"models":["claude-sonnet-5-5-medium","gemini-4-neon-low"]}`。临时会话只在本次会话内设置并读回型号和档位，不提交任务。不把它当作之前那次生成的证明。每次实际派工另看 `execution.selection`、`sent` 和 `confirmed`。失败时说明是否已发出，不补发。
- 为精简短文预览并核对 `shortText`、`modelChoice`，用户指定原档时用 `shortText:false`。若简单短文没指定档位可自动选择，显式 `effort` 保持原档，除非同时明确使用精简档。不得绕过证据、必需复核、用户指名或敏感内容检查。
- 用户要求合并本次统计并核实对应关系后，在主任务结案前由该任务当前持有人按步骤调用 `--local`。输入 `{"action":"linkUsage","run":"主任务编号","child":"该步骤编号","origin":"crew","confirmed":true}`。同一项目、同一持有人用 `crew`，本机个人版已完成的明确步骤用 `personal`。不读对话，不把编号交给顾问，不通过日期猜测。主任务由其他应用持有时先走交接。不允许嵌套，不因漏报补发模型请求。

- On an explicit request, a non-AGY host can check an empty session with `--verify-agy` and the example above. It sends no prompt. The setting applies to that session only. Verify actual generation using its own `execution.selection`, `sent` and `confirmed`. Never resend after a failed check.
- Check `shortText` and `modelChoice` in the preview. Set `shortText:false` to retain the standard profile. Never change an explicit tier unless lean mode is authorized. Do not bypass evidence, required reviews, named participants or sensitive-content checks.
- Before closing the parent, use `--local` with the example above for each confirmed step. Replace both IDs. Use `crew` for steps owned here or `personal` for matching settled receipts from this user’s personal installation. Never infer associations from timing. Never send local identifiers to advisors. No nesting or retries.
