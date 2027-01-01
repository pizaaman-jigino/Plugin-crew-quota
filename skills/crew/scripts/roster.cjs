'use strict';
const host=require('./host.cjs'),cli=require('./availability.cjs');
const prefs=require('./preferences.cjs');
const assignments=require('./assignments.cjs');
const roles={
  gpt:['Codex','统筹工程、反方审查和测试设计。尽量给出可直接核验的方案与边界反例，不声称已运行工具。'],
  agy:['Gemini（AGY）','主抓创意发散、跨领域类比与用户研究设计。创作时借鉴其他领域，区分已有设定与新提案。学习时通俗讲解，给练习和自测。调研时提出用户场景、待验证假设、访谈问题和低成本验证办法。涉及 Google 生态时说明工具组合和所需授权。不把假设当事实，不声称已联网或访问账号。'],
  claude:['Claude（AGY）','主抓审美设计和代码方案。给一套可落地的主方案，说明关键取舍。设计关注视觉层次、排版、配色、交互与易用性。编程按需给出关键代码、接口和验证方法。非技术任务侧重结构与表达，不硬套代码。'],
  dsh:['DeepSeek（按量 / Pay as you go）','主抓查漏补缺。仅凭摘要独立核对约束、证据与关键数字，能算就给结果。优先指出影响最大的遗漏或反例，给最小修正和验证方法。按需设计边界用例及预期结果、核对设定冲突或推演游戏平衡。证据不足就标明待核实，不凑问题，不把推演当实测。批量基础处理按当次分工直接交付结果，保留原始编号。']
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
  const registry=require('./provider-store.cjs').read();
  const current=host.summary(channel),unavailable={},enabled=[],disabled=[];
  const connections={gpt:'codex-cli',agy:'agy-cli',claude:channel==='agy'?'agy-cli':'claude-code',dsh:'deepseek-api'};
  for(const id of Object.keys(roles)){
    if(current.excluded[id])continue;
    if(!registry.builtins||!prefs.allowed(profile.settings,id)||!pool.some(n=>prefs.ids[n]===id)){disabled.push(id);continue;}
    if(!available(id,channel))unavailable[id]=id==='dsh'?'未配密钥或已开启调试 / Missing key or debug mode enabled':'未找到所选程序 / Selected CLI not found';
    else enabled.push(id);
  }
  return require('./providers.cjs').decorate({...current,unavailable,enabled,disabled,settings:profile.settings,setup,offerGuide:profile.assignment.offerGuide,
    efficiencyMode:profile.assignment.efficiency,connections,loginChecked:false},registry);
}
function roster(profile=assignments.profile()){
  const {channel}=profile.assignment;
  const {host:id,platform:label,enabled,providerRoster}=status(profile);
  const out=[{id,label,host:true}];
  for(const member of enabled){
    if(require('./provider-list.cjs').known(member))continue;
    const [base,role]=roles[member];
    const label=member==='claude'&&channel==='claude-code'?'Claude (Claude Code CLI)':base;
    out.push({id:member,label,role,enabled:true,available:()=>available(member,channel),ask:(message,opts)=>{
      host.guard(member,channel);
      if(profile.version!==assignments.profile().version||
        (providerRoster?.revision??'initial')!==require('./provider-store.cjs').read().revision)throw Error('Settings changed');
      return adapter(member,channel)[member==='claude'?'askClaude':'ask'](message,opts);
    }});
  }
  return out;
}
function quotaReaders(){
  const {quotaSources,agySeconds}=prefs.current().settings;
  if(!quotaSources.length||!require('./provider-store.cjs').read().builtins)return [];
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
  require('./providers.cjs').check(plan);
  for(const id of plan.selected)if(!require('./provider-list.cjs').known(id))host.guard(id,profile.assignment.channel);
  if(!plan.selected.length){
    const publicMessage='没有可用顾问。可独立完成或检查预览。 / No advisors available. Continue with the host or review the plan.';
    throw Object.assign(Error(publicMessage),{publicMessage});
  }
}
module.exports={roster,status,quotaReaders,validate};
