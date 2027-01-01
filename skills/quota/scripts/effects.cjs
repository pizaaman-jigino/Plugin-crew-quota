'use strict';
// Optional, local-only, aggregate report. Do not consult subscriptions or
// select task titles, advisor prose, saved habits, project notes or test paths.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {DatabaseSync}=require('node:sqlite');
const {projectKey}=require('../../crew/scripts/project.cjs');
const {domains}=require('../../crew/scripts/preferences.cjs');
const {need,digest}=require('../../crew/scripts/local-data.cjs');
const {snapshot,members,idPattern}=require('../../crew/scripts/effects.cjs');
const percent=(a,n)=>n?Math.round(a*1000/n)/10:null;
function tally(all,id){
  let rounds=0,points=0,reviewed=0,awaitingResult=0,correctionKnown=0;
  const n={adopted:0,declined:0,effective:0,mixed:0,ineffective:0,keyFix:0};
  for(const r of all){
    if(!r.counts[id])continue;
    rounds++;points+=r.counts[id];
    for(const item of r.items){
      if(!item.point.startsWith(id+'.'))continue;
      reviewed++;
      if(item.adopted===true){n.adopted++;if(item.outcome===null)awaitingResult++;}
      else if(item.adopted===false)n.declined++;
      if(item.outcome!==null)n[item.outcome]++;
      if(item.keyFix!==null)correctionKnown++;
      if(item.keyFix)n.keyFix++;
    }
  }
  const evaluated=n.effective+n.mixed+n.ineffective;
  const adoptionKnown=n.adopted+n.declined;
  return {rounds,points,reviewed,unreviewed:points-reviewed,adoptionKnown,correctionKnown,
    adopted:adoptionKnown?n.adopted:null,declined:adoptionKnown?n.declined:null,awaitingResult:adoptionKnown?awaitingResult:null,
    evaluated,effective:evaluated?n.effective:null,mixed:evaluated?n.mixed:null,
    ineffective:evaluated?n.ineffective:null,keyFix:correctionKnown?n.keyFix:null,
    adoptionPercent:percent(n.adopted,adoptionKnown),effectivePercent:percent(n.effective,evaluated)};
}
function local(p,isDir){
  const st=fs.lstatSync(p);
  need(!st.isSymbolicLink()&&(isDir?st.isDirectory():st.isFile()&&st.nlink===1)&&fs.realpathSync.native(p)===p);
}
function collect(dir,thread){
  local(dir,true);
  const file=path.join(dir,'project.sqlite');
  local(file,false);
  for(const s of ['-wal','-shm','-journal'])if(fs.lstatSync(file+s,{throwIfNoEntry:false}))local(file+s,false);
  const db=new DatabaseSync(file,{readOnly:true,timeout:1500,allowExtension:false});
  const rows=[],bad=new Set(),ineligible=new Set();
  let unmapped=0,skipped=0;
  try{
    db.exec('PRAGMA query_only=ON; PRAGMA trusted_schema=OFF; BEGIN');
    const table=name=>db.prepare("SELECT type FROM sqlite_master WHERE name=?").get(name)?.type;
    if(table('runs')!=='table')throw Error();
    const has=table('crew_point_feedback');
    if(has&&has!=='table')throw Error();
    const filter=thread?"json_extract(data,'$.owner.thread')=? AND json_extract(data,'$.owner.host')='codex'":'';
    const params=thread?[thread]:[];
    const ratings='SELECT run FROM crew_point_feedback'+(thread?' WHERE run IN (SELECT id FROM runs WHERE '+filter+')':'');
    const rated=new Set(has?db.prepare(ratings).all(...params).map(x=>x.run):[]);
    const records=db.prepare("SELECT id,json_extract(data,'$.run') run,json_extract(data,'$.stage') stage,"+
      "json_extract(data,'$.owner.host') host,json_extract(data,'$.lastTransfer') lastTransfer,"+
      "json_extract(data,'$.busy') busy,json_extract(data,'$.dispatch.domain') domain,"+
      "json_extract(data,'$.advisors') advisors,json_extract(data,'$.dispatch.points') points,"+
      "json_extract(data,'$.comparison') comparison FROM runs WHERE "+(thread?filter+' AND ':'')+
      "json_type(data,'$.dispatch.points')='object'");
    for(const row of records.iterate(...params)){
      try{
        const {id,run,stage,host,lastTransfer,busy,domain}=row;
        need(id===run&&idPattern.test(id));
        if(!['verified','done'].includes(stage)||!row.comparison||lastTransfer){
          ineligible.add(id);
          if(rated.has(id))bad.add(id);
          else if(!row.comparison)unmapped++;else skipped++;
          continue;
        }
        const r={run,stage,owner:{host},lastTransfer,busy,advisors:JSON.parse(row.advisors),
          comparison:JSON.parse(row.comparison),dispatch:{points:JSON.parse(row.points)}};
        need(domains.includes(domain));
        const {basis,allowed,receipts,old}=snapshot(r,db);
        const counts=Object.fromEntries(members.map(id=>[id,[...allowed].filter(x=>x.startsWith(id+'.')).length]));
        const hash=digest([basis,receipts,domain,old.items]);
        rows.push({run,hash,counts,domain,items:old.items});
        rated.delete(id);
      }catch{bad.add(row.id);}
    }
    for(const id of rated)bad.add(id);
    return {rows,bad,ineligible,unmapped,skipped};
  }finally{db.close();}
}
function report({root=process.cwd(),storage=path.join(fs.realpathSync.native(os.homedir()),'.crew-quota','state'),projectOnly=true,domain,thread}={}){
  need(typeof projectOnly==='boolean'&&(domain===undefined||domains.includes(domain)));
  need(thread===undefined||projectOnly&&typeof thread==='string'&&/^[a-f0-9]{64}$/.test(thread));
  const current=projectKey(root),dir=path.resolve(storage,'v1');
  const covered={unreadable:0,invalid:0,duplicates:0,conflicts:0,unmapped:0,skipped:0,partial:false};
  const seen=new Map(),invalid=new Set(),conflicts=new Set(),skippedCopies=new Set();
  if(fs.lstatSync(dir,{throwIfNoEntry:false})){
    local(dir,true);
    const keys=projectOnly?[current]:fs.readdirSync(dir);
    for(const key of keys){
      if(!/^[a-f0-9]{64}$/.test(key))continue;
      try{
        const p=path.join(dir,key);
        if(projectOnly&&!fs.lstatSync(p,{throwIfNoEntry:false}))continue;
        const {rows,bad,ineligible,unmapped,skipped}=collect(p,thread);
        covered.unmapped+=unmapped;covered.skipped+=skipped;
        for(const id of bad)invalid.add(id);
        for(const id of ineligible)skippedCopies.add(id);
        for(const r of rows){
          const prior=seen.get(r.run);
          if(!prior)seen.set(r.run,r);
          else if(r.hash===prior.hash)covered.duplicates++;
          else conflicts.add(r.run);
        }
      }catch{covered.unreadable++;}
    }
  }
  // Resolve copied histories before domain filtering, including disagreement
  // about a suggestion's category or outcome. Never silently double-count.
  for(const id of invalid)seen.delete(id);
  for(const id of skippedCopies)if(seen.has(id))conflicts.add(id);
  for(const id of conflicts)seen.delete(id);
  covered.invalid=invalid.size;covered.conflicts=conflicts.size;
  covered.partial=!!(covered.invalid||covered.conflicts||covered.unreadable);
  const valid=[...seen.values()].filter(r=>!domain||r.domain===domain);
  return {scope:thread?'current-thread':projectOnly?'current-project':'local-crew',period:'all-time',domain:domain||'all',
    kind:'confirmed-point-feedback',rounds:valid.length,coverage:covered,
    members:Object.fromEntries(members.filter(id=>!require('../../crew/scripts/provider-list.cjs').known(id)||valid.some(row=>row.counts[id])).map(id=>[id,tally(valid,id)]))};
}
function cli(args){
  const options=[...args];
  const scope=['--all','--project','--thread'].includes(options[0])?options.shift():'--thread';
  need(!options.length||options.length===2&&options[0]==='--domain'&&domains.includes(options[1]),
    '请指定当前对话、当前项目或本机汇总，可附标准任务类别。');
  const host=require('../../crew/scripts/host.cjs');
  host.init(['--effects']);
  need(host.summary().host==='codex','请在 Codex 中查询建议效果。');
  const owner=require('../../crew/scripts/steps.cjs').caller();
  return report({projectOnly:scope!=='--all',domain:options[1],thread:scope==='--thread'?owner:undefined});
}
module.exports={report,cli};
