# 项目内记录与检查

entry.cjs --local 和主入口使用相同会话参数。每次只传一份 JSON。除 status、begin 和项目决定外，操作都要传本项目的 run。不要显示不相关项目和个人资料。
- status 可附 run。读取进度、旧任务状态、收到的回执及备份是否发生变化。使用 begin 时选择简短中性 label，勿复制问题。
- remember 只在用户明确要求后传 confirmed 为 true 和简短 note。forget 带 id 和 confirmed。默认不要记录敏感信息。
- 仅当用户确认停止本单，另开进程传 stopWaiting 和 confirmed。停止无法撤销已送达请求或已发生计费。若原进程已退出，经用户确认后 reconcile 加 confirmed，将缺少回执的项标为未知。禁止自动重发。
- 主持人要动文件时，先 backup 加 files 数组，仅限授权的普通项目相对路径，包含新增文件。若无法备份就停止操作。checkpoint 记录 progress、next 两段短摘要。未写文件时用 finish 加 progress。已备份的任务须执行 check 加 tests 参数，例如 [["node","--test","test/demo.test.cjs"]]。只调用已审查、范围内的可运行测试，不随意执行第三方代码。失败就定位修复后重跑原套测试，连续三次失败暂停汇报。需要多个检查点时请看 workflows.md。
- 完成或通过后可登记本地贡献，例如 {"action":"review","run":"本单编号","ratings":[{"id":"agy","adopted":true,"keyFix":false}]}。只给有成功回执的顾问评价。keyFix 仅指实质纠错。这里的 review 是本机评价，和按量 --review 不同。
- 用户要恢复时用 restore 预览。逐项核对文件和可能丢失的更改，确认后提交原 preview 字符串，同时将 apply 和 confirmed 设为 true。存在冲突就停。经批准放弃未结束任务才可 close 并带 confirmed，不能伪造完成状态。所有授权均来自用户当前指示。
