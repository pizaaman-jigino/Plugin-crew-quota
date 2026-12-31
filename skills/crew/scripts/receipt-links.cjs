'use strict';
// One task may span local child runs and a separately installed personal Crew.
// Only already issued numeric receipts from this project may be linked.
const {need,shape}=require('./local-data.cjs');
const {split}=require('./agy-model.cjs');
const count=x=>Number.isSafeInteger(x)&&x>=0;
function setup(db){
  db.exec("CREATE TABLE IF NOT EXISTS advisor_links(parent TEXT NOT NULL,child TEXT NOT NULL,origin TEXT NOT NULL CHECK(origin IN ('crew','personal')),first_at INTEGER NOT NULL,last_at INTEGER NOT NULL,slots INTEGER NOT NULL,claimed TEXT NOT NULL,PRIMARY KEY(child,origin));"+
    'CREATE INDEX IF NOT EXISTS links_for_task ON advisor_links(parent);'+
    'CREATE TABLE IF NOT EXISTS advisor_metrics(run TEXT,agent TEXT,choice TEXT,profile TEXT,selection TEXT,sent INTEGER,chars INTEGER,bytes INTEGER,response INTEGER,thinking INTEGER,turns INTEGER,listed INTEGER,terminal INTEGER,PRIMARY KEY(run,agent));');
}
function record(db,run,id,slot,usage,details){
  if(!details||!['agy','claude'].includes(id))return;
  const row=db.prepare('SELECT model FROM advisor_counts WHERE run=? AND agent=?').get(run,slot);
  const safe=n=>count(n)?n:null;
  const hasModel=split(row?.model)?.level&&details.confirmed===row.model&&details.selection==='verified'&&details.strict===true;
  const choice=hasModel?row.model:null;
  const thinking=count(usage?.output)&&count(details.thinking)&&details.thinking<=usage.output?details.thinking:null;
  db.prepare('INSERT INTO advisor_metrics VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)').run(
    run,slot,choice,['short-text','creative'].includes(details.profile)?details.profile:'standard',
    hasModel?'verified':details.selection==='mismatch'?'mismatch':'unknown',
    Number(details.sent===true),safe(details.promptChars),safe(details.promptBytes),
    safe(details.responseChars),thinking,safe(details.turns),safe(details.listedTools),Number(hasModel&&details.terminalModel===true));
}
function list(db,run){
  return db.prepare('SELECT child,origin,first_at,slots FROM advisor_links WHERE parent=? ORDER BY child,origin').all(run);
}
function link(db,root,d,owned,fresh){
  shape(d,['action','run','child','origin','confirmed']);
  const parent=owned(d.run);
  need(d.confirmed===true&&['crew','personal'].includes(d.origin)&&d.run!==d.child&&
    typeof d.child==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(d.child));
  fresh(parent);
  const children=list(db,d.run);
  const old=children.find(x=>x.child===d.child&&x.origin===d.origin);
  if(old)return {linked:true,existing:true,total:children.length};
  need(children.length<48&&!db.prepare('SELECT 1 FROM advisor_links WHERE child=? OR parent=? OR (child=? AND parent<>?)').get(d.run,d.child,d.child,d.run),
    '每个步骤只能归入一项主任务，不能嵌套。 / Use one parent per step, without nesting.');
  if(d.origin==='crew'){
    const member=owned(d.child);
    need(!member.busy&&['advised','verified','done'].includes(member.stage),'请等待该步骤结束。 / Wait for the step to finish.');
  }
  const usage=require('../../quota/scripts/usage.cjs');
  let rows;
  try{rows=usage.linkRows(db,root,d.child,d.origin);}catch{}
  const now=Date.now();
  need(rows?.length&&new Set(rows.map(x=>x.agent)).size===rows.length&&rows.every(x=>x.run===d.child&&count(x.started)&&x.started<=now&&count(x.ended)&&x.ended>=x.started&&x.ended<=now&&!['unknown','pending'].includes(x.status)),
    '没有找到本项目的完整回执，请核对来源。 / No settled receipts found for this project and source.');
  const times=rows.map(r=>r.started);
  db.prepare('INSERT INTO advisor_links(parent,child,origin,first_at,last_at,slots,claimed) VALUES(?,?,?,?,?,?,?)')
    .run(d.run,d.child,d.origin,Math.min(...times),Math.max(...times),rows.length,JSON.stringify(rows.map(x=>[x.agent,x.started])));
  return {linked:true,existing:false,total:children.length+1,records:rows.length};
}
module.exports={setup,record,list,link};
