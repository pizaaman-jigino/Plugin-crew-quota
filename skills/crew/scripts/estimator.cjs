'use strict';
// An optional reference for the first request, never a quote or a reason to change the plan.
const minimum=3,limit=20;
function models(plan){
  const result=new Map();
  for(const id of plan.selected){
    if(id==='gpt')result.set(id,'codex-default');
    if(id==='agy')result.set(id,require('./agy.cjs').modelFor(plan.gemini?.effort??plan.effort,plan.shortText));
    if(id==='claude')result.set(id,plan.claudeCode?'claude-code-default':require('./agy.cjs').claudeModelFor(plan.effort));
    if(id==='dsh')result.set(id,'deepseek-flash');
    const configured=plan.participants?.members.find(m=>m.id===id);
    if(configured)result.set(id,configured.model);
  }
  return result;
}
function reference(plan,history){
  if(!history||!plan.selected.length||plan.duties?.needsChoice||plan.setupPending||plan.work||plan.workload)return;
  const byAdvisor={};
  try{
    const rows=history(plan.domain);
    for(const [id,model] of models(plan)){
      const sample=[];
      const samples=require('./provider-list.cjs').known(id)?
        require('./provider-store.cjs').recent(process.cwd(),plan,id,model):rows;
      for(const r of samples){
        if(r.agent!==id||r.model!==model||r.effort!==plan.effort||r.work||r.workload||
          r.status!=='ok'||r.final!=='ok'||id==='dsh'&&r.reasoning!==plan.dsh?.reasoning)continue;
        if(![r.input,r.output,r.input+r.output].every(n=>Number.isSafeInteger(n)&&n>=0)||
          (r.cached!==null&&r.cached!==undefined&&(!Number.isSafeInteger(r.cached)||r.cached<0||r.cached>r.input)))continue;
        sample.push(r.input+r.output);
        if(sample.length===limit)break;
      }
      sample.sort((a,b)=>a-b);
      const n=sample.length;
      byAdvisor[id]={samples:n,medianTokens:n<minimum?null:
        Math.round(sample[(n-1)>>1]/2+sample[n>>1]/2)};
    }
    return {basis:'project-first-request',minimum,byAdvisor};
  }catch{return {basis:'unavailable'};}
}
module.exports={models,reference};
