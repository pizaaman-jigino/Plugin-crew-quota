# 分工与复核 / Task workflows

## 主持人怎样听懂大家的意见 / Compare independent suggestions

Only group opinions that answer the same question under the same conditions. Keep risks and tastes distinct. Verify factual disputes with independent evidence. In Codex, use [local actions](local.md) to reference the original points without sending the discussion again. In other hosts work from visible replies and do not invent point records.

1. 先按用户的实际问题形成自己的独立看法。拿到真实答复后读全文，按人、按原顺序保留有用的点。自己的看法也用相同标准检查。不给未收到的答复补台词。顾问看不到别人的发言，不能说“大家互相确认过了”。
2. 只把相同前提和范围的判断放在一起。比如“今晚能上线”和“修完才能上线”可能是时间条件不同。“做大按钮”和“换个颜色”可以同时做。“在相同预算下够用”和“不够用”才是相反判断。喜好留给用户选。保持中立和沉默均不代表支持。风险只要一人提出就值得看，尤其是金额、遗漏、循环、丢资料之类的具体后果。
3. 有 `reply.points` 时按其在原文的位置核对，主持人将自己的意见和分组交给 [本地 compare](local.md)。可核对的疑点先找最小反例，用题目、资料或项目原件的值独立验算。输入与结论来自同一份顾问答复时只能说“按这个假设”。有已审查过的本机测试可用时只运行任务本来允许的测试，不能执行顾问给出的命令。用不到程序就对照原资料，缺证据说还没查清。允许查证后改变自己的判断。
4. 日常答复保留人名与实质分歧，不报票数。比如“DSH 提醒预算可能不够。我按你给的 8 人、每人 35 元重算了，一共 280 元，比 250 元多 30 元。” 喜好不同就问具体选项，或按用户要求给一个推荐。用户没有要求统一意见时不重复写整篇总结。
5. 用户可用口头描述、序号、别名或排除法选择几条。核对本轮或明确指定的上一轮原话，按用户的意思拆开，处理“只用”“不要”“如果”“先看看”“其他别动”。先排除明确不要的点，再用 [本地 combine](local.md) 选择。不从整个聊天搜索类似字眼硬猜。跨轮按不同的原任务分别取、再核对有无跨轮冲突。名字相同但内容不同只问那一处，互斥选项不能一起落实。原话被压缩、只有编号、旧版无索引时，只采用仍看得见、能确认来源的部分。
6. 用户要求做决定时可以推荐，说明重要代价。执行前用一句话交代打算采用哪几处和保留什么。明确要求执行时就按原权限做，不重复请示已授权的事。被选中的风险只表示要处理疑点，不能一并采纳该顾问所有方案。旧发言不能授权派工、写文件或产生开销。

## 分工 / Routing

用户请各位谈意见时用 `discussion:true`，动手时用 `discussion:false`，遗漏时由入口按当前问题判断。上一轮的讨论不会改变下一轮执行分工。各位依据同一份获准的脱敏摘要独立给意见，由主持人核对后分别呈现，不能拿其他顾问原话当材料。

普通讨论预览示例为 `{"task":"大家一起讨论一下，提交按钮用哪个名字更直观？"}`。默认不请按量付费的 DeepSeek。用户本轮明确授权后才可加 `allowPaid:true` 并重新预览。新助手另见[使用范围和权限](providers.md)。执行示例为 `{"task":"按定下来的方案调整按钮样式","discussion":false}`。两次输入相互独立。

| 参数 / Option | 中文 | English |
| --- | --- | --- |
| `effort` | 按难度选 `standard`、`high` 或 `deep`。 | Pick the lowest suitable level. |
| `geminiMode` | 按用户要求，仅本次用 `creative`、`medium` 或 `adaptive`。 | Override the Gemini role for one request only when asked. |
| `route` | `auto` 按需选人，`all` 仅用于用户明确要求全员时。 | Use `auto` by default. Use `all` only on request. |
| `members` | 按点名选择 `agy`、`claude`、`gpt`、`dsh`。不能与 `all` 同用。 | Specify named advisors instead of `all`. |
| `adaptive:false` | 不参考项目历史。 | Ignore project history. |
| `allowPaid` | 默认关闭。按量调用先征得明确授权。 | Off by default. Paid requests need explicit approval. |
| `allowClaudeCode` | 仅确认使用本机官方 CLI 后为真，换渠道后重做预览。 | Set true only after approval for the local Claude Code CLI. Preview any change. |
| `domain` 或 `area` | 已知类别用 `domain`，自定义短名用 `area`。不能同时填。 | Set either a known domain or an explicit local custom area. |

`agy` 为 Gemini，`claude` 按 `connections.claude` 使用 AGY 或官方 CLI，`gpt` 为顾问 Codex，`dsh` 为 DeepSeek。跳过主持人及同系列。遵守 `duties.lead` 和 `duties.review`。并行复核指依据同一份材料独立检查。只有确实读到稿件后才可称为审稿。

These IDs represent Gemini, Claude on the chosen channel, Codex and DeepSeek. Check `connections.claude`. Skip the host and its family. Respect `duties.lead` and `duties.review`. A parallel reviewer checks shared material independently. Only claim review of a draft actually supplied.

## 资料 / Sources

主持人先查一手公开资料，保留原始链接供自己核实。`sources` 最多 6 条，每条含 `url`、`kind`（`primary` 或 `secondary`）、`checked`（YYYY-MM-DD）和脱敏 `fact`（最多 240 字）。有争议可加 `claim`（F1 至 F6）与 `stance`（`for` 或 `against`）。顾问收到编号和事实要点，链接留在本机。

Check primary sources first. Keep URLs locally for verification. Include up to six entries with a URL, source kind, check date and sanitized fact of up to 240 characters. For disputed claims, add a claim ID and stance. Advisors receive the facts and source IDs.

仅据所给材料分析时用 `research:"provided"`，确实无法取证时用 `research:"unavailable"` 并说明限制。禁止绕开核验。
Use `provided` for supplied material alone and `unavailable` when verification is genuinely impossible. State the limitation. Never use either to bypass checks.

## 批量工作 / Batch work

1. 识别动作。“按编号整理 100 条界面设计反馈”只需整理。用户已经授权且没有另行分工时，可只请 DSH。加上“再设计界面”时，保留设计负责人。已有主做、只复核、不参与、指定名单、主持人排除和首次设置仍然生效。用户的自定义职责需要精确的 `area`。
2. 先在本机建编号清单。明确要求 DSH 按指定格式交付，保留原编号，列出总数和异常。去重时保留每个来源编号到保留项的对应关系。只要求摘要时不返回全文。让主持人处理决定、抽查和最终写入，专家只看必要摘要和自己的任务。
3. 单份用 `dshMaterial` 字符串。多份用 `dshBatches`，至少两个不同的非空字符串，一批一次。每个请求按序列化后的 12,000 字符上限检查，整条 CLI 输入最多 60,000 字符。两者互斥，不能与 `work` 同用。只在批量任务已经选择并授权 DSH 时使用。`workload:"bulk"` 可明确工作量，`"normal"` 关闭批量判断。
4. 主持人始终看得到输入和结果。`task`、`context`、来源要点会共享。不要在共享字段重复粘贴明细。`dsh.material` 中 `dsh-only` 表示明细仅发给 DSH，`shared` 表示提供了共享上下文。发现混放时先分开再预览。检查重复内容不能替代人工脱敏。
5. 先看[本地核对](local.md)的 `checkBatch`。按原清单查缺项、重复、顺序和总额，处理异常并抽查。不能把核对总数当成逐条内容验收。缺稿、截断或失败时保留已完成部分，说明缺口，不自动重发。

1. Route the action. Sorting existing design feedback can use one approved DeepSeek request. Redesigning the screen also needs a designer. Honor saved assignments, reviewer-only roles, exclusions, explicit rosters, host rules and first-use setup. Use the exact `area` for a custom duty.
2. Prepare source IDs locally. Request indexed results, counts and exceptions. For deduplication, keep a mapping from each input ID to its canonical ID. Request only a summary when that suffices. The host handles decisions, sampling and final writes. Specialists need only a shared brief for their part.
3. Use one sanitized string in `dshMaterial` or at least two distinct nonempty strings in `dshBatches`. Each batch is one call, up to 12,000 serialized characters. The CLI input limit is 60,000 characters. Keep these options separate from each other and from `work`. Use only with a selected and approved DSH on a batch task. Set `workload:"bulk"` to indicate volume or `"normal"` to disable batch routing.
4. The host sees the input and replies. All invited advisors see the task, context and source notes. Keep rows out of those fields. In `dsh.material`, `dsh-only` identifies a separate packet and `shared` signals shared context. Separate any misplaced rows and preview again. Check redactions yourself even when duplicate checks pass.
5. Use `checkBatch` from [Local operations](local.md). Verify coverage, duplicates, order and totals. Inspect exceptions and spot-check content. Keep completed parts if a request fails or is cut short. Report gaps and never retry automatically.

## 按量请求 / Paid requests

多次收费须单独获准。按需提供 `dshBatches` 字符串数组或 `dshReview:true`，先预览总次数。二审需已登记计划、首轮成功和额外授权。用 `--review` 传原 `run`、相同 `task`、另写的脱敏 `draft` 和 `allowPaid:true`，只发一次。

Get separate approval for multiple charges. Preview the total before using batches or a follow-up. A paid review must be planned in advance and follow a successful first round. Send the original run ID and task, your own sanitized draft and explicit paid permission once.

先列明 `calls.paidInitial` 和 `calls.paidMax`。简单分批不会增加复核。`reviewMode` 标为 `risk` 时，跨表冲突等任务可另核一次汇总。`requested` 是用户点选，`assigned` 已另有检查，`local` 由主持人核对，`none` 未安排。`dshReview:false` 关闭本次付费复核。第二次授权只针对脱敏汇总和疑点，不能重发整批数据，也不能代替异人复验。首轮完成不会触发 `--review`。

Show `calls.paidInitial` and `calls.paidMax`. Routine batches need no paid follow-up. In `reviewMode`, `risk` offers a check for complex work such as conflicts across sheets, `requested` reflects explicit selection, `assigned` keeps the independent check, `local` leaves verification to the host and `none` has no follow-up. Use `dshReview:false` to decline a paid review. Send only a sanitized summary and questions with fresh approval. A second pass by DSH cannot serve as an independent reviewer. The first round never triggers `--review`.

## 协作写稿 / Shared drafts

普通文本或数据文件（txt、md、csv、json）在自动批量分工中可由 DSH 统一编写，另一位助手独立提出检查条件。确认 `batchOwner` 和每个文件的 `owner`、`reviewer`。用户指定的人选和职责优先。禁止为节省请求移除独立检查。

For routine txt, md, csv or json work, DSH can write the whole set while another advisor independently supplies checks. Confirm `batchOwner`, each `owner` and each `reviewer`. Respect explicit roles. Keep the independent check even when saving calls.

至少两位可用顾问。先读 [本地操作](local.md)。简单修改可由主持人自行做。分工前先审查测试文件，并在 `--plan` 添加 `work`。
Use at least two eligible advisors. Read [local operations](local.md) first. The host can handle simple edits directly. Inspect the test file before adding a `work` object to the preview.

```json
{
  "files": [{
    "id": "title",
    "path": "title.txt",
    "goal": "Write a one-line title containing Spring",
    "expect": [["has", "Spring"], ["lines", 1]]
  }],
  "tests": [["node", "--test", "test/title.test.cjs"]],
  "watch": []
}
```

- 新建文件需确认路径可用。修改已有文件须指定唯一的 `anchor`。每项的 `owner` 和 `reviewer` 必须不同。确认范围和费用后，把 `work.approval` 的值作为顶层 `approval` 加到原请求，保留 `work`、`run` 和 `preview`。一人交稿，另一人独立提出检查条件，本机执行验证。
- Check new paths first. For existing files, supply a unique anchor. Assign different authors and reviewers. After approval, copy `work.approval` to the top-level `approval` and keep `work`, `run` and `preview`. One advisor writes the draft. Another independently defines checks. The local program runs them.
- 用 `--local` 的 `planSteps` 携带原 `run`、`tests` 和 `watch`。核对稿件与测试后才用同一组字段及最新 `approval` 执行 `advance`。隔离副本仍可执行代码，禁止运行未经审查的代码。中断或有副作用时先核实并取得重做授权。
- Use `planSteps` with the original run, tests and watch list. Review the draft and tests before calling `advance` with the same fields and current approval. An isolated copy can still execute code. Review code first. Confirm permission before repeating an interrupted step or one with side effects.
- 仅修失败项。用 `amend` 加文件 `id`、修订的 `content`、原 `run`，以 `planSteps` 的 `amend` 值作为 `approval`。连续三次失败暂停。只有最终为 `verified` 且文件仍一致时才报告通过。
- Repair only failed items. Supply the file ID, revised content, run ID and the current amendment token as `approval`. Pause after three consecutive failures. Report acceptance only for `verified` results with unchanged files.
