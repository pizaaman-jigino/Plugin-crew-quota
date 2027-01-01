'use strict';
// This rule can remove optional consultations, never add, switch or authorize one.
const {classify,requireValue}=require('./routing.cjs');
const modes=['balanced','economy','suggest'];
const external=/复核|互审|交叉|审[核查]|审阅|验证|核查|校验|测试|验收|独立|比较|评估|分析|多种|多版|多套|不同版本|多方案|多人|各位|大家|其他助手|一起|协作|共同|请教|讨论|咨询|每人|分别|分工|(?:\d+|[二两三四五六七八九十几])(?:个|种|项|份|版|篇|套|页|封)|代码|脚本|架构|项目|工程|隐私|合规|财务|支付|预算|安全|报价|合同|法律|医疗|诊断|处方|剂量|投资|税务|保险|转账|汇款|部署|上线|发布|调研|搜索|上网|联网|来源|最新|实时|事实|批量|全文|整篇|逐条|逐项|复杂|长文|(?:gpt|gemini|claude|codex|agy|dsh|deepseek|antigravity)|\b(?:verify|review|research|proofread|test|check|analy[sz]e|independent|compare|several|multiple|options|alternatives|versions|each|bulk|discuss|team|everyone|ask|consult|other|advisor|collaborate|deploy|publish|release|design|implement|code|project|medical|financial|tax|legal|contract|investment|safety|security|price|payment|dose|budget|privacy|live|current|latest|web|sources?)\b/i;
const small=/^(?:(?:请|帮我|麻烦|只需|只要|仅需|简单|再|就|把|给我)\s*){0,5}(?:(?:润色|翻译|改写|缩短|精简|简化|缩写|换个说法|改正错别字|改错别字|修改标点|统一标点|去掉空格|去掉多余空格|改成大写|改成小写|首字母大写|分行|排成列表)|(?:这|那|下面|以下).{0,16}(?:翻译成|译成|改成|写得|缩短|改写|润色|转为|变为))|^(?:please\s+|just\s+|can you\s+|could you\s+){0,3}(?:translate|rewrite|rephrase|shorten|polish|capitalize|lowercase|uppercase|fix (?:typos|punctuation)|remove (?:extra )?spaces)\b/i;
const routine=/^(?:(?:请|帮我|麻烦|简单|给我)\s*){0,3}(?:解释一下|列(?:出|个|一份)|总结|概括|写一(?:条|句)|写个|起个|取个|想一个|打个招呼)|^(?:please\s+|just\s+)?(?:explain|list|summari[sz]e|name|draft a short|write a short)\b/i;
function classifySavings(input,plan){
  if(input.members||input.route==='all'||input.work||input.dshReview||input.dshMaterial||input.dshBatches||input.allowClaudeCode||
    plan.duties||plan.preference||plan.workload||plan.evidence.required||plan.evidence.count||input.research||
    input.area||!['design','study','general','ideas'].includes(plan.domain)||plan.effort!=='standard')return 'protected';
  const text=input.task.normalize('NFKC').trim(),context=input.context||'';
  const flags=classify(text);
  if(text.length>180||context.length+text.length>420||external.test(text)||flags.verify||flags.needsSources||
    /并且|然后|同时|再帮我|再(?:把|写|做|查)|还要|顺便|以及|\b(?:and then|also|as well as|then)\b/i.test(text))return 'complex';
  if(small.test(text))return 'small-edit';
  if(routine.test(text))return 'routine';
  return 'ordinary';
}
function apply(input,plan,profile){
  const mode=Object.hasOwn(input,'efficiency')?input.efficiency:profile.assignment.efficiency;
  requireValue(modes.includes(mode),'请核对节流模式。 / Choose a valid efficiency mode.');
  const type=classifySavings(input,plan);
  const eligible=plan.selected.length>0&&(type==='small-edit'||mode==='economy'&&type==='routine');
  const reduced=eligible&&mode!=='suggest';
  const efficiency={mode,reason:type,source:Object.hasOwn(input,'efficiency')?'once':profile.assignment.efficiencySource,
    decision:reduced?'host-only':eligible?'offer-host':'keep',optional:eligible?[...plan.selected]:[]};
  if(!reduced)return {...plan,efficiency};
  const next={...plan,reason:'host-only',selected:[],skipped:[...plan.skipped,...plan.selected],metered:false,efficiency};
  delete next.setupPending;
  delete next.learning;
  return next;
}
function counts(plan,input){
  const first=Object.fromEntries(plan.selected.map(id=>[id,id==='dsh'?plan.dsh?.batches??1:1]));
  const initial=Object.values(first).reduce((n,x)=>n+x,0);
  const followUp=Number(!!plan.dsh?.review);
  const held=plan.duties?.needsChoice?'choose-roles':plan.setupPending?'setup':plan.evidence.state==='needed'?'sources':
    plan.claudeCode&&input.allowClaudeCode!==true?'confirm-claude-code':null;
  const paid=(plan.participants?.paid.length||0);
  return {initial,followUp,max:initial+followUp,paidInitial:(first.dsh??0)+paid,paidMax:(first.dsh??0)+paid+followUp,
    byAdvisor:first,held,optional:plan.efficiency?.optional.length??0};
}
module.exports={modes,apply,counts};
