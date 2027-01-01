'use strict';
// Single local snapshot, replaced only by an explicit quota lookup. Never ask
// for a balance from a planning path. No identities, amounts or raw responses.
const fs=require('node:fs'),path=require('node:path');
const {randomUUID}=require('node:crypto');
const {DatabaseSync}=require('node:sqlite');
const prefs=require('../../crew/scripts/preferences.cjs');
const TTL=30*60*1000;
const sources={codex:'codex',agy:'agy',claude:'agy',dsh:'deepseek'};
const states=['empty','low','normal','ample'];
const validTime=n=>Number.isSafeInteger(n)&&n>0&&n<8640000000000000;
const stamp=value=>typeof value==='string'&&/^\d{4}-\d\d-\d\dT.+(?:Z|[+-]\d\d:\d\d)$/i.test(value)?Date.parse(value):
  typeof value==='number'?value:NaN;
function band(n){return n===0?'empty':n<=15?'low':n>=35?'ample':'normal'}
function group(source,w){
  if(!w||typeof w.name!=='string')return [];
  // Provider-specific metadata disambiguates names that were shortened for display.
  if(Array.isArray(w.routingGroups))return w.routingGroups;
  const name=w.name.trim();
  if(source==='codex')return /^(?:主额度|次额度|\d+ (?:天|小时|分钟))$/.test(name)?['codex']:[];
  const label=name.split(' · ')[0];
  if(/^Gemini(?: 4)?(?: Neon)?$/i.test(label))return ['agy'];
  if(/^Claude(?: \/ GPT)?$/i.test(label))return ['claude'];
  if(/^Gemini \/ Claude(?: \/ GPT)?$/i.test(label))return ['agy','claude'];
  return [];
}
function from(source,data,now=Date.now()){
  if(!validTime(now)||!data||data.stale||data.issue||!['codex','agy','dsh'].includes(source))return {};
  const at=stamp(data.asOf??data.updatedAt??now);
  if(!validTime(at)||at>now||now-at>=TTL)return {};
  if(source==='dsh'){
    if(typeof data.available!=='boolean'||!Array.isArray(data.balances)||!data.balances.length)return {};
    const seen=new Set();
    let positive=false;
    for(const b of data.balances){
      if(!['CNY','USD'].includes(b?.currency)||seen.has(b.currency)||typeof b.amount!=='string'||
        !/^-?\d{1,15}(?:\.\d{1,12})?$/.test(b.amount))return {};
      seen.add(b.currency);
      if(Number(b.amount)>0)positive=true;
    }
    return {dsh:{level:data.available&&positive?'available':'empty',at,until:at+TTL}};
  }
  if(data.available===false||!Array.isArray(data.windows))return {};
  const out={};
  for(const id of source==='codex'?['codex']:['agy','claude']){
    const items=data.windows.filter(w=>group(source,w).includes(id));
    if(!items.length)continue;
    let until=at+TTL,min=100,valid=true;
    for(const w of items){
      const remaining=w.routingRemaining??w.remaining;
      if(!Number.isFinite(remaining)||remaining<0||remaining>100||w.routingInvalid){valid=false;break}
      min=Math.min(min,remaining);
      if(w.reset!==undefined){
        const reset=stamp(w.reset);
        if(!validTime(reset)||reset<=now){valid=false;break}
        until=Math.min(until,reset);
      }
    }
    if(valid)out[id]={level:band(min),at,until};
  }
  return out;
}
function valid(record,id,now){
  if(!record||!validTime(now)||!validTime(record.at)||!validTime(record.until)||
    record.at>now||record.until<=now||record.until-record.at>TTL)return;
  const allow=id==='dsh'?['available','empty']:states;
  if(allow.includes(record.level))return {level:record.level,at:record.at,until:record.until};
}
function clean(snapshot,settings,now){
  const out={};
  for(const [id,src] of Object.entries(sources)){
    const safe=valid(snapshot?.[id],id,now);
    if(safe&&settings?.quotaSources?.includes(src))out[id]=safe;
  }
  return out;
}
function open(create,write,fn){
  const dir=prefs.folder(create);
  if(!dir)return;
  const file=path.join(dir,'capacity-v1.sqlite');
  if(create){
    try{fs.closeSync(fs.openSync(file,'wx',0o600))}catch(e){if(e.code!=='EEXIST')throw e}
  }
  for(const suffix of ['','-wal','-shm','-journal']){
    const target=file+suffix,s=fs.lstatSync(target,{throwIfNoEntry:false});
    if(!s){if(!suffix)return;continue}
    if(!s.isFile()||s.isSymbolicLink()||s.nlink!==1||s.size>2**20||fs.realpathSync.native(target)!==target)throw Error('Unsafe snapshot');
  }
  const db=new DatabaseSync(file,{readOnly:!write,allowExtension:false,timeout:500});
  try{
    db.exec('PRAGMA trusted_schema=OFF;'+(write?'PRAGMA secure_delete=ON;':'PRAGMA query_only=ON;'));
    if(create)db.exec("CREATE TABLE IF NOT EXISTS capacity(id INTEGER PRIMARY KEY CHECK(id=1), ticket TEXT NOT NULL, started INTEGER NOT NULL, levels TEXT NOT NULL) STRICT");
    return fn(db);
  }finally{db.close()}
}
// Claim BEFORE network access. A newer lookup or an explicit clear supersedes
// every older in-flight response. A failed refresh cannot revive old numbers.
function begin(settings,now=Date.now()){
  if(!settings.adaptive||!settings.quotaSources?.length){clear();return null}
  try{
    return open(true,true,db=>{
      const ticket=randomUUID();
      db.prepare("INSERT OR REPLACE INTO capacity(id,ticket,started,levels) VALUES(1,?,?,'{}')").run(ticket,now);
      return ticket;
    })||null;
  }catch{return null}
}
function finish(ticket,snapshot,settings,now=Date.now()){
  if(!ticket||!settings.adaptive)return false;
  try{
    const data=JSON.stringify(clean(snapshot,settings,now));
    return open(false,true,db=>db.prepare("UPDATE capacity SET levels=?,ticket='' WHERE id=1 AND ticket=? AND started<=? AND started>?")
      .run(data,ticket,now,now-TTL).changes)===1;
  }catch{return false}
}
function clear(){
  try{return open(false,true,db=>{db.exec('DELETE FROM capacity');return true})!==false}
  catch{return false}
}
function read(settings,now=Date.now()){
  if(!settings?.adaptive||!settings.quotaSources?.length)return {};
  try{
    return open(false,false,db=>{
      const row=db.prepare("SELECT started,levels FROM capacity WHERE id=1 AND ticket=''").get();
      if(!row||!validTime(row.started)||now<row.started||now-row.started>=TTL||
        typeof row.levels!=='string'||row.levels.length>1024)return {};
      const result=clean(JSON.parse(row.levels),settings,now);
      for(const r of Object.values(result))r.until=Math.min(r.until,row.started+TTL);
      return result;
    })||{};
  }catch{return {}}
}
function summary(settings,now=Date.now()){
  const fresh=read(settings,now);
  return {adaptive:!!settings.adaptive,local:true,ttlMinutes:TTL/60000,
    members:Object.fromEntries(Object.entries(sources).filter(([,src])=>settings.quotaSources.includes(src))
      .map(([id])=>[id,fresh[id]?{level:fresh[id].level,until:new Date(fresh[id].until).toISOString()}:{level:'unknown'}]))};
}
module.exports={TTL,from,begin,finish,read,summary,clear};
