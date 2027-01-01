'use strict';
// Numeric outcomes only. The original point list, advisor roster and receipts
// have to agree with the revision that was confirmed in this project.
const {snapshot,idPattern}=require('./effects.cjs');
const values=Object.freeze({effective:1,mixed:0.5,ineffective:0});
const DAY=86400000;
function average(items,id){
  let sum=0,n=0;
  for(const item of items){
    if(item.point.startsWith(id+'.')&&Object.hasOwn(values,item.outcome)){
      sum+=values[item.outcome];n++;
    }
  }
  return n?sum/n:null;
}
function read(db,domain,now,policy){
  const table=db.prepare("SELECT type FROM sqlite_master WHERE name='crew_point_feedback'").get();
  if(!table)return {rows:[],partial:false};
  if(table.type!=='table')throw Error('Feedback unavailable');
  // Bound the work per advisor. An unrelated flood of unrated requests cannot
  // displace the last rated comparisons. Never select task text or file data.
  const q=db.prepare("SELECT c.run,c.started,c.ended,c.model,json_extract(r.data,'$.run') id,"+
    "json_extract(r.data,'$.stage') stage,json_extract(r.data,'$.owner.host') host,"+
    "json_extract(r.data,'$.lastTransfer') transfer,json_extract(r.data,'$.busy') busy,"+
    "json_extract(r.data,'$.advisors') advisors,json_extract(r.data,'$.dispatch.points') points,"+
    "json_extract(r.data,'$.comparison') comparison "+
    "FROM advisor_counts c JOIN advisor_reservations a USING(run,agent,started) "+
    "JOIN crew_point_feedback f ON f.run=c.run JOIN runs r ON r.id=c.run "+
    "WHERE c.agent=? AND c.started BETWEEN ? AND ? AND c.ended BETWEEN c.started AND ? "+
    "AND c.status='ok' AND json_valid(r.data) AND json_extract(r.data,'$.dispatch.domain')=? "+
    "AND json_extract(r.data,'$.dispatch.effort')='standard' AND json_extract(r.data,'$.owner.host')='codex' "+
    "AND json_extract(r.data,'$.stage') IN ('done','verified') AND json_type(r.data,'$.work') IS NULL "+
    "AND json_type(r.data,'$.dispatch.workload') IS NULL AND f.items<>'[]' "+
    "ORDER BY c.started DESC,c.rowid DESC LIMIT ?");
  const rows=[],rounds=new Map();
  let partial=false;
  for(const agent of ['agy','claude']){
    for(const x of q.all(agent,now-policy.days*DAY,now,now,domain,policy.limit)){
      if(x.transfer||x.busy)continue;
      try{
        if(x.id!==x.run||!idPattern.test(x.run))throw Error();
        if(!rounds.has(x.run)){
          const r={run:x.run,stage:x.stage,owner:{host:x.host},advisors:JSON.parse(x.advisors),
            comparison:JSON.parse(x.comparison),dispatch:{points:JSON.parse(x.points)}};
          rounds.set(x.run,snapshot(r,db));
        }
        const {receipts,old}=rounds.get(x.run);
        if(!receipts.some(([id,start,end])=>id===agent&&start===x.started&&end===x.ended))continue;
        const value=average(old.items,agent);
        if(value!==null)rows.push({agent,model:x.model,started:x.started,run:x.run,value});
      }catch{partial=true}
    }
  }
  return {rows,partial};
}
function score(rows,id,model,now,policy){
  let weight=0,earned=0;
  const seen=new Set();
  for(const r of rows){
    if(r.agent!==id||r.model!==model||!Number.isSafeInteger(r.started)||r.started<=0||r.started>now||
      r.started<now-DAY*policy.days||!Number.isFinite(r.value)||r.value<0||r.value>1||
      !idPattern.test(r.run)||seen.has(r.run))continue;
    const w=2**(-(now-r.started)/(DAY*policy.halfLife));
    seen.add(r.run);weight+=w;earned+=r.value*w;
    if(seen.size>=policy.limit)break;
  }
  return {id,n:seen.size,weight,score:(2+earned)/(4+weight)};
}
function compare(history,domain,models,now,policy){
  try{
    const result=history(domain).outcomes;
    if(!result||result.partial||!Array.isArray(result.rows))return {status:'unavailable'};
    const pair=['agy','claude'].map(id=>score(result.rows,id,models[id],now,policy));
    const samples=pair.map(({id,n})=>({id,n}));
    if(!pair.every(r=>r.n>=policy.samples&&r.weight>=policy.weight))return {status:'few',samples};
    const delta=pair[0].score-pair[1].score;
    if(Math.abs(delta)<policy.margin)return {status:'close',samples};
    return {status:'clear',better:pair[Number(delta<0)].id,samples};
  }catch{return {status:'unavailable'}}
}
module.exports={average,read,score,compare};
