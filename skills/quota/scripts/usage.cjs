'use strict';
// Read counters and anonymous dispatch IDs only. No project text or account calls.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {DatabaseSync}=require('node:sqlite');
const linked=require('./linked.cjs');
const {projectKey}=require('../../crew/scripts/project.cjs');
const {contributionStats}=require('../../crew/scripts/contributions.cjs');
const {memberFor}=require('../../crew/scripts/dsh-work.cjs');
const idPattern=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const valid=n=>Number.isSafeInteger(n)&&n>=0;
const list=require('../../crew/scripts/provider-list.cjs');
const agents=['agy','claude','gpt','dsh',...list.ids];
const states=['ok','pending','unknown','unavailable','failed','cancelled','truncated'];
const pricing={currency:'CNY',model:'deepseek-flash',asOf:'2026-12-26',
  source:'https://api-docs.deepseek.com/zh-cn/quick_start/pricing/',actualBill:false};
function boundaries(now){
  const today=new Date(now);
  today.setHours(0,0,0,0);
  const week=new Date(today);
  week.setDate(week.getDate()-(week.getDay()+6)%7);
  return {today:+today,week:+week};
}
// Weekday peak intervals are in UTC. Public holidays may be off-peak, so
// without a holiday calendar retain both possible rates for those intervals.
function mayPeak(start,end){
  if(!valid(end)||end<start||end-start>86400000)return true;
  const first=start-start%86400000;
  for(let day=first;day<=end;day+=86400000){
    if([0,6].includes(new Date(day).getUTCDay()))continue;
    for(const [a,b] of [[1,4],[6,10]])
      if(end>=day+a*3600000&&start<day+b*3600000)return true;
  }
  return false;
}
function totals(rows,partial=false,performance=false){
  const results={};
  for(const id of agents){
    const entries=rows.filter(r=>memberFor(r.agent)===id);
    if(!entries.length)continue;
    let input=0,output=0,cached=0,reported=0,noCacheBreakdown=0,unpriced=0;
    let low=0n,high=0n;
    const statuses={};
    for(const r of entries){
      statuses[r.status]=(statuses[r.status]||0)+1;
      if(['unavailable','pending','unknown'].includes(r.status))continue;
      if(!valid(r.input)||!valid(r.output)||!valid(r.input+r.output)||
         r.cached!=null&&(!valid(r.cached)||r.cached>r.input))continue;
      reported++;
      input+=r.input;output+=r.output;
      if(!valid(input+output))throw Error('invalid aggregate');
      if(r.cached==null)noCacheBreakdown++;
      else cached+=r.cached;
      if(id!=='dsh')continue;
      if(r.model!==pricing.model){unpriced++;continue;}
      // Hundredths of CNY per million tokens, including cached input once.
      const cost=hit=>2n*BigInt(hit)+100n*BigInt(r.input-hit)+400n*BigInt(r.output);
      low+=cost(r.cached??r.input);
      high+=cost(r.cached??0)*(mayPeak(r.started,r.ended)?2n:1n);
    }
    const unknown=entries.length-reported-(statuses.unavailable||0);
    const m=results[id]={records:entries.length,statuses,reported,unknown};
    if(id==='claude'){
      // The same advisor can move between AGY and Claude Code. Use the receipt,
      // never the current channel preference, and don't add these subtotals twice.
      m.channels={};
      for(const row of entries){
        const key=row.model==='claude-code-default'?'claude-code':
          /^claude-(?:sonnet|opus)-/.test(row.model)?'agy-cli':'unknown';
        const part=m.channels[key]??={records:0,reported:0};
        part.records++;
        if(!['pending','unavailable','unknown'].includes(row.status)&&valid(row.input)&&valid(row.output)&&
          valid(row.input+row.output)&&(row.cached==null||valid(row.cached)&&row.cached<=row.input)){
          part.reported++;part.tokens=(part.tokens||0)+row.input+row.output;
        }
      }
    }
    linked.metrics(m,entries);
    if(performance){
      // Billing and duration count requests. Score adoption once per assignment,
      // never counting an extra batch or the final check as an unrated advisor.
      m.performance=contributionStats(entries.filter(r=>r.agent===id));
      if(m.performance.delivered!==entries.filter(r=>r.status==='ok').length){
        const allCalls=contributionStats(entries);
        m.performance.extraDelivered=allCalls.delivered-m.performance.delivered;
        m.performance.elapsedMs=allCalls.elapsedMs;
      }
      m.billing=list.known(id)?(list.local(id)?'local':'unknown'):id!=='dsh'?'subscription':reported>unpriced?'estimated':'unknown';
    }
    if(list.known(id)){
      m.billing=list.local(id)?'local':'unknown';
      m.balance=null;
      if(list.paid(id))unpriced=reported;
      // Never group missing usage under zero tokens. Bound the model labels
      // taken from imported local receipts and do not trust arbitrary fields.
      const counts=new Map();
      for(const row of entries){
        const model=list.validModel(id,row.model)?row.model:'unknown';
        counts.set(model,(counts.get(model)||0)+1);
      }
      m.models=[...counts].map(([model,records])=>({model,records}));
    }
    if(unpriced)m.unpriced=unpriced;
    if(reported){
      m.input=input;m.output=output;m.tokens=input+output;
      m.cachedKnown=cached;m.missingCacheBreakdowns=noCacheBreakdown;
    }
    if(id==='dsh'&&reported>unpriced){
      const amount=n=>String(n/100000000n)+'.'+String(n%100000000n).padStart(8,'0');
      m.estimatedCny={min:amount(low),max:amount(high),partial:partial||unknown>0||unpriced>0};
    }
  }
  return results;
}
function samePath(p){
  const real=fs.realpathSync.native(p);
  return process.platform==='win32'?real.toLowerCase()===p.toLowerCase():real===p;
}
function withCounters(dir,read){
  const file=path.join(dir,'project.sqlite');
  const stat=fs.lstatSync(file);
  if(!stat.isFile()||stat.isSymbolicLink()||stat.nlink!==1||!samePath(file))throw Error('unexpected journal');
  const db=new DatabaseSync(file,{readOnly:true,timeout:1500,allowExtension:false});
  try{
    db.exec('PRAGMA query_only=ON; PRAGMA trusted_schema=OFF; BEGIN');
    const table=name=>!!db.prepare("SELECT 1 FROM sqlite_master WHERE name=? AND type='table'").get(name);
    return read(db,table);
  }finally{db.close();}
}
function linkRows(db,root,run,origin){
  return linked.one(db,projectKey(root),run,origin,withCounters);
}
function readCounts(dir,since,selected,run,now,performance){
  return withCounters(dir,(db,table)=>{
    if(!table('advisor_counts'))return {rows:[],legacy:true};
    const reservations=table('advisor_reservations');
    // Pre-meter journals can acquire an empty counts table on their next
    // local status check. Do not mistake this upgrade for complete history.
    const priorUntil=table('advisor_coverage')?
      db.prepare('SELECT prior_until FROM advisor_coverage WHERE id=1').get()?.prior_until:undefined;
    if(priorUntil!==undefined&&!valid(priorUntil))throw Error('invalid history boundary');
    const legacy=priorUntil!==undefined||table('sent')&&!!db.prepare(
      'SELECT 1 FROM sent s WHERE NOT EXISTS(SELECT 1 FROM advisor_counts c WHERE c.run=s.id)'+
      (reservations?' AND NOT EXISTS(SELECT 1 FROM advisor_reservations r WHERE r.run=s.id)':'')+' LIMIT 1'
    ).get();
    // A lost row is an unknown, not a zero. Prefer the actual receipt over
    // its reservation. Neither directory names nor task descriptions leave here.
    const view='SELECT run,agent,started,ended,status,input,output,cached,model,rowid AS seq FROM advisor_counts'+
      (reservations?" UNION ALL SELECT r.run,r.agent,r.started,NULL,'unknown',NULL,NULL,NULL,NULL,r.rowid FROM advisor_reservations r "+
        'WHERE NOT EXISTS(SELECT 1 FROM advisor_counts c WHERE c.run=r.run AND c.agent=r.agent)':'');
    const selectedId=selected?(run??db.prepare('SELECT run FROM ('+view+') WHERE started<=? ORDER BY started DESC,seq DESC LIMIT 1').get(now)?.run):undefined;
    if(selectedId&&!idPattern.test(selectedId))throw Error();
    const found=db.prepare('SELECT * FROM ('+view+') WHERE started>=? OR run=?').all(since,selectedId??null);
    if(found.some(x=>!valid(x.started)||typeof x.run!=='string'||!idPattern.test(x.run)||
       !agents.includes(memberFor(x.agent))||!states.includes(x.status)))throw Error();
    const rows=found.filter(x=>x.started<=now);
    const extras=linked.collect({db,key:path.basename(dir),withCounters,rows,since:boundaries(now),now,selected,selectedId,run,merge});
    const rollup=extras?.rows||rows;
    linked.annotate(db,rollup);
    if(performance){
      const feedback=table('advisor_feedback')?db.prepare('SELECT adopted,key_fix AS keyFix FROM advisor_feedback WHERE run=? AND agent=?'):null;
      for(const row of rollup){
        if(row.status==='ok'&&feedback&&agents.includes(row.agent)){
          const score=feedback.get(row.run,row.agent);
          if(score)Object.assign(row,score);
        }
        if(row.ended>now)row.invalidDuration=true;
      }
    }
    const older=!!db.prepare('SELECT 1 FROM advisor_counts WHERE started<? LIMIT 1').get(since)||
      reservations&&!!db.prepare('SELECT 1 FROM advisor_reservations WHERE started<? LIMIT 1').get(since);
    return {rows:rollup,selectedId:extras?.selectedId||selectedId,extras,legacy,priorUntil,older,future:found.length-rows.length};
  });
}
// A copied receipt can straddle the week boundary. Probe only this week's
// UUIDs by the (run,agent) index, never loading historical amounts or text.
function priorCopies(dir,ids,since){
  return withCounters(dir,(db,table)=>{
    const includeClaims=table('advisor_reservations'),found=[];
    for(let i=0;i<ids.length;i+=200){
      const chunk=ids.slice(i,i+200);
      const keys=chunk.map(()=>'?').join(',');
      const condition=' WHERE run IN ('+keys+') AND started<?';
      const from=name=>'SELECT run,agent,started FROM '+name+condition;
      const args=[...chunk,since];
      const sql=from('advisor_counts')+(includeClaims?' UNION '+from('advisor_reservations'):'');
      const rows=db.prepare(sql).all(...args,...(includeClaims?args:[]));
      for(const r of rows){
        if(!valid(r.started)||!agents.includes(memberFor(r.agent)))throw Error('invalid earlier entry');
        found.push(r);
      }
    }
    return found;
  });
}
// A restored/copied profile can contain the very same UUID twice. Never add
// two versions of a single advisor turn or pick a winner by directory order.
function merge(all,row,result){
  const key=row.run+'/'+row.agent,old=all.get(key);
  if(!old){all.set(key,row);return;}
  result.duplicates++;
  if(!old.conflict&&['started','ended','status','input','output','cached','model'].every(k=>old[k]===row[k])){
    // Conflicting or missing feedback on a replica cannot change the bill.
    if(old.adopted!==row.adopted||old.keyFix!==row.keyFix){
      old.feedbackConflict=true;
      delete old.adopted;delete old.keyFix;
    }
    return;
  }
  if(!old.conflict)result.conflicts++;
  all.set(key,{run:row.run,agent:row.agent,started:Math.min(old.started,row.started),
    latest:Math.max(old.latest??old.started,row.started),status:'unknown',conflict:true});
}
function history({now=Date.now(),root=process.cwd(),storage=path.join(fs.realpathSync.native(os.homedir()),'.crew-quota','state'),run,projectOnly=false,performance=false}={}){
  if(run!==undefined&&(!idPattern.test(run)||typeof run!=='string'))throw Error('invalid run');
  const current=projectKey(root);
  const dir=path.resolve(storage,'v1');
  const start=boundaries(now);
  const result={scope:projectOnly?'current-project':'local-crew',timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone,
    asOf:new Date(now).toISOString(),dayBasis:'start-local',prices:pricing,excluded:['host-dialogue','outside-crew'],
    unreadable:0,legacy:0,future:0,duplicates:0,conflicts:0,last:null};
  const all=new Map(),olderSources=[];
  let lastGap=-1,missingToday=0,missingWeek=0;
  const stat=fs.lstatSync(dir,{throwIfNoEntry:false});
  if(stat){
    if(!stat.isDirectory()||stat.isSymbolicLink()||!samePath(dir))throw Error('unexpected history location');
    for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
      if(!/^[a-f0-9]{64}$/.test(entry.name)||projectOnly&&entry.name!==current)continue;
      try{
        if(!entry.isDirectory()||entry.isSymbolicLink())throw Error();
        const source=path.join(dir,entry.name);
        const {rows,legacy,priorUntil,selectedId,extras,older,future=0}=readCounts(source,start.week,entry.name===current,run,now,performance);
        if(legacy){
          result.legacy++;
          lastGap=Math.max(lastGap,priorUntil??now);
        }
        result.future+=future;
        if(extras){
          const st=extras.stats;
          result.duplicates+=st.duplicates;result.conflicts+=st.conflicts;result.future+=st.future;
          missingToday+=st.missingToday;missingWeek+=st.missingWeek;
          if(st.missing)result.missingLinked=(result.missingLinked||0)+st.missing;
        }
        if(selectedId){
          const batch=extras?.batch||rows.filter(x=>x.run===selectedId);
          const gaps=extras?.stats.missingSelected||0;
          if(batch.length||gaps){
            const started=batch.reduce((n,x)=>Math.min(n,x.started),Infinity);
            result.last={run:selectedId,started:batch.length?new Date(started).toISOString():null,
              members:totals(batch,!!gaps,performance),...(extras?.linked?{linkedSteps:extras.linked}:{}),
              ...(gaps?{missingLinked:gaps,partial:true}:{})};
            if(batch.some(x=>x.conflict)||Object.values(result.last.members).some(m=>m.unknown||m.unpriced))result.last.partial=true;
            if(performance){
              const complete=!gaps&&batch.every(x=>!['pending','unknown'].includes(x.status)&&valid(x.ended)&&x.ended>=x.started&&!x.invalidDuration);
              result.last.wallMs=complete?batch.reduce((n,x)=>Math.max(n,x.ended),0)-started:null;
            }
          }
        }
        for(const r of rows)if((r.latest??r.started)>=start.week)merge(all,r,result);
        if(!projectOnly&&older)olderSources.push(source);
      }catch{result.unreadable++;}
    }
  }
  if(all.size&&olderSources.length){
    const ids=[...new Set([...all.values()].map(r=>r.run))];
    for(const source of olderSources){
      try{
        for(const r of priorCopies(source,ids,start.week))
          if(all.has(r.run+'/'+r.agent))merge(all,r,result);
      }catch{result.unreadable++;}
    }
  }
  const rows=[...all.values()];
  // A conflicting row stays unknown only for periods it could belong to.
  // A conflict in yesterday's data cannot spoil today's independent totals.
  const shared=!!(result.unreadable||result.future);
  const weekGap=lastGap>=start.week||missingWeek>0,todayGap=lastGap>=start.today||missingToday>0;
  result.today=totals(rows.filter(x=>(x.latest??x.started)>=start.today),shared||todayGap,performance);
  result.week=totals(rows,shared||weekGap,performance);
  const missing=scope=>Object.values(scope).some(m=>m.unknown>0||m.unpriced>0);
  result.coverage={partial:shared||weekGap||missing(result.week),
    todayPartial:shared||todayGap||missing(result.today),weekGap,todayGap};
  return result;
}
module.exports={history,totals,boundaries,linkRows};
