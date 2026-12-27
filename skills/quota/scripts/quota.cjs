'use strict';
const roster=()=>require('../../crew/scripts/roster.cjs').quotaReaders();
const prefs=require('../../crew/scripts/preferences.cjs');
function local(iso){
  const date=new Date(iso);
  return iso&&Number.isFinite(date.getTime())?date.toLocaleString('zh-CN',{hour12:false}):undefined;
}
async function query(all){
  // Both model groups are already returned in one "agy usage" response.
  const members=roster(all);
  const readers=members.filter(p=>!p.quotaSource||!members.some(q=>q.id===p.quotaSource&&q.quota));
  return Promise.all(readers.map(async p=>{
    const item={id:p.id,name:p.label};
    if(!p.quota)return {...item,status:'暂不可查 / Unavailable'};
    try{
      const data=await p.quota();
      if(p.id==='agy'&&Number.isSafeInteger(data.elapsedMs)&&data.elapsedMs>=0)item.elapsedMs=data.elapsedMs;
      const windows=(data.windows||[]).filter(w=>Number.isFinite(w.remaining)&&w.remaining>=0&&w.remaining<=100)
        .map(w=>({name:w.name,remainingPercent:w.remaining,resetLocal:local(w.reset)}));
      const balances=(data.balances||[]).filter(b=>['CNY','USD'].includes(b.currency)&&/^-?\d+(?:\.\d+)?$/.test(b.amount))
        .map(({currency,amount})=>({currency,amount}));
      if(!windows.length&&!balances.length){
        const reason=p.id==='agy'?require('./subscriptions.cjs').reasonFor(data.issue,data.waitSec):undefined;
        return {...item,status:'暂不可查 / Unavailable',...(reason?{reason}:{})};
      }
      return {...item,status:data.stale?'上次记录 / Last known':data.available===false?'账号不可用 / Account unavailable':'已查到 / Available',
        asOfLocal:local(data.asOf||data.updatedAt),...(windows.length?{windows}:{}),...(balances.length?{balances}:{})};
    }catch{return {...item,status:'暂不可查 / Unavailable'};}
  }));
}
async function main(args){
  if(args.length===1&&args[0]==='--settings'){
    const host=require('../../crew/scripts/host.cjs');
    if(!host.summary().verified)throw Error();
    return prefs.cli(true);
  }
  if(args.length===1&&args[0]==='--summary'){
    const {quotaScope,language,style}=prefs.current().settings;
    return {...require('./usage.cjs').history({projectOnly:quotaScope==='project'}),quotaScope,language,style};
  }
  if(args[0]==='--performance'){
    const options=args.slice(1),projectOnly=options[0]!=='--all';
    if(options[0]==='--all'||options[0]==='--project')options.shift();
    if(options.length>1)throw Error();
    return require('./usage.cjs').history({projectOnly,run:options[0],performance:true});
  }
  if(args[0]==='--usage'){
    const options=args.slice(1),projectOnly=options[0]==='--project';
    if(projectOnly)options.shift();
    if(options.length>1)throw Error();
    return require('./usage.cjs').history({projectOnly,run:options[0]});
  }
  if(args.length!==1)throw Error();
  if(args[0]==='--list')return roster().map(p=>p.memberLabel||p.label);
  if(!require('../../crew/scripts/trigger.cjs').matches(args[0],'quota'))throw Error();
  const {quotaSources,quotaScope,language,style}=prefs.current().settings;
  const members=await query();
  let usage;
  try{usage=require('./usage.cjs').history({projectOnly:quotaScope==='project'});}catch{usage={error:'本机统计暂不可用 / Local usage unavailable'};}
  return {checkedLocal:local(Date.now()),members,usage,quotaSources,quotaScope,language,style};
}
if(require.main===module)main(process.argv.slice(2)).then(x=>console.log(JSON.stringify(x))).catch(err=>{
  console.error(err.publicMessage||'未能完成额度查询。 / Quota check failed.');process.exitCode=1;
});
module.exports={query};
