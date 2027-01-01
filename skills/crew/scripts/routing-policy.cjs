'use strict';
// This is a refinement of an approved roster, never a source of authority.
// In particular it cannot enable a provider, add a call or alter paid scope.
const capacity=require('../../quota/scripts/capacity.cjs');
const outcomes=require('./outcome-history.cjs');
const {policy}=require('./adaptive.cjs');
const tight=level=>level==='empty'||level==='low';
function decide(prior,current,other,feedback){
  const alternate=prior==='agy'?'claude':'agy';
  const result=(reason,chosen=prior)=>({reason,prior,chosen});
  if(tight(other))return result('tight-alternative');
  if(tight(current)){
    if(feedback.better===prior)return result('protect-quality');
    return other==='ample'?result('capacity',alternate):result('no-spare-room');
  }
  return feedback.better===alternate?result('stronger-outcomes',alternate):result('specialty-retained');
}
const person=/(?:gemini|claude|codex|gpt|agy|dsh|deep[\s-]?seek|antigravity|opus|sonnet|谷歌|双子座|深度求索|(?:助手|顾问|成员).{0,6}(?:休息|别来|不用|不要)|\bds\b)/iu;
const unsafe=/代码|脚本|编程|程序|函数|调试|开发|软件|接口|重构|部署|发布|执行|运行|实现|排查|修复|数据库|命令|服务器|前端|后端|架构|算法|指令|提示词|版本|提交|布局|视觉|审美|封面|海报|设计图|色彩|配色|美化|插图|图标|排版|界面|表格|计算|核算|核实|验算|金额|采购|报价|财务|预算|账单|借贷|支付|投资|合同|隐私|安全|政策|税务|保险|法律|法规|法务|律师|药|医疗|医学|诊疗|诊断|处方|剂量|风险|金[融钱]|转账|合规|新闻|官方|事实|检索|检查|调研|搜索|查找|联网|来源|核对|查证|审[查核计]|复核|交叉|独立|论证|测试|推理|验证|验收|比较|评估|分析|评审|决策|提取|去重|整理|汇总|批量|逐项|逐条|排序|翻译|润色|改写|改错|缩短|精简|对比|严格|多步|先.{0,22}再|并且|然后|同时|以及|另外|顺便|文件|资料|文档|不要(?:任何)?(?:创意|发散|构思|点子)|\b(?:code|script|bug|fix|debug|deploy|release|app|server|file|command|execute|implementation|algorithm|database|html|css|api|design|ui|ux|layout|visual|logo|poster|style guide|translate|rewrite|review|evidence|verify|proof|research|latest|publish|legal|financial|medical|safety|security|risk|finance|tax|budget|pricing|price|investment|contract|privacy|payment|diagnosis|dosage|prescription|audit|compare|test|check|calculate|extract|bulk|sort|merge|analy[sz]e|debug|and then|also|without|no ideas?)\b/iu;
const creative=/(?:起名|取名|命名|名字|名称|标题|标语|口号|主题名|广告语|宣传语|宣传文案|创意文案|推广文案|广告文案|文案创意|活动文案|开场白|祝福语|邀请语|短文案|贺词|slogans?|taglines?|headlines?|\b(?:titles?|names?|captions?|ad copy|promotional copy)\b)/iu;
const create=/(?:想|起|取|拟|写|构思|脑暴|给|发散|命名|创作|列|来|提供|生成|推荐|提议|出|设计|brainstorm|suggest|ideate|write|come up|propose|draft|name |generate|create)/iu;
function equivalent(input,plan,providers,profile){
  if(!['ideas','specialist','subscription-only'].includes(plan.reason)||
     !['ideas','design','general'].includes(plan.domain)||plan.selected.length!==1||
     !['agy','claude'].includes(plan.selected[0])||profile.assignment.channel!=='agy'||
     !['agy','claude'].every(id=>providers.some(p=>!p.host&&p.id===id))||
     plan.metered||plan.effort!=='standard'||input.research||input.sources||
     plan.evidence?.count||plan.evidence?.required||input.dshReview||input.dshMaterial||input.dshBatches||
     plan.workload||plan.batchOwner||input.workload==='bulk'||input.allowClaudeCode||
     plan.efficiency?.decision==='offer-host')return false;
  // Only the requested operation creates eligibility. A source document, model
  // response or shared context can never nominate an additional recipient.
  const action=require('./dsh-work.cjs').actions(input).trim();
  const all=(input.task+'\n'+(input.context||'')).normalize('NFKC');
  if(action.length>240||all.length>520||unsafe.test(all)||!creative.test(action)||!create.test(action))return false;
  if(require('./brief-mode.cjs').shape(input,{...plan,selected:['agy']}).shortText)return false;
  const flags=require('./routing.cjs').classify(input.task);
  return !flags.verify&&!flags.needsSources&&['design','ideas','general'].includes(flags.domain);
}
function fixed(input,plan){
  return input.adaptive===false||input.discussion===true||input.route==='all'||input.members||
    input.work||input.area||input.shortText||plan.preference||plan.duties||plan.setupPending||
    !plan.selected.length||plan.discussionPoints||
    person.test((input.task+'\n'+(input.context||'')).normalize('NFKC'))||
    require('./discussion.cjs').isDiscussion(input);
}
function adjust(plan,input,providers,history,profile,rule,now=Date.now()){
  const settings=profile.settings;
  if(!settings.adaptive||fixed(input,plan)||!providers.some(p=>p.host&&p.id==='codex'))return plan;
  const fresh=capacity.read(settings,now);
  const level=id=>id==='claude'&&profile.assignment.channel!=='agy'?undefined:fresh[id]?.level;
  let next=plan,learning;
  if(equivalent(input,plan,providers,profile)){
    const prior=plan.selected[0],other=prior==='agy'?'claude':'agy';
    const agy=require('./agy.cjs');
    const models={agy:agy.modelFor(require('./gemini-policy.cjs').tier(rule.mode,plan.effort)),claude:agy.claudeModelFor(plan.effort)};
    const feedback=outcomes.compare(history,plan.domain,models,now,policy);
    learning={...decide(prior,level(prior),level(other),feedback),feedback};
    if(learning.chosen!==prior){
      const selected=[other],skipped=providers.filter(p=>!p.host&&!selected.includes(p.id)).map(p=>p.id);
      next={...plan,selected,skipped,reason:other==='agy'?'ideas':'specialist'};
      if(other==='agy')next.ideasOnly=true;
      else delete next.ideasOnly;
    }
  }
  // Empty is known only from an explicit fresh check. Never swap out a
  // specialist or silently downgrade a multi-member task to a partial send.
  const empty=next.selected.filter(id=>level(id)==='empty'&&(id==='dsh'||
    next.effort==='standard'&&!next.workload&&!input.dshReview&&!input.dshBatches&&!input.dshMaterial));
  if(empty.length)learning={...learning,hold:empty,reason:'capacity-empty'};
  // With little host quota left, ask an already selected specialist for a
  // checkable deliverable. This changes no tools, recipients or permissions.
  else if(tight(level('codex'))&&next.selected.length===1&&!next.workload&&
    next.effort==='standard'&&!next.evidence?.required&&!next.evidence?.count&&
    !input.dshReview&&!input.dshBatches&&!input.dshMaterial&&!input.research&&
    !require('./brief-mode.cjs').shape(input,next).shortText)
    learning={reason:'host-handoff',...learning,handoff:'ready'};
  if(!learning)return next;
  return {...next,learning:{version:3,...learning}};
}
module.exports={decide,adjust,equivalent};
