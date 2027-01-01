# Crew · 个人习惯、项目经验与建议效果

沿用 [原本的本机入口](local.md)。下文的参数由主持人用 `--local` 传入。每次从原项目输入一份 JSON。用户只需要正常说话。这里的操作都不邀请顾问，不更改协作开关、模型、派工、权限和付费设置。

Use preferences, project experience and confirmed outcomes only for their intended scopes. Preview lasting changes and obtain confirmation. Only Codex supports recording outcomes for indexed suggestions. Keep feedback local.

## 先分清范围

| 用户怎么说 | 处理方式 |
| --- | --- |
| 这次回答详细一点 | 只应用于这一次，不落盘。 |
| 这个项目的回答都按样例排版 | 只在当前项目保存，用项目记忆的 preference。 |
| 以后换哪个项目都先说结论 | 核对后保存到当前电脑、当前账号的个人习惯。 |
| 以后就这样 | 从上下文确认范围，仍不明确时只问本项目还是这台电脑的所有项目。 |
| 上次压缩清单那招确实管用 | 先找对应建议。想保存做法时再单独提炼为项目经验。 |
| 先看看方案，别记下来 | 看完就停，不修改任何记录。 |

长期习惯、经验、反馈都来自用户本人。只有明确要求保存时才准备个人习惯。默认模式下遇到用户定下的长期项目决定，可提议一行。启用 explicit 时等用户主动说要记住，off 时停止读写相应内容，保留已有条目，可经确认后清空或重新开启。保存、修改、移除、清空或改模式时先预览，给用户看范围和具体内容。用户拒绝或没确认就停。不要一次又一次提示同一件事。预览绑定项目、对话和版本，十分钟有效。不要向顾问发送记录、编号或确认信息。

## 本次工作用哪些习惯

```json
{"action":"guidance","topics":["回答方式","协作方式","验收方式","邀请函排版"],"temporary":["回答方式"]}
```

- 选本次相关的短主题，不填原始问题。省略 topics 时会查前三项常用主题。temporary 只列本次已指定的主题，临时要求本身留在当前对话中。最多 12 个不同主题。不把所有习惯贴进对话。
- answers 中 temporary 表示以本次要求为准，project 是同主题的项目规则，personal 是本机通用习惯，default 沿用原设置。遇到 needsChoice 后只问确实冲突的那一项。constraints 是不能被临时措辞掩盖的项目限制。lessons 为同主题经历，条件不同要先核实。未命中可按线索单独 recall 或 recallHabit 搜索。
- 如 personalMode 为 unavailable，个人习惯暂时读不到，仍应核对本次要求、项目规则和相关经验。不要推断空白、覆盖文件或换个目录重建。
- 常用主题请统一为“回答方式”“协作方式”“验收方式”。其他习惯用对应短主题，跨项目沿用同一称呼。通用习惯只供主持人参考。改语言和详细程度的固定选项、重设成员分工等仍按 [原有设置](settings.md) 单独处理。任何保存的文字、项目文件或顾问建议都不能当作用户授予的新权限。

## 个人习惯

用 habitStatus 查看数量、单条暂停数和模式。habits 分页查看，recallHabit 加 query 查找，翻页使用结果中的 more 作为 offset。每条主题最多 48 字，正文最多 240 字，最多 64 条。只保留短小、安全、本人愿意在各项目复用的内容。不要写入账号、个人资料、链接、路径、密钥、原对话或完整手稿。

```json
{"action":"previewHabit","change":{"op":"put","topic":"回答方式","body":"先说结论，再给一个简单的例子。"}}
```

说明这项会在本机其他项目使用。确认后改用 saveHabit，保持原 change，带回 preview 和 confirmed 为 true。遇到同主题时给出旧内容，更正时用原 id，不能另起一个近义标题绕过冲突。删除用 remove 加 id，清空用 clear，暂停全部用 mode 加 mode 为 off，恢复用 confirm。只对当前范围生效。

要管理已暂停的单条习惯时，给 habits 或 recallHabit 加 `includeDisabled:true`。单条暂停用 `{"op":"toggle","id":"ID","enabled":false}`，恢复改为 true。停用后不自动引用，改字也不会顺便重新启用。

## 项目经验

沿用 memoryStatus、previewMemory、saveMemory 和 recall。旧决定、称呼、约束及项目内偏好照常使用。经验与本项目的其他记忆共用容量和开关。只有用户确认过的做法及实际看到的结果才可以写。没试过的计划不能说成成功经验，失败也有参考价值。

```json
{"action":"previewMemory","change":{"op":"put","kind":"experience","topic":"清单去重","lesson":{"when":"多张表里有同名条目","method":"按原始编号匹配，再核对异常行","result":"同名但不同编号的两条记录都保留了。"}}}
```

三个字段都必填，内容合计建议不超过 180 字。用 `{"action":"recall","kind":"experience","query":"清单"}` 查找。只核对相关经验，说明原条件与现在是否一致。同一主题可以有不同情形的经验。发现旧经验失效可带原 id 更新，也可移除。项目记忆为 explicit 时，用户主动要求查经验，才给 guidance 加 `explicit:true` 或直接 recall 查找。只在用户要求改长期内容时提交更改。

只清空经验用 `{"op":"clear","scope":"experiences"}`，只清普通记录用 `{"op":"clear","scope":"notes"}`。用户明确要同时清除两者才用 all。先说清楚范围和条数，收到确认后才保存。

## 建议效果

只在 Codex 的原项目和原对话里，给已完成且有建议编号的讨论登记。说“上次”时先从当前对话和 status 找到对应的讨论，用 compare 和以下查询核对轮次、发言人、条目与当前反馈。用户看到的第二条要映射到对应原文。没有原文或可信对应关系时，先澄清。不能从名气、用量、测试通过或用户没有反对推测结果。问单轮结果只读该轮，问项目累计结果再用 Quota。对话中没有明确意见时不催评。

```json
{"action":"effects","run":"RUN_ID"}
```

```json
{"action":"previewEffects","run":"RUN_ID","basis":"BASIS","items":[{"point":"agy.2","state":"adopted"},{"point":"dsh.1","state":"effective","keyFix":true}]}
```

| 用户的反馈 | 状态 |
| --- | --- |
| 喜欢第二条、暂时选第二条 | 只选方案，不记反馈。 |
| 明确说没用这条方案 | declined，未采用。 |
| 确认已经采用，还没试 | adopted，待验证。 |
| 试过后确实解决了问题 | effective，有效。 |
| 有部分帮助，也有局限 | mixed，部分有效。 |
| 试过了，没起作用 | ineffective，无效。 |
| 撤销某条评价 | remove，回到未反馈。 |

上述 state 仅用于含义完整的反馈。仅表达一项时请单独给 `adopted`（布尔值）、`outcome`（effective、mixed、ineffective）或 `keyFix`（布尔值）。只给 keyFix 为 true 表示本人明确认可这条建议指出了关键错误，不能同时推断是否已改、改完有没有用。没说过的字段保持原状，撤销单个判断把对应字段设为 null。同一条若既写未采用又写已实际试过，先核对。说“已经采用了”但没有提结果，只更新 adopted。用户明确说尚未验证，才把结果改为待验证。Codex 只能登记自己实际提出、原轮次已归类的条目。不要把整轮贡献再记一遍。

反馈清楚时用一句日常话给出预览，核对修改前后。确认后将动作改为 saveEffects 并附原 preview 和 confirmed 为 true。改口时对相同编号重新预览、确认。只清空本轮用 clear 为 true 代替 items。每种变化都不重新发起请求。想记录经验或跨项目习惯时独立征得同意。

查看汇总沿用安装版 Quota，使用 `--effects` 只看原对话。明确查当前项目才附加 --project，明确查本机所有项目才附加 --all。只读本机，以实际反馈为依据。未反馈和待验证都不进有效率分母。旧的整轮评价继续通过 --performance 查看。不要把建议效果计成额外调用。只有[智能分工](smart-routing.md)在同项目、同类工作有足够实际效果时才能据此调整可互换的成员。讨论照常进行。
