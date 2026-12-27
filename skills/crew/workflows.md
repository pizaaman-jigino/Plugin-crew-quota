# 分工与复核

## 咨询
--plan 可以带 effort（standard、high、deep）、route（auto、all）或手动指定 members 数组。手动点名与 all 不能同时使用。成员代号是 agy（Gemini）、claude（由 AGY 提供）、gpt（Codex）、dsh（按量）。由运行时排除宿主和同系列模型。主持人自己执行任务，不能作为顾问。adaptive 设为 false 可关闭历史偏好。用户只指定一个人时不能代换。allowPaid 默认为 false。
需要核实来源时，主持人按权限查阅一手公开资料，保留链接供自己核对。sources 最多 6 条，每条含 url、kind（primary 或 secondary）、checked（YYYY-MM-DD）和 fact（最多 240 字的可共享事实）。有争议时可加 claim（F1 至 F6）和 stance（for 或 against）。顾问仅收到编号和事实摘要。需要证据但确实无法访问时，说明限制并标 research 为 unavailable，仅据用户提供材料时可用 provided。不可为绕过来源检查伪装成无资料。
仅在用户明确批准多次按量调用且确有必要时，才提供 dshBatches 字符串数组或 dshReview 为 true。预览核对总次数，默认不二审。二审须有已登记计划、初次结果及额外费用授权。使用 --review 传 run、相同的 task、另写的脱敏 draft 和 allowPaid 为 true，仅一次。未明确要求时交给主持人独立复核。

## 授权的文本分工
至少两位可用顾问。用户要修改工程时，先看 local.md。普通修改可以由主持人独立执行。对于明确委托分工的简单任务，--plan 额外传 work，示例要求事先存在由主持人审查过的验收文件。

~~~json
{"files":[{"id":"title","path":"title.txt","goal":"写一行含有春游的标题","expect":[["has","春游"],["lines",1]]}],"tests":[["node","--test","test/title.test.cjs"]],"watch":[]}
~~~

没有同名文件时创建，修改已有文件须指定唯一 anchor，不能授予隐蔽路径或启动配置。每个文件支持 owner 和不同的 reviewer，用户确认分工和费用后把 work.approval 值作为额外顶层 approval 传给 --active，保留原 work 和 preview。模型交付写稿与独立验收条件，主程序执行规则核验。不要宣称审者读过最终稿。
用 --local 的 planSteps 查看准备写入的内容、验收方案和阻塞原因，带 run、原 tests 及 watch。确认内容和测试可信后才用 advance 携带相同字段及本轮返回的 approval。每次继续前再次 planSteps。独立副本不是安全沙箱，禁止执行未审查的模型代码。步骤中断或涉及真实副作用时先报告，获得明确授权后才能重做。失败时只处理失败项，amend 使用 planSteps 的 amend 作为 approval，另传 run、id 及修订的 content。三退暂停。仅当最终 verified 且文件仍一致才报告验收通过。
