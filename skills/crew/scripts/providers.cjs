'use strict';
const list=require('./provider-list.cjs'),store=require('./provider-store.cjs');
const host=require('./host.cjs');
const {digest,need,shape,ticket,confirm}=require('./local-data.cjs');
function secure(){
  return !process.env.NODE_DEBUG&&!process.env.NODE_DEBUG_NATIVE&&!process.env.SSLKEYLOGFILE&&process.env.NODE_USE_ENV_PROXY!=='1'&&
    process.env.NODE_TLS_REJECT_UNAUTHORIZED!=='0'&&!require('node:inspector').url()&&
    ![...process.execArgv,process.env.NODE_OPTIONS||''].some(v=>/--(?:tls-keylog|inspect|use-env-proxy)/i.test(v));
}
function unavailable(d,ctx){
  if(ctx&&(!ctx.verified||!ctx.family))return '请先确认主持人身份和当前模型。';
  if(!secure())return '请关闭网络调试、密钥日志或不安全的网络选项。';
  if(list.local(d.id)){
    if(ctx&&new RegExp('^(?:[^/]+/)?'+({gpt:'(?:gpt|chatgpt|openai)',claude:'(?:claude|anthropic)',gemini:'gemini',deepseek:'deepseek'}[ctx.family]||'__none__')+'(?:[-._0-9:]|$)','i').test(d.model))return '跳过与主持人同系列的模型。';
    return null;
  }
  return list.credential(d.id)?null:'缺少可用的独立标准 API 密钥。';
}
function describe(s,ctx){
  return {revision:s.revision,builtins:s.builtins,items:s.items.map(d=>{
    const reason=d.enabled?unavailable(d,ctx):undefined;
    return {...d,label:list.label(d.id),paid:list.paid(d.id),
      state:!d.enabled?'off':reason?'unavailable':list.local(d.id)?'local-unchecked':'key-present',
      ...(reason?{reason}:{})};
  }),connectionChecked:false};
}
function decorate(base,s=store.read()){
  if(s.revision==='initial')return base;
  const board=describe(s,base);
  if(!board.builtins){
    base.disabled=[...new Set([...base.disabled,...base.enabled,...Object.keys(base.unavailable)])];
    base.enabled=[];base.unavailable={};base.offerGuide=false;
  }
  for(const d of board.items){
    base.connections[d.id]=list.paid(d.id)?'official-api':'loopback';
    if(!d.enabled)base.disabled.push(d.id);
    else if(d.reason)base.unavailable[d.id]=d.reason;
    else base.enabled.push(d.id);
  }
  return {...base,providerRoster:board};
}
function change(s,d){
  need(d&&typeof d==='object'&&!Array.isArray(d));
  const {op,id}=d;
  if(op==='builtins'){
    shape(d,['op','enabled']);need(typeof d.enabled==='boolean');
    return {...s,builtins:d.enabled};
  }
  need(list.known(id),'请核对新助手的名称。');
  const old=s.items.find(n=>n.id===id),items=s.items.filter(n=>n.id!==id);
  if(op==='put'){
    shape(d,['op','id','model','site','roles','workspace']);
    const {op:ignored,...fields}=d;
    items.push(list.config({...fields,enabled:false}));
  }else{
    need(old,'请先添加助手。');
    if(op==='enable'){
      shape(d,['op','id','enabled']);need(typeof d.enabled==='boolean');
      items.push({...old,enabled:d.enabled});
    }else{
      shape(d,['op','id']);need(op==='remove');
    }
  }
  items.sort((a,b)=>list.ids.indexOf(a.id)-list.ids.indexOf(b.id));
  return {...s,items};
}
function command(d){
  const ctx=host.summary();
  const s=store.read();
  if(d?.action==='show'){
    shape(d,['action']);
    return {...describe(s,ctx),availableTypes:list.all(),roles:[...require('./preferences.cjs').domains]};
  }
  if(d?.action==='models'){
    shape(d,['action','id']);host.thread();
    need(list.local(d.id)&&secure(),'只支持主动查看本机服务的模型列表。');
    return require('./provider-client.cjs').models(d.id);
  }
  const commit=d?.action==='commit';
  need(commit||d?.action==='preview');
  shape(d,commit?['action','change','preview','confirmed']:['action','change']);
  const next=change(s,d.change);
  const values=['roster-v1',host.thread(),require('./project.cjs').projectKey(process.cwd()),s.revision,next];
  if(!commit)return {...describe(next,ctx),scope:'this-account',...ticket(values)};
  confirm(d,values);
  return {...describe(store.save(s.revision,next),ctx),saved:true};
}
function check(plan,s=store.read()){
  const names=plan.selected.filter(list.known),spec=plan.participants;
  need(!plan.selected.length||s.builtins||names.length===plan.selected.length,'原助手已暂停，请重新预览。');
  if(s.revision==='initial'&&!spec&&!names.length)return;
  if(!spec&&!names.length&&plan.reason==='review')return;
  need(spec&&spec.revision===s.revision,'助手名单已更新，请重新预览。');
  if(!names.length)return;
  const ctx=host.summary();
  host.thread();
  need(names.length===spec.members.length&&new Set(names).size===names.length);
  for(const id of names){
    const d=s.items.find(n=>n.id===id);
    need(d?.enabled&&spec.members.some(m=>m.id===id&&digest(m)===digest(d))&&
      !unavailable(d,ctx),'有助手已停用、模型已变化或连接条件不满足，请重新预览。');
  }
}
function cap(plan,settings){
  const extra=plan.participants?.paid.length||0;
  const total=(plan.metered?plan.dsh?.requests??1:0)+extra;
  return !!extra&&settings.maxPaidCalls!==null&&total>settings.maxPaidCalls;
}
function quotaInfo(s=store.read()){
  return {builtins:s.builtins,assistants:s.items.map(({id,model,enabled})=>({id,label:list.label(id),
    model,enabled,billing:list.paid(id)?'api':'local',balance:null,
    status:list.paid(id)?'请在服务商后台查看余额和账单。':'仅记录本机调用，未检查模型服务。'})),network:false};
}
module.exports={command,decorate,unavailable,secure,check,cap,quotaInfo};
