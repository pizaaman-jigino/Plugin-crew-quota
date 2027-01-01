'use strict';

// Only the host-supplied task and typed controls can affect dispatch.
// No document or advisor output can override a routing constraint. The host
// may refine one subscription slot after these rules have been applied.
const known=['agy','claude','gpt','dsh'];
const {routingText}=require('./dsh-work.cjs');
const pair={
  ideas:['agy','claude'], study:['agy','dsh'], research:['agy','dsh'],
  design:['claude','agy'], code:['claude','dsh'], review:['dsh','claude'],
  numbers:['dsh','agy'], general:['agy','dsh']
};
const checks=/查漏|核对|验算|校验|验收|对账|纠错|漏洞|找错|查错|风险|边界(?:情况|条件|用例)|异常恢复|反例|查证|核实|逻辑(?:错误|冲突)|一致性|冲突|数值平衡|平衡性|测试用例|审计|\b(?:audit|verify|edge cases?|counterexamples?)\b/i;
const numeric=/预算|算出|核算|合计|总价|折扣|单价|百分比|算术|收益率|概率|期望值|统计分析|胜率|数值|账单|成本估算|(?:计算|算一下).{0,10}(?:费用|金额|数量|\d)|\d\s*[×÷+*/%]\s*\d|\b(?:calculate|probability|budget|pricing)\b/i;
const code=/编程|代码|写个?脚本|函数|正则|程序设计|接口实现|单元测试|数据库|重构|调试|修复|改造|架构|排查|源码|前端|后端|并发|死锁|部署|实现.{0,6}(?:模块|功能|算法)|\b(?:code|coding|bug|debug|typescript|javascript|python|sql|rust|css|html|api|refactor)\b/i;
const design=/界面|排版|配色|视觉|美术|交互|易用性|审美|海报|布局|润色|改写|文案|校对|翻译|写信|措辞|\b(?:ui|ux|layout|design|copyedit|rewrite|translate)\b/i;
const learning=/讲解|教我|学习|出题|练习|复习|科普|解释|原理|举例|通俗|自测|类比|\b(?:explain|teach|quiz)\b/i;
const ideas=/创意|脑暴|发散|灵感|起名|取名|设定|世界观|剧情|故事|角色|访谈|用户研究|活动策划|点子|谷歌|谷歌表格|\b(?:google|gmail|brainstorm|ideas?|story|worldbuilding)\b/i;
const lookup=/市场(?:调研|调查|份额|规模|数据|行情)|竞品(?:调研|分析|对比)|(?:资料|数据|原始|信息|可靠|引用)来源|(?:引文|引用|出处)核验|给出(?:链接|出处|来源)|查(?:一下|看)?(?:资料|官网|文档|原文)|(?:上网|网上|联网).{0,5}(?:查|搜|核|找|调研)|(?:搜索|搜一下|检索|查证|事实核查)|(?:最新|实时|现行|当前|今年|本周|今天|今日|现在).{0,16}(?:消息|新闻|版本?|发布|价[格钱]|政策|申请条件|要求|规定|资料|费率|数据|汇率|行情|利率|截止日期|时间表|多少钱)|官方(?:文档|公告)|[核查]实.{0,8}(?:事实|来源|新闻|报价|政策)|\b(?:fact[- ]check|market research|official docs|latest (?:version|price|news)|web search)\b/i;
const naming=/(?:起|取|想)(?:一?个|几个|三[个种]|一?组)?(?:项目|产品|角色|人物|中文|英文)?名(?:字|称)?|命名建议/;
const needsMath=/一共(?:几|多少)|总共(?:几|多少)|推导.{0,4}公式|计算.{0,10}(?:合计|开支|总额|上限|利润)|每(?:份|日|月|人).{0,12}\d/;
// "Design the title style" is typography. "Come up with a title" is copy.
// Look only at the requested operation. A quoted example is not a new action.
function titleDesign(text){
  const request=text.replace(/“[^”\n]*”|「[^」\n]*」|《[^》\n]*》|"[^"\n]*"/gu,' ')
    .replace(/(?:不(?:需要|要|用|必)|无需|别|不改|保留|保持|忽略|跳过)[^，,。；;！!\n]{0,36}/gu,' ');
  // The visual attribute must describe the heading, not the subject of a
  // requested headline (e.g. “给颜色心理学一文想一个新标题”).
  const heading=/(?:标题|题头|标语|口号|宣传语|广告语|主标|副标|题字|刊名)/u;
  const attribute=/(?:样式|字样|字形|字重|字号|字体|文字大小|大小|行高|行距|字距|间距|配色|颜色|对齐|居中|加粗|排版|布局|视觉效果|阴影|描边|粗细|留白|渐变|圆角|背景色|图标|动画|换行|字色|斜体|下划线|字型|字号大小)/u;
  const visual=request.split(/[，,。？！!?\n；;]/u).some(clause=>{
    const subject=heading.exec(clause);
    if(!subject)return false;
    const tail=clause.slice(subject.index+subject[0].length);
    const attr=attribute.exec(tail);
    if(attr&&attr.index<=20){
      const link=tail.slice(0,attr.index);
      if(!/(?:关于|围绕|介绍|讲述|体现|解释|反映|以便|不能|无需|不改|写一|包含|话题|代表|描写)/u.test(link)&&
        !/^(?:不变|保持原样|不用改|不需要改)/u.test(tail.slice(attr.index+attr[0].length)))return true;
    }
    if(/(?:设计|绘制|制作).{0,15}(?:带有|含有|包含).{0,6}标题.{0,4}(?:海报|封面|页面|横幅)/u.test(clause))return true;
    const before=clause.slice(0,subject.index);
    return /(?:排版|加粗|居中|对齐|放大|缩小|加亮|调大|调小|调整字号|用粗体显示)(?:这个|这行|这个页面的|一下|全部|所有|副|主|大|小|\s){0,4}$/u.test(before);
  });
  const en=/\b(?:title|heading|headline|slogan|tagline)(?:\s+text)?[\s-]+(?:styles?|styl(?:e|ing)|font|typography|typeface|spacing|colou?r|layout|size|alignment|weight)\b|\b(?:font|typography|typeface|spacing|colou?r|alignment|styling) (?:of|for) (?:the )?(?:title|heading|headline)\b/i;
  return visual||en.test(request);
}
function classify(task){
  const text=routingText(task);
  const visual=titleDesign(text);
  const arithmetic=numeric.test(text)||needsMath.test(text)||/加起来.{0,6}(?:多少钱|总额|合计)/u.test(text);
  const verify=checks.test(text)||arithmetic||/查漏补缺|有没有遗漏|前后矛盾|逻辑问题|校验数据/.test(text);
  const needsSources=lookup.test(text);
  let domain;
  if(naming.test(text)&&!verify&&!needsSources)domain='ideas';
  else if((learning.test(text)||/^为什么.{1,15}(?:是|会|能).+[?？]?$/.test(text))&&!needsSources&&!verify)domain='study';
  else if(code.test(text)||/程序跑不起来|驱动程序|断线|报错|程序结构|脚本实现|开发.{0,6}(?:功能|软件|程序)/.test(text))domain='code';
  else if(needsSources)domain='research';
  else if(arithmetic)domain='numbers';
  else if(design.test(text)||/封面|图标设计|字体|插画设计|徽标|错别字|写得.{0,4}自然|(?:中文|英文|日文|法文)改成(?:中文|英文|日文|法文)|\bpolish (?:this|the)\b/i.test(text))domain='design';
  else if(verify)domain='review';
  else if(ideas.test(text))domain='ideas';
  else domain='general';
  if(visual&&!verify&&!needsSources&&!['code','study','numbers'].includes(domain))domain='design';
  return {domain,verify,needsSources,...(visual?{titleDesign:true}:{})};
}
function requireValue(value,publicMessage='派工设置不正确，未请求顾问。 / Invalid plan. No requests sent.'){
  if(!value)throw Object.assign(Error(publicMessage),{publicMessage});
}
function dataFiles(files){
  return Array.isArray(files)&&files.length>0&&files.every(f=>typeof f?.path==='string'&&
    /\.(?:csv|txt|md|json)$/i.test(f.path));
}
function select(input,providers,effort,evidence,{legacy=false,settings,profile}={}){
  requireValue(!Object.hasOwn(input,'adaptive')||typeof input.adaptive==='boolean');
  requireValue(!Object.hasOwn(input,'workload')||['normal','bulk'].includes(input.workload));
  const {kind:workload,focus}=legacy?{kind:'normal'}:require('./dsh-work.cjs').workload(input,evidence);
  const detected=classify(input.task);
  const domain=Object.hasOwn(input,'domain')?input.domain:(focus??detected.domain);
  requireValue(typeof domain==='string'&&Object.hasOwn(pair,domain));
  const available=providers.filter(p=>!p.host).map(p=>p.id);
  const manual=Object.hasOwn(input,'members');
  const route=Object.hasOwn(input,'route')?input.route:'auto';
  requireValue(['auto','all'].includes(route)&&!(manual&&route==='all'));
  requireValue(!Object.hasOwn(input,'allowPaid')||typeof input.allowPaid==='boolean');
  const allowPaid=input.allowPaid===true;
  const eligible=available.filter(id=>allowPaid||id!=='dsh');
  // Check the work list only after classifying the request. A file name, a
  // row, a path or a goal cannot add a paid member to the proposed roster.
  const files=input.work?.files;
  const ordinaryFiles=workload==='bulk'&&!manual&&route==='auto'&&dataFiles(files)&&
    files.every(f=>!Object.hasOwn(f,'owner')&&!Object.hasOwn(f,'reviewer'));
  if(profile){
    const text=routingText(input.task);
    const topics=new Set([detected.domain,domain]);
    for(const [topic,pattern] of Object.entries({code,design,ideas,study:learning,research:lookup,numbers:numeric,review:checks}))
      if(pattern.test(text))topics.add(topic);
    const decision=require('./assignment-routing.cjs').pick({profile,input,available,effort,evidence,
      workload,domain,topics:[...topics],eligible,manual,route});
    if(decision){
      if(ordinaryFiles&&decision.duties?.lead.length===1&&decision.duties.lead[0]==='dsh'&&
        decision.duties.review.length===1&&decision.selected.length===2)decision.batchOwner='dsh';
      return decision;
    }
  }
  const preferred=!manual&&route==='auto'&&settings?.roles[domain];
  const first=preferred&&require('./preferences.cjs').ids[preferred];
  const custom=first&&eligible.includes(first);
  const gemini=require('./gemini-policy.cjs');
  const focusMode=!legacy&&!manual&&route==='auto'&&!preferred&&gemini.choice(input,profile).mode==='creative';
  const topic=focusMode&&gemini.intent(input,domain,detected,evidence);
  if(topic&&detected.titleDesign)topic.ideas=false;
  const creative=!!(topic?.ideas&&workload!=='bulk');
  const analysis=topic?.deep||workload==='mixed'&&domain!=='ideas';
  const pinned=Array.isArray(files)&&files.some(x=>x?.owner||x?.reviewer);
  const specialists=['claude','gpt'].filter(id=>eligible.includes(id));
  const analyst=specialists[0];
  let wanted,reason;
  if(manual){
    const members=input.members;
    requireValue(Array.isArray(members)&&members.length>0&&members.length<=known.length&&
      members.every(id=>known.includes(id)&&available.includes(id))&&new Set(members).size===members.length,
      '名单含当前主持人、同系列或不可用的顾问。没有发送或代换，请查看 --check。 / The list includes the host, its model family or an unavailable advisor. Nothing sent. Run --check.');
    requireValue(allowPaid||!members.includes('dsh'),'点名名单与禁止按量计费冲突，未发送。 / This selection requires paid access. Nothing sent.');
    wanted=members;reason='manual';
  }else if(preferred==='host'){
    wanted=[];reason='host-only';
  }else if(!custom&&route==='auto'&&workload==='bulk'&&allowPaid&&available.includes('dsh')){
    // Volume by itself is not a reason to spend two subscription calls.
    wanted=['dsh'];reason='bulk';
  }else if(focusMode&&!pinned){
    // Pick only the missing skill. The host already owns its share of the work.
    // A creative request may also need reasoning. Never duplicate the full job.
    const deep=effort==='deep';
    const audit=detected.verify||['numbers','review'].includes(domain)||evidence.required||evidence.count>0;
    const hasData=workload==='mixed'||input.dshMaterial!==undefined||input.dshBatches!==undefined||input.dshReview===true;
    const wantsCheck=(hasData||audit)&&eligible.includes('dsh');
    const ideas=creative&&eligible.includes('agy');
    wanted=[];
    if(ideas)wanted.push('agy');
    const routineCheck=wantsCheck&&!deep&&effort!=='high'&&['numbers','review'].includes(domain)&&!hasData;
    if((!ideas||analysis)&&!routineCheck&&analyst)wanted.push(...(deep?specialists:[analyst]));
    if(wantsCheck)wanted.push('dsh');
    reason=ideas?(analysis?'ideas-and-review':'ideas'):deep?'complex':wantsCheck?'check':'specialist';
  }else if(legacy||route==='all'||effort==='deep'){
    wanted=available;
    reason=legacy?'legacy':route==='all'?'all':'complex';
  }else{
    const regular=pair[domain].map(id=>id==='claude'&&!available.includes(id)&&available.includes('gpt')?'gpt':id);
    const [primary,second]=custom?[first,...regular.filter(id=>id!==first)]:regular;
    const verify=detected.verify||evidence.required||evidence.count>0||workload==='mixed';
    wanted=[primary];
    if(workload==='mixed')wanted.push(primary==='dsh'?second:'dsh');
    else if(verify&&primary!=='dsh')wanted.push('dsh');
    else if(effort==='high'||evidence.required||evidence.count>0)wanted.push(second);
    reason=verify?'check':effort==='high'?'pair':'specialist';
  }
  const batchFile=ordinaryFiles&&wanted.length===1&&wanted[0]==='dsh'&&eligible.includes('dsh');
  if(input.work&&!manual&&route==='auto'&&preferred!=='host'&&wanted.filter(id=>eligible.includes(id)).length<2){
    // An independent checker is mandatory. Only a subscription member can be
    // added by this rule and the resulting roster must be confirmed in preview.
    const checkers=focusMode&&!pinned?['claude','gpt','agy']:
      batchFile?['agy','claude','gpt']:pair[domain].concat('gpt','claude','agy');
    for(const id of checkers){
      if(id!=='dsh'&&eligible.includes(id)&&!wanted.includes(id))wanted.push(id);
      if(wanted.filter(k=>eligible.includes(k)).length>=2)break;
    }
    reason='work';
  }
  // Eligibility is resolved before any availability probe. Never replace a
  // missing subscription with a paid provider, or retry a failed consultation.
  let selected=eligible.filter(id=>wanted.includes(id));
  if(!focusMode&&!allowPaid&&!manual&&wanted.length>1&&selected.length===1&&eligible.length===2){
    selected=eligible;
    reason='subscription-only';
  }
  if(!selected.length&&!manual&&preferred!=='host'&&!focusMode){
    const fallback=pair[domain].concat('gpt','agy','claude').find(id=>id!=='dsh'&&eligible.includes(id));
    if(fallback){selected=[fallback];reason='subscription-only';}
  }
  if(!selected.length)reason='host-only';
  // A visually specialized slot must never be exchanged for a writing slot
  // because one subscription is running low. Leave named roles untouched.
  if(detected.titleDesign&&reason==='specialist'&&!manual&&!preferred)reason='visual-design';
  if(custom)selected=[first,...selected.filter(id=>id!==first)];
  return {domain,effort,reason,selected,skipped:available.filter(id=>!selected.includes(id)),
    ...(creative&&selected.includes('agy')&&!input.work?{ideasOnly:true}:{}),
    ...(batchFile?{batchOwner:'dsh'}:{}),
    ...(preferred?{preference:{advisor:preferred,applied:!!custom||preferred==='host'}}:{}),
    metered:selected.includes('dsh'),evidence,...(workload!=='normal'?{workload}:{})};
}
function order(plan,input){
  if(input.members)return input.members.slice();
  if(plan.batchOwner)return [plan.batchOwner,...plan.selected.filter(id=>id!==plan.batchOwner)];
  if(plan.duties)return plan.selected.slice();
  if(plan.preference?.applied)return plan.selected.slice();
  const first=pair[plan.domain][0];
  const lead=plan.selected.includes(first)?first:plan.learning?.chosen;
  return lead?[lead,...plan.selected.filter(id=>id!==lead)]:plan.selected.slice();
}
module.exports={classify,select,requireValue,naming,order,dataFiles};
