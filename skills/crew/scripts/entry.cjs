'use strict';
const host=require('./host.cjs');
const {createHash}=require('node:crypto');
function missing(publicMessage){throw Object.assign(Error(publicMessage),{publicMessage});}
function describe(input,plan){
  const current=require('./roster.cjs').status();
  const charges=plan.metered?plan.dsh?.requests??1:0;
  const calls=require('./efficiency.cjs').counts(plan,input);
  const result={...plan,...current,calls,paidRequests:charges};
  let session;
  try{session=host.thread();}catch{}
  if(plan.selected.length&&session){
    const scope=require('./project.cjs').projectKey(process.cwd());
    const stable=v=>Array.isArray(v)?v.map(stable):v&&typeof v==='object'?
      Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])])):v;
    result.preview=createHash('sha256').update(JSON.stringify(stable({scope,session,input,
      host:current.host,family:current.family,settings:plan.settingsVersion,modelChoice:plan.modelChoice,gemini:plan.gemini,charges,selected:plan.selected,effort:plan.effort,
      domain:plan.domain,work:plan.work?.approval,batchOwner:plan.batchOwner,workload:plan.workload,
      material:plan.dsh?.material,reviewMode:plan.dsh?.reviewMode,calls,roles:plan.duties}))).digest('hex');
  }
  return result;
}
function authorize(input,plan,preview){
  require('./roster.cjs').validate(plan);
  if(plan.metered&&input.allowPaid!==true)missing('未获按量授权，未发送。 / Paid request blocked. Approval required.');
  const active=describe(input,plan);
  if(!preview||preview!==active.preview)missing('预览缺失或分工有变，请重新预览。 / Missing or changed plan. Preview again.');
  if(plan.setupPending)missing('请先选择分工、这次点名或跳过。 / Set roles, choose advisors for this task, or skip. Nothing sent.');
  if(plan.claudeCode&&input.allowClaudeCode!==true)missing('请先确认本次使用本机 Claude Code 和相应额度。 / Confirm use of your local Claude Code account for this task. Nothing sent.');
  return active;
}
function cli(){
  const [flag,...opts]=process.argv.slice(2);
  host.init([flag,...opts]);
  if(flag==='--session-id')return host.begin();
  if(flag==='--verify-agy')return require('./agy-session.cjs').verify();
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
if(require.main===module)Promise.resolve().then(cli).then(x=>console.log(JSON.stringify(x))).catch(err=>{
  console.error(err.publicMessage||'请检查会话、权限和输入，勿自动重发。 / Check the session, permissions and input. Do not resend automatically.');process.exitCode=1;
});
module.exports={describe,authorize};
