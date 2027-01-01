'use strict';
const store=require('./provider-store.cjs'),list=require('./provider-list.cjs');
const settings=require('./providers.cjs');
const {need,ticket,confirm,digest}=require('./local-data.cjs');
const restricted=/(?:只|仅|不|别|排除|不用|禁止|跳过|除了|不要|不让|不请|关掉|停用|不带)(?:这次|请|找|问|给|再|邀请|喊|让|用|调用|参考|使用|允许|启用|选|和|带|看|找|叫|需要|要|麻烦|联系){0,5}[@$]?(?:grok|qwen|kimi|glm|ollama|lmstudio|通义|千问|月之暗面|智谱)|(?:grok|qwen|kimi|glm|ollama|lmstudio|千问|智谱)(?:先|这次|本次|暂时)?(?:不参加|别来|不用|除外|休息|不要来)|\b(?:only|without|skip|exclude|no|do not|don't)\s+(?:ask |call |use |consult )?(?:grok|qwen|kimi|glm|ollama|lm studio|lmstudio)\b/i;
const noFee=/只用订阅|仅订阅|订阅即可|不要(?:费用|收费)|免费|不花钱|不(?:想|要)?(?:用|再|额外)?(?:收费|按量|扣款|扣费|计费|付费)|省钱|先问我|先确认|等我同意|余额不足|\b(?:subscriptions?[- ]only|only use subscriptions?|free only|no (?:costs?|charges?|billing|paid|payments?)|do not (?:charge|spend))\b/i;
const noShare=/(?:不许|不要|不能|别|禁止|不可|不用|不|请勿)(?:再|允许|要)?(?:上传|发送|外发|联网|找助手|调用模型|分享|共享|发给|找人|泄露)|仅在本机|只在本机|仅供个人|本机处理|仅限本地|只在本地|离线(?:测试|运行|处理|完成)|\b(?:offline|locally only|local only|do not (?:share|send)|no (?:network|sharing))\b/i;
function array(xs,test){
  return Array.isArray(xs)&&xs.every(test)&&new Set(xs).size===xs.length;
}
function wrap(input,providers,profile,base){
  const s=store.read(),manual=Object.hasOwn(input,'members');
  const {paidProviders:approved=[],localProviders:permitted=[],...original}=input;
  const text=String(input.task)+'\n'+(input.context||'');
  const clean=text.normalize('NFKC').replace(/[\u200b-\u200f\ufeff]/g,'');
  const compact=clean.replace(/\s+/g,'');
  need(!restricted.test(compact)&&!restricted.test(clean),'请把参加名单单独列出，任务正文里不要混入排除或点名指令。');
  const subscriptionOnly=/(?:只|仅)(?:用|限|走|要|使用|请|能|允许|可用|已有|现有|开通的|我的|想|选){0,5}订阅|\b(?:subscriptions?[- ]only|only use subscriptions?)\b/i;
  need(array(approved,list.paid),'请逐个确认本次允许按量使用的新助手。');
  need(array(permitted,list.local),'本机名单只接受本机模型助手。');
  if(manual)need(array(input.members,x=>typeof x==='string')&&input.members.length>0&&
    (!Object.hasOwn(input,'route')||input.route==='auto'),'点名时只列这次参加的助手。');
  const named=manual?input.members.filter(list.known):[];
  const enabled=s.items.filter(d=>d.enabled);
  if(!enabled.length){
    need(!named.length&&!approved.length&&!permitted.length,'指定的新助手尚未开启。');
    const request=base(original,providers);
    if(s.revision!=='initial')tag(request,s,[],[]);
    return request;
  }
  need(!Object.hasOwn(input,'allowPaid')||typeof input.allowPaid==='boolean');
  const ctx=require('./host.cjs').summary();
  const ready=enabled.filter(d=>!settings.unavailable(d,ctx));
  const onlySubs=subscriptionOnly.test(compact)||subscriptionOnly.test(clean);
  if(onlySubs){
    need(input.allowPaid!==true&&!named.length,'只用订阅时不能指定其他接口。');
    original.allowPaid=false;
  }
  const noPaid=onlySubs||input.allowPaid===false||noFee.test(clean)||noFee.test(compact)||profile.settings.maxPaidCalls===0;
  need(!approved.length||!noPaid,'这次不允许按量调用，未发送。');
  need(named.every(id=>ready.some(d=>d.id===id)&&(!list.paid(id)||!noPaid)),
    '点名的助手未启用、未就绪或本次不允许收费，没有派工。');
  let pool=providers;
  if(named.length){
    const rest=input.members.filter(id=>!list.known(id));
    if(rest.length)original.members=rest;
    else {
      delete original.members;
      original.route='all';original.allowPaid=false;original.discussion=false;
      pool=providers.filter(p=>p.host);
    }
  }
  // A single ordinal (the 10th example) is not a ten-row delegation.
  // Reclassify only a named, external-only, single-item question. Preserve
  // the exact text, no DSH payload, explicit bulk assignment or numeric range.
  if(named.length&&named.length===input.members.length&&!input.workload&&!input.work&&
      !input.dshBatches&&!input.dshMaterial&&!input.dshReview&&typeof input.task==='string'&&
      !/[至到~～–—、]|(?:全部|批量|逐[项个条行]|每[项个条行]|分批)/.test(input.task)){
    const ordinal=/第\s*\d{2,}\s*(?=[个条行份项篇页])/g;
    if((input.task.match(ordinal)||[]).length===1){
      const test={...input,task:input.task.replace(ordinal,'第一')};
      if(require('./dsh-work.cjs').workload(test,{required:false}).kind==='normal')original.workload='normal';
    }
  }
  const result=base(original,pool);
  const {plan}=result;
  // Respect saved duties for automatic execution. An explicit guest list
  // does not grant file access or let a new member replace a required review.
  const heldDuty=plan.duties&&(plan.duties.needsChoice||(!manual&&input.route!=='all'));
  const isolated=input.work||input.dshReview||input.dshBatches||input.dshMaterial||
    plan.workload||plan.localAction||heldDuty||plan.dsh?.review||result.batches.length||input.shortText===true;
  if(isolated)need(!named.length&&!approved.length,'文件操作、批量材料、精简档或指定复核不能转给新助手。');
  const discussion=!isolated&&require('./discussion.cjs').isDiscussion(input);
  if(discussion)require('./discussion.cjs').check(input);
  const group=discussion||input.route==='all';
  const fixed=plan.preference?.applied||plan.efficiency?.decision==='host-only'||plan.learning?.hold?.length;
  const picks=isolated||onlySubs?[]:ready.filter(d=>manual?named.includes(d.id):
    (group||(!fixed&&d.roles.includes(plan.domain)))&&(!list.paid(d.id)||!noPaid));
  need([...approved,...permitted].every(id=>picks.some(d=>d.id===id)),'授权名单与本次任务不一致，请核对后重新预览。');
  if(picks.length){
    for(const d of enabled){
      const key=list.credential(d.id);
      need(!key||!result.data.includes(key),'请从摘要中移除凭据。没有派工。');
    }
    need(!noShare.test(compact)&&!noShare.test(clean),'这项要求限制外发，未派工。');
    if(discussion&&ctx.host==='codex')plan.discussionPoints=true;
    plan.selected.push(...picks.map(d=>d.id));
    if(plan.duties)plan.duties.lead.push(...picks.map(d=>d.id));
    plan.reason=discussion?'roster-discussion':manual?'manual':group?'all':'roster-role';
    if(!s.builtins||manual)delete plan.setupPending;
    if(plan.shortText)delete plan.shortText;
    if(plan.efficiency?.decision==='host-only')plan.efficiency={...plan.efficiency,decision:'keep'};
  }
  if(!s.builtins)delete plan.setupPending;
  plan.skipped.push(...ready.filter(d=>!picks.includes(d)).map(d=>d.id));
  tag(result,s,picks,approved,permitted);
  return result;
}
function tag(result,s,members,approved,permitted=[]){
  const paid=members.filter(x=>list.paid(x.id)).map(d=>d.id);
  const local=members.filter(x=>list.local(x.id)).map(d=>d.id);
  result.plan.participants={revision:s.revision,members,paid,local,
    missing:paid.filter(id=>!approved.includes(id)),missingLocal:local.filter(id=>!permitted.includes(id))};
}
function bind(hash,plan,previous){
  if(!plan.participants)return hash;
  settings.check(plan);
  const {revision,members,paid}=plan.participants;
  const data=['single-send-v1',hash,revision,members,paid.map(id=>digest([id,list.credential(id)]))];
  if(!previous)return ticket(data).preview;
  confirm({confirmed:true,preview:previous},data);
  return previous;
}
function consume(plan,preview){
  if(plan.participants?.members.length)store.spend(plan.participants.revision,preview);
}
function advisors(plan,requireActive){
  const rows=plan.participants?.members||[];
  if(!rows.length)return [];
  const roles={ideas:'创意发散',study:'学习讲解',research:'资料核对',design:'界面与设计',code:'代码建议',
    numbers:'数字核算',review:'独立检查',general:'通用建议'};
  return rows.map(d=>({
    id:d.id,label:list.label(d.id),enabled:true,
    role:'请从'+(roles[plan.domain]||roles.general)+'角度独立作答，说明可核对的理由和限制。'+
      (plan.discussionPoints?require('./decisions.cjs').hint:''),
    ask(message,options){
      return require('./provider-client.cjs').ask(d,message,{...options,beforeSend(){
        requireActive?.();options.signal?.throwIfAborted();settings.check(plan);
        need(plan.settingsVersion===require('./assignments.cjs').profile().version,'设置已变化，请重新预览。');
      }});
    }
  }));
}
module.exports={wrap,bind,consume,advisors};
