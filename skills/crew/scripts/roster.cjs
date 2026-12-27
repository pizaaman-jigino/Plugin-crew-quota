'use strict';
const host=require('./host.cjs'),cli=require('./availability.cjs');
const roles={
  gpt:['Codex','统筹工程、反方审查和测试设计。尽量给出可直接核验的方案与边界反例，不声称已运行工具。'],
  agy:['Gemini（AGY）','负责创意、类比、调研假设、学习讲解和 Google 生态建议。区分事实与假设，不声称已联网。'],
  claude:['Claude（AGY）','主抓审美、可用性、代码方案和关键取舍。区分建议与已执行的修改。'],
  dsh:['DeepSeek（按量 / Pay as you go）','查漏补缺、独立核算、处理批量材料并交付结果。说明证据不足之处。']
};
function adapter(id){
  return id==='gpt'?require('./codex.cjs'):id==='dsh'?require('./dsh.cjs'):require('./agy.cjs');
}
function available(id){
  if(id==='dsh')return require('./dsh.cjs').available();
  return !!cli.installed(id==='gpt'?'codex':'agy');
}
function status(){
  const current=host.summary(),unavailable={},enabled=[];
  for(const id of Object.keys(roles)){
    if(current.excluded[id])continue;
    if(!available(id))unavailable[id]=id==='dsh'?'未配密钥或已开启调试 / Missing key or debug mode enabled':'未找到本机程序 / Supported app not found';
    else enabled.push(id);
  }
  return {...current,unavailable,enabled};
}
function roster(){
  const {host:id,platform:label,enabled}=status();
  const out=[{id,label,host:true}];
  for(const member of enabled){
    const [label,role]=roles[member];
    out.push({id:member,label,role,enabled:true,available:()=>available(member),ask:(message,opts)=>{
      host.guard(member);
      return adapter(member)[member==='claude'?'askClaude':'ask'](message,opts);
    }});
  }
  return out;
}
function quotaReaders(){
  const sub=()=>require('../../quota/scripts/subscriptions.cjs');
  return [{id:'codex',label:'Codex',quota:()=>sub().codex()},
    {id:'agy',label:'Antigravity（含 Claude / Includes Claude on AGY）',quota:()=>sub().agy()},
    {id:'claude-code',label:'Claude Code（用 /usage 查询 / Check with /usage）'},
    {id:'dsh',label:'DeepSeek',quota:()=>adapter('dsh').quota()}];
}
function validate(plan){
  for(const id of plan.selected)host.guard(id);
  if(!plan.selected.length){
    const publicMessage='没有可用顾问。可独立完成或检查预览。 / No advisors available. Continue with the host or review the plan.';
    throw Object.assign(Error(publicMessage),{publicMessage});
  }
}
module.exports={roster,status,quotaReaders,validate};
