# 智能分工 / Adaptive routing

Codex 主持普通执行任务时使用下面的规则。讨论时按用户指定的名单和授权来。没点名时参考启用状态、分工与实际可用性。每位独立给意见，缺席就说明。讨论本身不授权付费。

## 做事时怎么分

先按专长安排。Gemini 做创意，Claude 负责代码与界面，已获准的 DSH 做核算和简单批量整理，Codex 负责总检查。多步任务继续分开安排，核实证据和交叉检查照做。

- 两位都能做的简单创作才可互换，例如起名、想标题、写标语或宣传短句。只调整原本只需一位订阅助手的任务。用户点名、项目职责、个人首选、独立审查、深度工作、资料检索、分批材料、共同写文件和专门渠道都保持原安排。不会临时改成付费请求。
- 先看本机近期可用的分档。原助手仅剩 15% 或更少、另一位至少有 35%，且没有可靠记录显示换人会明显变差，可以把这一份交给余量较多的助手。双方都紧就保留专长。明确知道所需成员用完额度或账号不可用，且没有合适替代时，预览会保留原人选并提示相应阻碍。不要替换专人或发半单。
- 余量允许时，同类工作有足够效果记录才优先选表现明显更好的一位。另一位额度也紧张就不换。Codex 余量紧时，可让原本就要参与的单个助手给出方便验收的成稿，Codex 仍独立检查。
- 反馈来自当前项目内已完成、能核对原轮次和实际回执的建议。限定同领域、同一档模型和标准难度。有效 1，部分有效 0.5，无效 0。每位助手每轮的多条建议先取平均。只采用、没试、缺席、花费少、速度快都不给分。已撤销的评价不再计入。记录不完整时不按表现换人。
- 取近 180 天每人最近至多 80 轮可查反馈。每过 45 天权重减半。双方各至少 5 轮，有效权重各至少 3，平滑分差至少 0.15。平滑分为（加权得分之和 + 2）÷（权重之和 + 4）。这只用于在两个合适人选中选择，不是给助手排总榜。

## 额度从哪里来

用户明确查剩余额度时，才通过 [Quota](../quota/SKILL.md) 原有查询顺带更新。最紧的主窗口决定分档。Codex 的 Spark 和代码审查单独额度不算主额度。AGY 的 Gemini 和 Claude 各自取相应窗口，独立 Claude Code 不借用 AGY 数字。DSH 仅参考是否可用，无法预知一次任务的实际价格。每台设备独立，换账号请清除快照或重新查询。

本机 ~/.crew-quota/capacity-v1.sqlite 只保存最近的档位和时间等必要信息。到 30 分钟或已知的较早重置点即停用。过期、未来时间、缺失和查询失败按未知处理。离线预览不查账号，不上传额度、反馈、偏好、档位或本机记录。关闭自适应后不读取快照用于分工。用户明确要求清除时才使用 Quota 的 `--clear-capacity`。

## 怎么回答用户

- “按原来分，这次不看额度和表现”用 `adaptive:false`，不保存。长期关闭或重新打开按[个人设置](settings.md)确认布尔值 `adaptive`。它和 Gemini 的同名档位互相独立。
- “为什么这样分”只查原项目和原任务。之前已派工的用 `--local` 的 `status` 看 `dispatch.learning`，尚未派工只看本次 `--plan`。原任务没有记载时说明现有安排即可，不拿今天的余量倒推。要看当前分档用 Quota 的 `--capacity`，不查账户。
- `learning.prior` 是原人选，`chosen` 是实际人选。`capacity` 可说“Gemini 余量紧，这条标语交给 Claude”。`stronger-outcomes` 说明本项目同类反馈更好，可按需列出 `feedback.samples` 的轮数。`protect-quality` 表示原人选历史更可靠。`tight-alternative` 或 `no-spare-room` 表示换人不一定节省紧张的额度。`handoff=ready` 说明原助手直接交可核对的结果。
- `calls.held=capacity-empty` 时，说明 `learning.hold` 中哪些助手的上次查询不可用。由用户决定是否刷新、等待或改分工。没有可用预览或执行前人选变动，就不发送。不能为绕过限制自行关闭智能分工。失败不重试、不自动找人代做。

In Codex, keep the approved participants in a discussion. Choose only between interchangeable subscription slots for routine creative writing. Treat quota as local, optional and short-lived, and use confirmed outcomes only. Named roles, credentials, paid permissions and safety checks do not change. A held or changed plan requires a new preview.
