'use strict';
const host=require('./host.cjs'),cli=require('./availability.cjs');
const prefs=require('./preferences.cjs');
const assignments=require('./assignments.cjs');
const roles={
  gpt:['Codex','统筹工程、反方审查和测试设计。尽量给出可直接核验的方案与边界反例，不声称已运行工具。'],
  agy:['Gemini（AGY）','负责创意、类比、调研假设、学习讲解和 Google 生态建议。区分事实与假设，不声称已联网。'],
  claude:['Claude（AGY）','主抓审美、可用性、代码方案和关键取舍。区分建议与已执行的修改。'],
  dsh:['DeepSeek（按量 / Pay as you go）','查漏补缺、独立核算、处理批量材料并交付结果。说明证据不足之处。']
};
function adapter(id,channel){
  if(id==='claude'&&channel==='claude-code')return require('./claude-code.cjs');
  return id==='gpt'?require('./codex.cjs'):id==='dsh'?require('./dsh.cjs'):require('./agy.cjs');
}
function available(id,channel){
  if(id==='dsh')return require('./dsh.cjs').available();
  return !!cli.installed(id==='gpt'?'codex':id==='claude'&&channel==='claude-code'?'claude':'agy');
}
function status(profile=assignments.profile()){
  const {channel,setup,pool}=profile.assignment;
  const current=host.summary(channel),unavailable={},enabled=[],disabled=[];
  const connections={gpt:'codex-cli',agy:'agy-cli',claude:channel==='agy'?'agy-cli':'claude-code',dsh:'deepseek-api'};
  for(const id of Object.keys(roles)){
    if(current.excluded[id])continue;
    if(!prefs.allowed(profile.settings,id)||!pool.some(n=>prefs.ids[n]===id)){disabled.push(id);continue;}
    if(!available(id,channel))unavailable[id]=id==='dsh'?'未配密钥或已开启调试 / Missing key or debug mode enabled':'未找到所选程序 / Selected CLI not found';
    else enabled.push(id);
  }
  return {...current,unavailable,enabled,disabled,settings:profile.settings,setup,offerGuide:profile.assignment.offerGuide,
    efficiencyMode:profile.assignment.efficiency,connections,loginChecked:false};
}
function roster(profile=assignments.profile()){
  const {channel}=profile.assignment;
  const {host:id,platform:label,enabled}=status(profile);
  const out=[{id,label,host:true}];
  for(const member of enabled){
    const [base,role]=roles[member];
    const label=member==='claude'&&channel==='claude-code'?'Claude (Claude Code CLI)':base;
    out.push({id:member,label,role,enabled:true,available:()=>available(member,channel),ask:(message,opts)=>{
      host.guard(member,channel);
      if(profile.version!==assignments.profile().version)throw Error('Settings changed');
      return adapter(member,channel)[member==='claude'?'askClaude':'ask'](message,opts);
    }});
  }
  return out;
}
function quotaReaders(){
  const {quotaSources,agySeconds}=prefs.current().settings;
  if(!quotaSources.length)return [];
  const sub=()=>require('../../quota/scripts/subscriptions.cjs');
  return [{id:'codex',label:'Codex',quota:()=>sub().codex()},
    {id:'agy',label:'Antigravity（含 Claude / Includes Claude on AGY）',quota:()=>sub().agy(undefined,agySeconds)},
    {id:'claude-code',label:'Claude Code（用 /usage 查询 / Check with /usage）'},
    {id:'dsh',label:'DeepSeek',quota:()=>adapter('dsh').quota()}]
    .filter(p=>p.id==='claude-code'||quotaSources.includes(p.id==='dsh'?'deepseek':p.id));
}
function validate(plan){
  const profile=assignments.profile();
  if(plan.settingsVersion!==profile.version){
    const publicMessage='个人设置已变化，请重新预览。 / Preferences changed. Preview again.';
    throw Object.assign(Error(publicMessage),{publicMessage});
  }
  prefs.withinBudget(profile.settings,plan.metered?plan.dsh?.requests??1:0);
  for(const id of plan.selected)host.guard(id,profile.assignment.channel);
  if(!plan.selected.length){
    const publicMessage='没有可用顾问。可独立完成或检查预览。 / No advisors available. Continue with the host or review the plan.';
    throw Object.assign(Error(publicMessage),{publicMessage});
  }
}
module.exports={roster,status,quotaReaders,validate};
