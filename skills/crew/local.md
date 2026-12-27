# 本地操作 / Local operations

在原项目中使用 `entry.cjs --local` 和当前对话参数。每次通过标准输入传一份 JSON。除总览、新建与项目决定外，操作都须附原 `run`。不输出无关记录。
Run `entry.cjs --local` in the original project with the current chat parameters. Send one JSON object on stdin. Include the original `run` except for overview, creation and project decisions. Keep unrelated records private.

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

- 先用 `status` 排除重单，附 `run` 查详情。只用不敏感的短标题。纯建议任务核实后用 `finish`。用户明确要求记录或移除项目决定时，才用 `remember` 加 `note` 或 `forget` 加 `id`，均需 `confirmed:true`。
- Check for duplicates first. Add `run` to `status` for details. Use a short, non-sensitive label. Finish advice-only tasks after review. Save or remove project decisions only on explicit request. Use `remember` with `note` or `forget` with `id` and require `confirmed:true` for either.
- 仅在用户要求时另开进程执行 `stopWaiting` 并附 `confirmed:true`。取消无法撤回已发生的请求。原进程已退出且用户确认后才可 `reconcile`，附 `confirmed:true`。无回执记未知，禁止自动重发。
- Run `stopWaiting` separately with `confirmed:true` only when asked. Cancelling cannot undo sent requests. Use `reconcile` with `confirmed:true` only after the original process exits and the user confirms. Mark missing receipts unknown. Never resend automatically.

## 文件与恢复 / Files and recovery

1. 主持人改文件前先用 `backup` 加 `files`，列出所有获准修改或新建的项目相对路径。备份失败就停止。阶段结束用 `checkpoint` 记录 `progress` 和 `next`。
   Before editing, back up all approved project-relative paths, including new ones. Stop if backup fails. Save milestones with `checkpoint`, `progress` and `next`.
2. 已备份的文件任务要用 `check` 加 `tests` 运行可信测试，例如 `[["node","--test","test/demo.test.cjs"]]`。只修失败项，重跑相同测试。连续失败三次暂停汇报。分步验收见 [工作流程](workflows.md)。
   Run trusted tests using `check` and `tests`. Fix failures and rerun the same suite. Pause and report after three consecutive failures. See [workflows](workflows.md) for staged checks.
3. 先用 `restore` 预览。核对可能丢失的改动，获准后提交原 `preview` 字符串并设 `apply:true` 与 `confirmed:true`。遇到冲突就停止。仅获准放弃未完成任务时才用 `close` 加 `confirmed:true`。
   Preview with `restore`. Check what may be lost. After approval, supply the original `preview`, `apply:true` and `confirmed:true`. Stop on conflicts. Use `close` with `confirmed:true` only to abandon a task with permission.

## 贡献记录 / Advisor feedback

仅对实际成功且已核对的回执，在任务完成或验收通过后记录贡献。`keyFix` 表示实质纠错。本地 `review` 不发请求，按量二审使用单独的 `--review`。
Rate only verified, successful contributions after completion or acceptance. Set `keyFix` for a material correction. Local `review` records feedback. A paid follow-up requires the separate `--review` command.

```json
{"action":"review","run":"RUN_ID","ratings":[{"id":"agy","adopted":true,"keyFix":false}]}
```
