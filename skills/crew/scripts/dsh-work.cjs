'use strict';

// Only the host's sanitized task and explicit routing fields can change paid work.
// Never count lines in excerpts, source material, previous replies or local files.
const volume=/批量|成批|这(?:一)?[批堆]|那(?:一)?[批堆]|一大?[批堆]|大批|大量|量大|很多|好多|海量|成百上千|逐(?:条|项|行|个|份|笔|页|段|句|一)|工作量大|(?:[数几上]?[百千万]|[几数二三四五六七八九两][十百千万][一二三四五六七八九]?|[2-9]\d|\d{3,12}|\d{1,12}(?:万|千|百))\s*(?:多|余|来)?(?:条|项|行|个|份|笔|页|段|句|张|组|篇|家|条目|款|本|封|名|种|人|场)|\b(?:in bulk|batch|bulk|each row|hundreds of|thousands of|(?:[2-9]\d|\d{3,})\s+(?:rows?|entries|items?|records?|lines?|files?))\b/i;
const routine=/总结|摘要|概括|提炼|清点|分好类|归好类|按.{0,10}(?:模板|模版).{0,5}填|列成表|做成表|标出重复项|整理|提取|抽取|摘录|归(?:类|档|纳)|分(?:类|组|拣)|对(?:齐|照|比|账)|校(?:验|对)|纠错|核(?:验|对|算)|验算|清洗|去重|查重|找重复|筛选|统计|计数|合计|汇总|汇编|标注|翻译|排(?:序|重)|转(?:换|成|为)|格式(?:化|统一)|统一.{0,8}(?:单位|格式|命名)|匹配|制表|列表|填表|补齐|拆分|编[号目]|打标签|检查|查漏|梳理|比对|归并|列出|查错|识别|校正|合并|\b(?:summari[sz]e|sort|classify|organize|label|extract|reformat|categorize|normalize|dedup(?:licate)?|check|count|reconcile|translate)\b/i;
const judgment=/制定|(?:出|给|拟).{0,6}方案|创意|原创|创作|构思|起名|取名|脑暴|润色|拟定|挑选|取舍|决策|推荐|设计|架构|编程|写.{0,5}(?:程序|算法|脚本|代码)|重构|调试|排查|实现|修复|开发.{0,6}(?:程序|功能|脚本)|根因|优化.{0,6}(?:代码|算法|体验)|权衡|策略|提出.{0,6}方案|给.{0,6}建议|平衡性|数值平衡|\b(?:design|creative|invent|debug|implement|refactor|strategy|recommend|decide)\b/i;
const precision=/(?:人物|角色).{0,8}设定|核对|校验|验算|对账|冲突|风险|数值|用例|概率|预算|审查|逻辑|证据|查错|统计|比较|竞品|一致性|关联|异常|\b(?:verify|budget|risk|audit|conflict|compare|test cases?)\b/i;
const hard=/多(?:重|方|阶段)约束|跨(?:表|版本|来源).{0,10}(?:冲突|核对|审计)|复杂.{0,8}(?:推演|约束|计算)|连锁反应|多因素推演|交叉验算|\b(?:interdependent|multi-constraint|cross-check calculations)\b/i;

function workload(input,evidence) {
  const task=input.task.normalize('NFKC');
  const explicit=input.workload==='bulk'||Array.isArray(input.dshBatches);
  const bulk=explicit||input.workload!=='normal'&&volume.test(task)&&routine.test(task);
  if(!bulk)return {kind:'normal'};
  const needsEvidence=evidence.required&&evidence.state!=='provided';
  // Designing a tool that processes records is distinct from processing the
  // records. Keep topic nouns (e.g. existing characters) separate from intent.
  const request=task.replace(/(?:不需要|不必|不用|无需|不要|别)(?:任何|额外|再)?(?:创意|设计|创作|润色|编程|改写|给建议)/g,'');
  const build=/(?:给我|做|写|生成|提供|开发|实现|需要|修复|设计).{0,18}(?:程序|函数|脚本|算法|代码|工具|软件|插件)|(?:脚本|程序|工具|代码).{0,10}(?:修复|排查|报错|调试|重构)|\b(?:write|build|develop|debug|implement)\b.{0,32}\b(?:script|code|program|tool)\b/i;
  const brainstorm=/创意|创作|构思|起名|取名|脑暴|(?:设计|想|出).{0,8}(?:玩法|剧情|故事|点子|创意)|\bbrainstorm\b/i;
  const focus=build.test(request)?'code':brainstorm.test(request)?'ideas':undefined;
  const mixed=!!focus||judgment.test(request)||needsEvidence;
  return {kind:mixed?'mixed':'bulk',focus};
}

function analyze(input,plan){
  const task=input.task.normalize('NFKC');
  const batches=input.dshBatches?.length??1;
  const deep=plan.effort==='deep'||hard.test(task);
  const needsCare=precision.test(task)||plan.domain==='review'||plan.domain==='numbers'||
    plan.evidence.required&&plan.evidence.state!=='provided';
  const effort=deep?'deep':plan.effort==='high'||needsCare||batches>1?'high':'standard';
  // A review is permission for one distinct pass on the host's draft, not
  // permission to resend the original job or to generate a draft in a loop.
  const once=/(?:只|仅)(?:用|发|问|做|调|调用|跑|请求|检查|处理)?(?:一|1)次|(?:one (?:call|request) only|only once)\b/i.test(task);
  const skip=once||/(?:不必|无需|不要|不用|别|禁止|跳过)(?:再|额外|二次|最后)?复核|\bno (?:second )?review\b/i.test(task);
  if(once&&batches>1||skip&&input.dshReview)
    throw Object.assign(Error(),{publicMessage:'分批或复核安排与本次限制冲突，未发送。'});
  const review=!skip&&input.dshReview===true;
  return {effort,reasoning:require('./dsh.cjs').reasoningFor(effort),batches,review,
    reviewEffort:review?(deep?'deep':'high'):null,requests:batches+Number(review)};
}

function jobText(plan,part,review,id){
  const shared=plan.metered&&plan.selected.length>1&&plan.workload==='mixed';
  if(id!=='dsh'){
    if(!shared)return '';
    const focus=id==='agy'?'只解决创意、解释或资料判断部分':'只解决工程实现、设计或表达上的关键取舍';
    return '批量整理另有安排。'+focus+'，不要逐条重复处理。看不到的批次内容不得自行补造。';
  }
  if(review)return '这是汇总后的最后一次复核。只检查所给草案与任务是否一致，核实数字、缺项、重复和关键例外。给出具体修正，未提供的证据不得假定已核实。无需重写整篇。';
  const scope=plan.dsh.batches>1?'只处理本批材料（第 '+part+' 批，共 '+plan.dsh.batches+' 批）。不推断其他批次，保留条目标识，单独列出无法确定的条目。':'';
  if(shared)return '专注完成批量整理、核算、例外分析，或为批处理工具设计测试用例和预期结果。交付可直接采用的完整结果。只标明需决策之处，不重复做创意和工程方案。'+scope;
  if(plan.workload==='bulk'||plan.workload==='mixed'||scope)
    return '你负责实际完成基础分析和批量处理，按要求给出可直接采用的完整结果。避免只讲方法或只列样例。核对数量、顺序、漏项和重复项。'+scope;
  return '承担可以独立完成的分析、计算和核对。按题目需要给可直接采用的结果、测试用例或方案初稿。';
}

// Distinguish attempts in the existing (run,agent) index. Fold them into
// DSH only after receipt deduplication, never before.
function memberFor(slot){
  if(slot==='dsh.review')return 'dsh';
  return typeof slot==='string'&&/^dsh\.[1-9]\d*$/.test(slot)&&
    Number.isSafeInteger(Number(slot.slice(4)))&&Number(slot.slice(4))>=2?'dsh':slot;
}
module.exports={workload,analyze,jobText,memberFor};
