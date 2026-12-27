# 分工与复核 / Task workflows

## 分工 / Routing

| 参数 / Option | 中文 | English |
| --- | --- | --- |
| `effort` | 按难度选 `standard`、`high` 或 `deep`。 | Pick the lowest suitable level. |
| `route` | `auto` 按需选人，`all` 仅用于用户明确要求全员时。 | Use `auto` by default. Use `all` only on request. |
| `members` | 按点名选择 `agy`、`claude`、`gpt`、`dsh`。不能与 `all` 同用。 | Specify named advisors instead of `all`. |
| `adaptive:false` | 不参考项目历史。 | Ignore project history. |
| `allowPaid` | 默认关闭。按量调用先征得明确授权。 | Off by default. Paid requests need explicit approval. |

`agy` 为 Gemini，`claude` 为 AGY 提供的 Claude，`gpt` 为顾问 Codex，`dsh` 为 DeepSeek。主持人和同系列模型排除。手动点名不可自动替换。

The four IDs represent Gemini, Claude via AGY, Codex as an advisor and DeepSeek respectively. Exclude the host and its model family. Never replace named advisors without permission.

## 资料 / Sources

主持人先查一手公开资料，保留原始链接供自己核实。`sources` 最多 6 条，每条含 `url`、`kind`（`primary` 或 `secondary`）、`checked`（YYYY-MM-DD）和脱敏 `fact`（最多 240 字）。有争议可加 `claim`（F1 至 F6）与 `stance`（`for` 或 `against`）。顾问收到编号和事实要点，链接留在本机。

Check primary sources first. Keep URLs locally for verification. Include up to six entries with a URL, source kind, check date and sanitized fact of up to 240 characters. For disputed claims, add a claim ID and stance. Advisors receive the facts and source IDs.

仅据所给材料分析时用 `research:"provided"`，确实无法取证时用 `research:"unavailable"` 并说明限制。禁止绕开核验。
Use `provided` for supplied material alone and `unavailable` when verification is genuinely impossible. State the limitation. Never use either to bypass checks.

## 按量请求 / Paid requests

多次收费须单独获准。按需提供 `dshBatches` 字符串数组或 `dshReview:true`，先预览总次数。二审需已登记计划、首轮成功和额外授权。用 `--review` 传原 `run`、相同 `task`、另写的脱敏 `draft` 和 `allowPaid:true`，只发一次。

Get separate approval for multiple charges. Preview the total before using batches or a follow-up. A paid review must be planned in advance and follow a successful first round. Send the original run ID and task, your own sanitized draft and explicit paid permission once.

## 协作写稿 / Shared drafts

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
