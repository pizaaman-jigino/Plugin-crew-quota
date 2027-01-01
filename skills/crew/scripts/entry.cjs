'use strict';
const host=require('./host.cjs');
const {createHash}=require('node:crypto');
function missing(publicMessage){throw Object.assign(Error(publicMessage),{publicMessage});}
function describe(input,plan,previous){
  const current=require('./roster.cjs').status();
  const charges=(plan.metered?plan.dsh?.requests??1:0)+(plan.participants?.paid.length||0);
  const calls=require('./efficiency.cjs').counts(plan,input);
  const result={...plan,...current,calls,paidRequests:charges,metered:charges>0};
  if(plan.participants){
    if(plan.participants.missingLocal.length)calls.held='confirm-local-providers';
    if(plan.participants.missing.length)calls.held='confirm-paid-providers';
    if(require('./providers.cjs').cap(plan,current.settings))calls.held='paid-limit';
    if(['paid-limit','confirm-paid-providers','confirm-local-providers'].includes(calls.held))return result;
  }
  if(plan.learning?.hold?.length){
    calls.held??='capacity-empty';
    return result;
  }
  // Bind only stable actions. A timestamp or a minor score change is not
  // a new assignment, but a different recipient or handoff instruction is.
  const routing=plan.learning?.version===3?{version:3,prior:plan.learning.prior,
    chosen:plan.learning.chosen,handoff:plan.learning.handoff}:undefined;
  let session;
  try{session=host.thread();}catch{}
  if(plan.selected.length&&session){
    const scope=require('./project.cjs').projectKey(process.cwd());
    const stable=v=>Array.isArray(v)?v.map(stable):v&&typeof v==='object'?
      Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])])):v;
    result.preview=createHash('sha256').update(JSON.stringify(stable({scope,session,input,
      host:current.host,family:current.family,settings:plan.settingsVersion,modelChoice:plan.modelChoice,gemini:plan.gemini,charges,selected:plan.selected,effort:plan.effort,
      domain:plan.domain,work:plan.work?.approval,batchOwner:plan.batchOwner,workload:plan.workload,
      routing,material:plan.dsh?.material,reviewMode:plan.dsh?.reviewMode,calls,roles:plan.duties}))).digest('hex');
    if(plan.participants)result.preview=require('./provider-route.cjs').bind(result.preview,plan,previous);
  }
  return result;
}
function authorize(input,plan,preview){
  require('./roster.cjs').validate(plan);
  if(plan.metered&&input.allowPaid!==true)missing('未获按量授权，未发送。 / Paid request blocked. Approval required.');
  const active=describe(input,plan,preview);
  if(active.calls.held==='confirm-local-providers')missing('未确认本轮使用哪些本机模型，没有发送。');
  if(active.calls.held==='confirm-paid-providers')missing('本次按量助手未逐位确认，没有发送。');
  if(active.calls.held==='paid-limit')missing('本次按量调用会超过已选上限，没有发送。');
  if(plan.learning?.hold?.length)missing('上次查询显示所需成员的额度已用完或账号不可用。请刷新额度并重新预览，本次没有发送。');
  if(!preview||preview!==active.preview)missing('预览缺失或分工有变，请重新预览。 / Missing or changed plan. Preview again.');
  if(plan.setupPending)missing('请先选择分工、这次点名或跳过。 / Set roles, choose advisors for this task, or skip. Nothing sent.');
  if(plan.claudeCode&&input.allowClaudeCode!==true)missing('请先确认本次使用本机 Claude Code 和相应额度。 / Confirm use of your local Claude Code account for this task. Nothing sent.');
  if(plan.participants)require('./provider-route.cjs').consume(plan,preview);
  return active;
}
function cli(){
  const [flag,...opts]=process.argv.slice(2);
  host.init([flag,...opts]);
  if(flag==='--session-id')return host.begin();
  if(flag==='--verify-agy')return require('./agy-session.cjs').verify();
  if(flag==='--portable'||flag==='--portable-pipe'){
    host.thread();
    return require('./portable.cjs').cli(flag==='--portable-pipe');
  }
  if(flag==='--relay-pipe'){
    host.thread();
    return require('./relay-bridge.cjs').cli();
  }
  if(flag==='--relay'){
    host.thread();
    return require('./relay.cjs').cli();
  }
  if(flag==='--providers'){
    host.thread();
    return require('./preferences.cjs').cli(false,require('./providers.cjs').command);
  }
  if(flag==='--assignments'){
    host.thread();
    return require('./preferences.cjs').cli(false,require('./assignments.cjs').command);
  }
  if(flag==='--settings'){
    host.thread();
    return require('./preferences.cjs').cli();
  }
  if(flag==='--check'){
    const profile=require('./assignments.cjs').profile();
    return {...require('./roster.cjs').status(profile),geminiMode:profile.assignment.geminiMode};
  }
  if(['on','off','status'].includes(flag))return {active:require('./mode.cjs').mode(flag),...host.summary()};
  if(!['--local','--plan','--active','--review'].includes(flag))missing('请使用已安装的 Crew。 / Use the installed Crew skill.');
  if(flag!=='--plan')host.thread();
  return require('./crew.cjs').main(flag);
}
if(require.main===module)Promise.resolve().then(cli).then(x=>{if(x!==undefined)console.log(JSON.stringify(x));}).catch(err=>{
  console.error(err.publicMessage||'请检查会话、权限和输入，勿自动重发。 / Check the session, permissions and input. Do not resend automatically.');process.exitCode=1;
});
module.exports={describe,authorize,cli};
