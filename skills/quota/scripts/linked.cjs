'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {split}=require('../../crew/scripts/agy-model.cjs');
const id=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const valid=n=>Number.isSafeInteger(n)&&n>=0;
const table=(db,name)=>!!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name);
// Bound a single receipt read by what the 60,000-character CLI can carry:
// at least four characters per JSON batch ("x",), other advisors and one review.
// This is a defensive read limit, never a permission to make or repeat a call.
const maxBatches=60000/4,maxSlots=maxBatches+4;
const slot=name=>typeof name==='string'&&(require('../../crew/scripts/provider-list.cjs').known(name)||/^(?:dsh(?:\.review)?|claude|agy|gpt)$/.test(name)||
  /^dsh\.(?:[2-9]|[1-9]\d+)$/.test(name)&&Number(name.slice(4))<=maxBatches);
const fields='run,agent,started,ended,status,input,output,cached,model';
function exact(db,run){
  if(!id.test(run)||!table(db,'advisor_counts'))throw Error('unknown source');
  const rows=db.prepare('SELECT '+fields+' FROM advisor_counts WHERE run=? LIMIT ?').all(run,maxSlots+1);
  if(table(db,'advisor_reservations')){
    const reserved=db.prepare('SELECT run,agent,started FROM advisor_reservations WHERE run=? LIMIT ?').all(run,maxSlots+1);
    if(reserved.length>maxSlots)throw Error('invalid reservation count');
    const started=new Map(rows.map(x=>[x.agent,x.started]));
    for(const r of reserved){
      if(started.get(r.agent)!==r.started)rows.push({...r,status:'unknown'});
    }
  }
  if(rows.length>maxSlots||new Set(rows.map(x=>x.agent)).size!==rows.length||rows.some(x=>!valid(x.started)||!slot(x.agent)||
     !['ok','failed','pending','unknown','cancelled','unavailable','truncated'].includes(x.status)))throw Error('invalid receipt');
  return rows;
}
// The single alternate origin is the user's own earlier Crew installation.
// Read only bookmarked run IDs in a matching project, never its messages.
function source(key,withCounters,fn){
  if(!/^[a-f0-9]{64}$/.test(key))throw Error('invalid project');
  let folder=fs.realpathSync.native(os.homedir());
  const canonical=p=>process.platform==='win32'?p.toLowerCase():p;
  for(const part of ['.agents','crew-state','v1',key]){
    folder=path.join(folder,part);
    const st=fs.lstatSync(folder);
    if(!st.isDirectory()||st.isSymbolicLink()||canonical(fs.realpathSync.native(folder))!==canonical(folder))throw Error('invalid source');
  }
  return withCounters(folder,fn);
}
function one(db,key,run,origin,withCounters){
  if(origin==='crew')return exact(db,run);
  if(origin!=='personal')throw Error('invalid origin');
  return source(key,withCounters,d=>exact(d,run));
}
function collect({db,key,withCounters,rows,since,now,selected,selectedId,run,merge}){
  if(!table(db,'advisor_links'))return;
  // Avoid reading unrelated profiles or prior projects when no associations exist.
  const links=db.prepare('SELECT parent,child,origin,first_at,last_at,slots,claimed FROM advisor_links WHERE first_at<=? ORDER BY last_at DESC').all(now);
  if(!links.length)return;
  const roots=new Map();
  for(const x of links){
    if(!id.test(x.parent)||!id.test(x.child)||x.child===x.parent||!['crew','personal'].includes(x.origin)||
       !valid(x.slots)||!x.slots||x.slots>maxSlots||!valid(x.first_at)||roots.has(x.child)&&roots.get(x.child)!==x.parent)throw Error('broken task link');
    const claims=JSON.parse(x.claimed);
    if(!Array.isArray(claims)||claims.length!==x.slots||claims.some(c=>!Array.isArray(c)||c.length!==2||!slot(c[0])||!valid(c[1]))||
      new Map(claims).size!==claims.length||Math.min(...claims.map(c=>c[1]))!==x.first_at||Math.max(...claims.map(c=>c[1]))!==x.last_at)throw Error('invalid link scope');
    x.claims=claims;
    roots.set(x.child,x.parent);
  }
  if(links.some(l=>roots.has(l.parent)))throw Error('nested task link');
  let group=selectedId;
  if(selected&&!run){
    const ownLatest=rows.filter(r=>r.run===selectedId).reduce((n,r)=>Math.max(r.started,n),-1);
    if(links[0].last_at>ownLatest)group=links[0].parent;
    else if(roots.has(selectedId))group=roots.get(selectedId);
  }
  const grouped=links.filter(x=>x.parent===group);
  const keys=new Set([group,...grouped.map(x=>x.child)]);
  const stats={missing:0,missingToday:0,missingWeek:0,missingSelected:0,duplicates:0,conflicts:0,future:0};
  const all=new Map(),personal=new Map(),local=new Set();
  for(const row of rows){all.set(row.run+'/'+row.agent,row);local.add(row.run);}
  const missing=(item,start,n=1)=>{
    stats.missing+=n;
    if(start>=since.week)stats.missingWeek+=n;
    if(start>=since.today)stats.missingToday+=n;
    if(keys.has(item.child))stats.missingSelected+=n;
  };
  function add(item,record){
    // A link is a frozen set of numeric slots. Never import a later unapproved
    // turn. A changed time or missing source leaves a gap on the original day.
    const byName=new Map(record.map(r=>[r.agent,r]));
    for(const [name,time] of item.claims){
      if(time>now){stats.future++;continue;}
      const row=byName.get(name);
      if(!row||row.started!==time){missing(item,time);continue;}
      if(item.origin==='personal')merge(all,row,stats);
      else if(!all.has(row.run+'/'+row.agent))all.set(row.run+'/'+row.agent,row);
    }
  }
  const remote=[];
  for(const link of links){
    if(link.last_at<since.week&&!keys.has(link.child)&&!local.has(link.child))continue;
    if(link.origin==='personal')remote.push(link);
    const entries=exact(db,link.child);
    for(const r of entries)if(r.started<=now&&!all.has(r.run+'/'+r.agent))all.set(r.run+'/'+r.agent,r);
    local.add(link.child);
    if(link.origin==='crew')add(link,entries);
  }
  if(grouped.length&&group&&!local.has(group)){
    for(const r of exact(db,group))if(r.started<=now)all.set(r.run+'/'+r.agent,r);
  }
  if(remote.length){
    try{source(key,withCounters,other=>{
      for(const link of remote){try{personal.set(link.child,exact(other,link.child))}catch{}}
    });}catch{personal.clear();}
    for(const item of remote)add(item,personal.get(item.child)||[]);
  }
  const merged=Array.from(all.values());
  return {rows:merged,selectedId:group,batch:group?merged.filter(x=>keys.has(x.run)):[],linked:grouped.length?new Set(grouped.map(x=>x.child)).size:0,stats};
}
function annotate(db,rows){
  if(!table(db,'advisor_metrics'))return;
  const stmt=db.prepare('SELECT choice,profile,selection,sent,chars,bytes,response,thinking,turns,listed,terminal FROM advisor_metrics WHERE run=? AND agent=?');
  for(const x of rows){
    if(x.conflict||!['agy','claude'].includes(x.agent))continue;
    const r=stmt.get(x.run,x.agent);
    if(!r)continue;
    const confirmed=r.selection==='verified'&&r.choice===x.model&&split(r.choice)?.level;
    const evidence={profile:['short-text','creative'].includes(r.profile)?r.profile:'standard',
      selection:confirmed?'verified':r.selection==='mismatch'?'mismatch':'unknown',sent:r.sent===1};
    if(confirmed){evidence.model=r.choice;evidence.source=r.terminal===1?'result':'cli-init';}
    for(const [k,v] of Object.entries({promptChars:r.chars,promptBytes:r.bytes,responseChars:r.response,turns:r.turns,listedTools:r.listed}))
      if(valid(v))evidence[k]=v;
    if(valid(r.thinking)&&valid(x.output)&&r.thinking<=x.output)evidence.thinking=r.thinking;
    x.metrics=evidence;
  }
}
function metrics(out,entries){
  const list=entries.map(e=>e.metrics).filter(Boolean);
  if(!list.length)return;
  out.execution={verified:list.filter(m=>m.selection==='verified').length,
    mismatch:list.filter(m=>m.selection==='mismatch').length,measured:list.length,
    missing:entries.length-list.length};
  if(entries.length===1)out.execution.detail=list[0];
  const known=list.filter(m=>valid(m.thinking));
  if(known.length)out.execution.thinking=known.reduce((n,m)=>n+m.thinking,0);
  out.execution.missingThinking=entries.length-known.length;
}
module.exports={one,collect,annotate,metrics};
