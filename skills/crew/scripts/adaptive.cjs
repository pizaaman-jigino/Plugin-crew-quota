'use strict';
// Advice quality is local to the current project, subject area and model.
// No raw user task or draft is returned by these queries.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {DatabaseSync}=require('node:sqlite');
const DAY=86400000;
const policy=Object.freeze({days:180,halfLife:45,samples:5,weight:3,margin:0.15,limit:80});
function byDomain(db,domain,now=Date.now()){
  const sql="SELECT c.agent,c.model,c.started,c.status,c.input,c.output,c.cached,f.adopted,f.key_fix AS fix,"+
    "json_extract(r.data,'$.dispatch.effort') AS effort,json_extract(r.data,'$.dispatch.workload') AS workload,"+
    "json_extract(r.data,'$.dispatch.dsh.reasoning') AS reasoning,json_type(r.data,'$.work') IS NOT NULL AS work,"+
    "json_extract(r.data,'$.advisors.'||c.agent) AS final,"+
    "json_extract(r.data,'$.work.invalid.'||c.agent) AS invalid,"+
    "json_extract(r.data,'$.work.quality.'||c.agent) AS quality "+
    "FROM advisor_counts c JOIN advisor_reservations a USING(run,agent,started) "+
    "JOIN runs r ON r.id=c.run LEFT JOIN advisor_feedback f ON f.run=c.run AND f.agent=c.agent "+
    "WHERE c.agent=? AND c.started BETWEEN ? AND ? AND c.ended BETWEEN c.started AND ? "+
    "AND json_valid(r.data) AND (json_extract(r.data,'$.stage') IN ('done','verified') "+
    "OR (c.status='failed' AND json_extract(r.data,'$.work.invalid.'||c.agent)=1)) "+
    "AND json_extract(r.data,'$.dispatch.domain')=? "+
    "ORDER BY c.started DESC,c.rowid DESC LIMIT ?";
  const query=db.prepare(sql);
  const rows=['agy','claude','gpt','dsh'].flatMap(agent=>query.all(agent,now-policy.days*DAY,now,now,domain,policy.limit));
  // Keep the estimator's original row contract and do not serialize run IDs.
  let outcomes;
  try{outcomes=require('./outcome-history.cjs').read(db,domain,now,policy)}
  catch{outcomes={partial:true,rows:[]}}
  Object.defineProperty(rows,'outcomes',{value:outcomes});
  return rows;
}
function read(root,storage,domain){
  const base=storage||path.join(fs.realpathSync.native(os.homedir()),'.crew-quota','state');
  const key=require('./project.cjs').projectKey(root);
  const file=path.resolve(base,'v1',key,'project.sqlite');
  let here=path.parse(file).root;
  for(const part of file.slice(here.length).split(path.sep)){
    here=path.join(here,part);
    const s=fs.lstatSync(here,{throwIfNoEntry:false});
    if(!s)return Object.defineProperty([],'outcomes',{value:{rows:[],partial:false}});
    if(s.isSymbolicLink()||(here===file?(!s.isFile()||s.nlink!==1):!s.isDirectory()))throw Error('unsafe path');
  }
  for(const suffix of ['-wal','-shm','-journal']){
    const s=fs.lstatSync(file+suffix,{throwIfNoEntry:false});
    if(s&&(s.isSymbolicLink()||!s.isFile()||s.nlink!==1))throw Error('unsafe sidecar');
  }
  const db=new DatabaseSync(file,{readOnly:true,timeout:700});
  try{
    db.exec('PRAGMA trusted_schema=OFF; PRAGMA query_only=ON;');
    return byDomain(db,domain);
  }finally{db.close()}
}
function score(rows,id,model,now){
  let known=0,accepted=0,fixes=0,skipped=0,weight=0,earned=0,measured=0,passed=0;
  for(const r of rows){
    if(r.agent!==id||r.model!==model||!Number.isSafeInteger(r.started)||
      r.started>now||r.started<now-DAY*policy.days)continue;
    // An objective invalid answer is distinct from a provider outage. Never
    // silently turn missing ratings, unknown bills or cancellations into zeroes.
    const rated=r.status==='ok'&&r.final==='ok'&&[0,1].includes(r.adopted)&&[0,1].includes(r.fix)&&r.fix<=r.adopted;
    const invalid=r.invalid===1&&r.status==='failed'&&r.final==='failed';
    const tested=r.status==='ok'&&r.final==='ok'&&[0,1].includes(r.quality);
    if(!rated&&!invalid&&!tested){skipped++;continue;}
    const w=2**(-(now-r.started)/(DAY*policy.halfLife));
    known++;weight+=w;
    if(tested||invalid)measured++;
    if(tested&&r.quality)passed++;
    if(tested?r.quality:rated&&r.adopted)earned+=w;
    if(rated&&r.adopted){accepted++;if(r.fix)fixes++;}
  }
  return {id,known,accepted,fixes,skipped,measured,passed,weight,score:(2+earned)/(4+weight)};
}
function adapt(plan,input,providers,load,models,now=Date.now()){
  const pinned=input.work&&Array.isArray(input.work.files)&&input.work.files.some(f=>f?.owner!==undefined||f?.reviewer!==undefined);
  const automatic=input.adaptive!==false&&!input.members&&!pinned&&input.route!=='all'&&
    !plan.workload&&plan.effort!=='deep'&&['specialist','pair','check','subscription-only','work'].includes(plan.reason);
  if(!automatic)return plan;
  const pool=providers.filter(p=>!p.host&&['agy','claude'].includes(p.id)).map(p=>p.id);
  const prior=plan.selected.filter(id=>pool.includes(id));
  // A local preference can only exchange equivalent subscription slots. Never
  // add an advisor, drop the required checker or introduce a paid request.
  if(prior.length!==1||pool.length!==2)return plan;
  const current=prior[0],other=pool.find(id=>id!==current);
  let scores;
  try{
    const rows=load(plan.domain);
    const versions=models(plan.effort);
    scores=[current,other].map(id=>score(rows,id,versions[id],now));
  }catch{
    return {...plan,learning:{reason:'history-unavailable',prior:current,chosen:current}};
  }
  const strong=scores.every(r=>r.known>=policy.samples&&r.weight>=policy.weight);
  const change=strong&&scores[1].score-scores[0].score>=policy.margin;
  const learning={reason:!strong?'few-samples':change?'stronger-history':'specialty-retained',
    prior:current,chosen:change?other:current,
    samples:scores.map(({id,known,accepted,fixes,skipped,measured,passed,score})=>
      ({id,known,accepted,fixes,skipped,measured,passed,score:Math.round(score*1000)/1000}))};
  if(!change)return {...plan,learning};
  const wanted=plan.selected.map(id=>id===current?other:id);
  const ids=providers.filter(p=>!p.host).map(p=>p.id);
  return {...plan,selected:ids.filter(id=>wanted.includes(id)),skipped:ids.filter(id=>!wanted.includes(id)),learning};
}
module.exports={read,byDomain,adapt,score,policy};
