'use strict';

// Only the host's sanitized task and explicit routing fields can change paid work.
// Never count lines in excerpts, source material, previous replies or local files.
const volume=/批量|成批|这(?:一)?[批堆]|那(?:一)?[批堆]|一大?[批堆]|大批|大量|量大|很多|好多|海量|成百上千|逐(?:条|项|行|个|份|笔|页|段|句|一)|工作量大|(?:[数几上]?[百千万]|[几数二三四五六七八九两][十百千万][一二三四五六七八九]?|[2-9]\d|\d{3,12}|\d{1,12}(?:万|千|百))\s*(?:多|余|来)?(?:条|项|行|个|份|笔|页|段|句|张|组|篇|家|条目|款|本|封|名|种|人|场)|\b(?:in bulk|batch|bulk|each row|hundreds of|thousands of|(?:[2-9]\d|\d{3,})\s+(?:rows?|entries|items?|records?|lines?|files?))\b/i;
const routine=/总结|摘要|概括|提炼|清点|分好类|归好类|按.{0,10}(?:模板|模版).{0,5}填|列成表|做成表|标出重复项|整理|提取|抽取|摘录|归(?:类|档|纳)|分(?:类|组|拣)|对(?:齐|照|比|账)|校(?:验|对)|纠错|核(?:验|对|算)|验算|清洗|去重|查重|找重复|筛选|统计|计数|合计|汇总|汇编|标注|翻译|排(?:序|重)|转(?:换|成|为)|格式(?:化|统一)|统一.{0,8}(?:单位|格式|命名)|匹配|制表|列表|填表|补齐|拆分|编[号目]|打标签|检查|查漏|梳理|比对|归并|列出|查错|识别|校正|合并|\b(?:summari[sz]e|sort|classify|organize|label|extract|reformat|categorize|normalize|dedup(?:licate)?|check|count|reconcile|translate)\b/i;
const judgment=/制定|(?:出|给|拟).{0,6}方案|创意|原创|创作|构思|起名|取名|脑暴|润色|拟定|挑选|取舍|决策|推荐|设计|架构|编程|写.{0,5}(?:程序|算法|脚本|代码)|重构|调试|排查|实现|修复|开发.{0,6}(?:程序|功能|脚本)|根因|优化.{0,6}(?:代码|算法|体验)|权衡|策略|提出.{0,6}方案|给.{0,6}建议|平衡性|数值平衡|\b(?:design|creative|invent|debug|implement|refactor|strategy|recommend|decide)\b/i;
const precision=/(?:人物|角色).{0,8}设定|核对|校验|验算|对账|冲突|风险|数值|用例|概率|预算|审查|逻辑|证据|查错|统计|比较|竞品|一致性|关联|异常|\b(?:verify|budget|risk|audit|conflict|compare|test cases?)\b/i;
const hard=/多(?:重|方|阶段)约束|跨(?:表|版本|来源).{0,10}(?:冲突|核对|审计)|复杂.{0,8}(?:推演|约束|计算)|连锁反应|多因素推演|交叉验算|\b(?:interdependent|multi-constraint|cross-check calculations)\b/i;

// Material names do not imply a commission to design, repair or invent.
// Keep a second clause asking for a decision, an implementation or new work.
const collection=/全(?:部|量|文|书|篇|套|表)|所有|整(?:本|份|张|套|批|篇|表)|整个(?:列表|表格|清单|文件夹|目录|文档|数据集)|(?:每|逐)一?(?:个|名|条|段|笔|章|篇|页|行|份|款|组|张|位|句|项|列|种)|一一|上百|成千|(?:十[一二三四五六七八九]?|[1-9]\d+)\s*(?:余|多)?(?:条|个|份|页|章|段|行|列|篇|款|张|笔|组)|\b(?:every|all|each)\s+(?:architecture |design |creative |bug fix |product |customer ){0,2}(?:records?|rows?|entries|files?|pages?|items?|fields?|lines?|messages?|documents?|feedback|logs?)\b/i;
const mechanical=/摘出|摘取|抄录|抄到|重命名|改名|加(?:上)?(?:前|后)缀|替换|查找相同|补全字段|填(?:进|入|充)|转写|转录|转为|导出|套(?:用)?模板|套用格式|做成索引|建索引|分栏|拼接|切分|标记|配对|统一(?:一下|成|为|到|至|改|用|替换|.{0,8}(?:大小写|符号|用语|空格|标点|格式|命名|单位|样式|称谓|术语))|规范化|去掉空格|找出缺失|查缺|按.{0,12}(?:汇编|制成|归入|放进|排列)|(?:按|依照|照).{0,12}(?:模板|规则|词表|格式|术语表).{0,8}(?:改写|处理|填|生成)|\b(?:rename|replace|export|parse|transcribe|format|tabulate|split|merge|index)\b/i;
const existingMaterial=/(?:架构|界面|交互|系统|视觉|美术|软件|产品|角色|游戏|关卡)?设计(?:文档|文案|素材|记录|反馈|图纸|图|表|稿件?|文件|目录|意见|清单|说明书?)|(?:漏洞|问题|故障|错误|代码|缺陷)?修复(?:记录|日志|清单|说明|报告|历史)|(?:架构|创意|优化|重构|决策|推荐|排查|调试|策略|编程|实现)(?:文档|素材|清单|文案|草稿|稿件?|记录|目录|列表|日志|反馈|报告|意见|笔记|标题|库)|\b(?:design (?:feedback|files?|notes?|reviews?|reports?|records?|documents?|docs?|briefs?|requests?|assets?)|architecture (?:design )?(?:documents?|docs?|reports?|notes?)|bug fix logs?|creative (?:assets?|briefs?|drafts?)|refactoring logs?)\b/gi;
const changeRequest=/(?:再|重新|同时|帮我|给我|并|需要|要求|请|另外|接着|负责|然后|给出|提出|制作|编写|生成|撰写|优化|新做|做一份|改进|修改|完善|补写|重写|创建|输出新)\s*(?:一(?:个|份|版|套))?(?:角色|界面|系统|架构|交互|视觉)?设计|改版|改进建议|(?:给出|提出|建议|分析).{0,5}(?:优化|改进|解决|整改)(?:方向|方法|思路|措施|计划)|^设计.{0,4}(?:表格?|页面|界面)[，,并]|(?:写|生成|创建|做|构建|编写).{0,8}(?:新功能|工作流|插件|脚本|算法)|提出.{0,6}(?:修改|建议|思路)|(?:开发|制作|创建|重做|重画|改造).{0,6}(?:界面|页面|系统|程序|工具)|(?:做|选|给出|安排|设计).{0,5}(?:方案|新玩法|新剧情|新角色|新技能)|(?:审核|审查|评估|判断).{0,12}(?:可行性|安全性|优劣|风险)|是否合理|给出取舍|判断.{0,8}(?:是否|优劣)|应该如何|重新创作|自主决定|推荐方案|开发.{0,9}功能|(?:程序|功能|界面).{0,6}(?:优化|改造)|(?:想|给出|提出|构思|帮我写|创造|起|再写|写些|给我|草拟|撰写|生成|原创|设计|做出).{0,8}(?:创意|新方案|新文案|新标题)|\b(?:redesign|rethink|evaluate|propose|create a new)\b/i;
// Capture common requests in conversational Chinese. Avoid treating a
// reference to text already written as an instruction to invent new text.
const clerical=/抄出|分门别类|排好(?:序)?|标(?:红|黄|出|亮).{0,8}(?:异常|错误|空白|重复|缺失)|(?:标点|符号|大小写|空格|括号|前缀|后缀|单位).{0,5}(?:改成|变成|改为|换成)|(?:找出|标出|筛出).{0,8}(?:异常|差异|不同|重复|空值|遗漏)|(?:异常|差异|重复项).{0,4}找出来/;
const compose=/(?:^|[，,。；;、\s]|帮我|给我|请|再|并|然后|需要|每(?:个|位|名|种|条)[^，,。]{1,5})(?:编写|新写|重写|拟写|撰写|创作|编|写|构思|生成)(?!好|完|过|的|入|成|进).{0,14}(?:台词|文案|情节|故事|剧情|诗歌|口号|标题|标语|文稿|文章|角色名)|\b(?:write|compose|invent|create)\b.{0,20}\b(?:dialogue|stories|characters|slogans?|lyrics|titles?)\b/i;
const decide=/(?:判断|决定|评估|挑出|选出|分析).{0,12}(?:最重要|最值得|最佳|优劣|优先|可行|风险|更好|影响|好坏)|(?:(?:^|帮我|再|并|请|重新)定|排(?!序)|分配|拟定|确定|制定).{0,4}优先级|(?:哪个|哪些|哪几个|哪几项).{0,6}(?:值得做|最重要|优先做)|\b(?:prioritize|rank by importance)\b/i;
function isCollection(input,task){
  if(input.workload==='normal')return false;
  if(input.workload==='bulk'||Array.isArray(input.dshBatches))return true;
  const direct=mechanical.test(task)||clerical.test(task);
  if(!direct&&!routine.test(task))return false;
  if(volume.test(task)||/\b(?:[1-9]\d+|all|each|every)\s+(?:(?:existing|current|UI|UX|design|architecture|creative|customer|support|product|bug|fix)\s+){0,4}(?:rows?|records?|documents?|docs?|items?|assets?|notes?|reviews?|titles?|tickets?|comments?|invoices?|entries|messages?|logs?|reports?|files?|surveys?|feedback)\b/i.test(task))return true;
  // A one-off judgement about a whole system is not a list-processing job.
  return collection.test(task)&&(direct||routine.test(task.replace(/检查|识别|梳理|总结|概括/g,''))||
    /(?:全文|全书|全篇|整本|整篇|每一?(?:条|行|段|页|篇|份))/.test(task));
}
// A negation can qualify a verb but never changes a permission or a saved
// exclusion. Keep checks, numbers and any later positive request in scope.
function requested(task){
  return task
    .replace(/(?:不需要|不必|不用|无需|不要|别|禁止|暂不|不做|不作)(?:任何|额外|再|另外|重新|做|进行){0,3}(?:修改代码|改代码|重构代码|编写代码|重写代码|重做界面|重新设计|设计(?:新)?界面|创意|设计|创作|润色|编程|改写|写代码|给建议)/g,' ')
    .replace(/\b(?:without|no|do not|don't)\s+(?:(?:any|additional|new|further)\s+)*(?:redesign(?:ing)?|design(?:ing)?|writing code|code changes|rewrit(?:e|ing)|refactor(?:ing)?)\b/gi,' ');
}
// A writing limit such as "合计不超过120个汉字" is neither an invoice
// nor a batch of 120 items. Only remove the length in the classifier's copy.
const lengthLimit=/(?:(?:合计|总计|总共|一共|共)\s*)?(?:(?:不超过|不多于|至多|最多|限于|限|约|少于|控制在|上限为?)\s*)?[0-9零一二三四五六七八九十百千万两]{1,12}\s*(?:个\s*)?(?:汉字|中文字|字符|字|单词|词)(?:以内|以下|左右|为限)?(?=$|[\s、。.,;:!?“”()])/gu;
function routingText(task){
  const text=task.normalize('NFKC');
  if (/\d\s*[×÷+*/%]\s*\d/u.test(text))return text;
  return text.replace(lengthLimit,' ');
}
function actions(input){
  const task=routingText(input.task);
  if(!isCollection(input,task))return task;
  return requested(task).replace(existingMaterial,'材料');
}
function workload(input,evidence) {
  const task=routingText(input.task);
  if(!isCollection(input,task))return {kind:'normal'};
  const needsEvidence=evidence.required&&evidence.state!=='provided';
  // Designing a tool that processes records is distinct from processing the
  // records. Keep topic nouns (e.g. existing characters) separate from intent.
  const positive=requested(task),request=actions(input);
  const build=/(?:给我|做|写|生成|提供|开发|实现|需要|修复|设计).{0,18}(?:程序|函数|脚本|算法|代码|工具|软件|插件|桌面应用|手机应用|网站|小程序|应用程序|App\b)|(?:脚本|程序|工具|代码).{0,10}(?:修复|排查|报错|调试|重构)|\b(?:write|build|develop|debug|implement)\b.{0,32}\b(?:script|code|program|tool|app|website)\b/i;
  const brainstorm=/创意|创作|构思|起名|取名|脑暴|(?:设计|想|出).{0,8}(?:玩法|剧情|故事|点子|创意)|\bbrainstorm\b/i;
  const followUp=/续写|补写.{0,8}(?:故事|台词|剧情|文案)|\b(?:continue|write|draft)\b.{0,18}\b(?:story|dialogue|copy|invitation|original text)\b/i;
  const designWork=/(?:再|请|另|^|并|新|重新)(?:做一(?:个|份|套))?(?:设计|重做).{0,15}(?:页面|界面|网页|反馈表|图标|配色|海报|版式|布局)|新(?:的)?设计方案|\b(?:design|redesign)\b.{0,24}\b(?:UI|layout|screen|logo|site|interface)\b/i;
  const implementation=/实施计划|技术路线|实现方案|\bimplementation (?:plan|strategy)\b/i;
  const focus=build.test(request)||implementation.test(request)?'code':
    brainstorm.test(request)||compose.test(request)||followUp.test(request)?'ideas':
    designWork.test(positive)?'design':undefined;
  const mixed=!!focus||judgment.test(request)||changeRequest.test(positive)||decide.test(request)||
    /\b(?:write|build|recommend|redesign|design|develop|implement|create|draft|plan|propose)\s+(?:a\s+|an\s+|the\s+|new\s+|our\s+)*(?:app\b|UI\b|website|feature|layout|architecture|strategy|logo|interface|workflow|new design|solution|script|tool|page)/i.test(request)||needsEvidence;
  return {kind:mixed?'mixed':'bulk',focus};
}

// A batch separates input, not authority. Only the host's original task and
// its typed fields may influence routing or the number of paid requests.
const moneyOrRisk=/跨(?:表|版本|来源)|多表|对账|审计|交叉验算|金额.{0,5}(?:合计|汇总|异常|差额)|(?:核对|核算|验算|计算|汇总|合计|检查|校验).{0,12}(?:金额|预算|账目|差额|总价|冲突|异常|一致性)|(?:账目|预算|金额).{0,6}(?:核算|核对|冲突|验算)|\b(?:cross[- ](?:sheet|table|source)|reconcile|audit|verify (?:the )?(?:amounts?|totals?)|budget check)\b/i;
function analyze(input,plan,settings={}){
  const task=input.task.normalize('NFKC'),batches=input.dshBatches?.length??1;
  const deep=plan.effort==='deep'||hard.test(task);
  const complex=hard.test(task)||/复杂.{0,8}(?:核算|计算|约束)|跨(?:表|版本|来源).{0,12}(?:冲突|核对|审计)|\b(?:multi[- ]constraint|complex calculations?|cross[- ](?:sheet|table|source) (?:conflicts?|checks?))\b/i.test(task);
  const risky=deep||complex||batches>1&&moneyOrRisk.test(task);
  const needsCare=risky||precision.test(task)||plan.domain==='review'||plan.domain==='numbers'||plan.evidence.required&&plan.evidence.state!=='provided';
  const effort=deep?'deep':plan.effort==='high'||needsCare?'high':'standard';
  const once=/(?:只|仅|最多)(?:允许|限|能|可|能再)?(?:用|发|问|做|调|调用|跑|请求|检查|处理)?(?:一|1)次|(?:one (?:call|request) only|only once|only (?:one|1) (?:call|request))\b/i.test(task);
  const skip=once||/(?:不需要|不必|无需|不要|不用|别|禁止|跳过)(?:再|额外|重复|二次|最后|付费){0,3}(?:复核|二审)|\bno (?:second |extra )?(?:review|pass)\b/i.test(task);
  if(once&&batches>1||skip&&input.dshReview)
    throw Object.assign(Error(),{publicMessage:'分批或复核安排与本次限制冲突，未发送。 / The requested batches or review conflict with the call limit.'});
  // A planned check reserves an optional slot. It cannot send anything until
  // --review receives fresh approval, an unchanged plan and a separate draft.
  const independent=!!input.work||!!plan.duties?.review?.length;
  const room=settings.maxPaidCalls==null||settings.maxPaidCalls>batches;
  const suggested=!!plan.workload&&risky&&!independent;
  const review=!skip&&(input.dshReview??(suggested&&room));
  const reviewMode=review?(input.dshReview?'requested':'risk'):independent?'assigned':suggested?'local':'none';
  return {effort,reasoning:require('./dsh.cjs').reasoningFor(effort),batches,review,
    ...(plan.workload?{reviewMode}:{}),reviewEffort:review?(deep?'deep':'high'):null,requests:batches+Number(review)};
}
function jobText(plan,part,review,id){
  if(review)return '复核主持人给出的汇总草稿。核算数字，指出缺项、重复、证据缺口及其修正。不要重写全文，不假定看过其他批次。';
  const batch=plan.dsh.batches>1?'只处理第 '+part+' 批，共 '+plan.dsh.batches+' 批。不要推断其他批次。':'';
  const restricted=plan.dsh.isolated?'未提供的批次材料仅供另一位助手处理，不得猜测其结果。':'';
  const format='按指定格式直接交付，保留原编号。未指定格式时，给简短结果表、处理总数和异常、遗漏、待决编号。去重时保留原编号与保留项的对应关系。若只要汇总或例外就仅交付相应部分。不要重复粘贴原材料或逐行解释。';
  if(plan.duties){
    if(!plan.workload)return '';
    if(id!=='dsh')return restricted+'按已指定的职责工作，不重复处理其他成员的批次。';
    if(plan.duties.review.includes(id))return batch+'仅按复核职责检查已提供的材料，列出异常编号与需要核对的依据，不代写整批。';
    return batch+format;
  }
  if(id!=='dsh'){
    if(!plan.workload)return '';
    if(plan.workload==='bulk')return restricted+'按用户指定的职责提供独立检查点和例外处理建议，不重写批量结果。';
    const focus=id==='agy'?'负责创意、解释或资料判断':id==='gpt'?'负责工程取舍、反例和验收要点':'负责实现方案、设计或表达取舍';
    return '批量整理另有安排。'+focus+'，不要逐条重复处理。'+restricted;
  }
  if(plan.workload==='mixed'&&plan.selected.length>1)
    return '完成基础整理、核算或为批处理工具列测试用例。标出需要决策的内容，不重复做创意和工程方案。'+batch+format;
  if(plan.workload||batch)return '完成批量处理，核对编号、顺序、漏项和重复项。'+batch+format;
  return '承担可以独立完成的分析、计算和核对。按题目需要给可直接采用的结果、测试用例或方案初稿。';
}

// Distinguish attempts in the existing (run,agent) index. Fold them into
// DSH only after receipt deduplication, never before.
function memberFor(slot){
  if(slot==='dsh.review')return 'dsh';
  return typeof slot==='string'&&/^dsh\.[1-9]\d*$/.test(slot)&&
    Number.isSafeInteger(Number(slot.slice(4)))&&Number(slot.slice(4))>=2?'dsh':slot;
}
module.exports={workload,analyze,jobText,memberFor,actions,routingText};
