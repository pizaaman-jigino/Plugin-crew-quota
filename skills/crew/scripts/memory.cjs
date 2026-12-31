'use strict';
// A project-local collection of short decisions. No prompt expansion, account reads or sync.
const {randomUUID}=require('node:crypto');
const {need,shape,line,digest,ticket,confirm}=require('./local-data.cjs');
const kinds=['decision','preference','constraint','term'];
const modes=['confirm','explicit','off'];
const actions=new Set(['memoryStatus','memories','recall','previewMemory','saveMemory','remember','forget']);
const norm=s=>s.normalize('NFKC').toLowerCase().replace(/[\p{P}\p{Z}]+/gu,'');
const key=s=>s.normalize('NFKC').toLowerCase().replace(/\s+/gu,' ').trim();
const max=64;
function setup(db){
  // Older clients dump their entire facts table on status. Keep new text out of it.
  db.exec('CREATE TABLE IF NOT EXISTS memory_entries(id TEXT PRIMARY KEY,topic TEXT NOT NULL,kind TEXT NOT NULL,body TEXT NOT NULL,created TEXT NOT NULL,updated TEXT NOT NULL);'+
    'CREATE TABLE IF NOT EXISTS memory_control(id INTEGER PRIMARY KEY CHECK(id=1),mode TEXT NOT NULL,revision TEXT NOT NULL);');
}
function control(db){
  const row=db.prepare('SELECT mode,revision FROM memory_control WHERE id=1').get();
  if(!row)return {mode:'confirm',revision:'initial'};
  need(modes.includes(row.mode)&&typeof row.revision==='string','请先检查本项目的记忆设置。 / Check this project’s memory settings.');
  return row;
}
function summary(db){
  return {mode:control(db).mode,count:db.prepare('SELECT (SELECT COUNT(*) FROM facts)+(SELECT COUNT(*) FROM memory_entries) AS n').get().n,limit:max};
}
function item(r){
  const base={id:r.id,created:r.created,updated:r.updated||r.created,kind:r.kind||'decision'};
  try{
    const body=line(r.body,240);
    return {...base,body,...(r.topic?{topic:line(r.topic,48)}:{legacy:true})};
  }catch{
    // Older notes can predate the stricter validation. They remain removable by ID.
    return {...base,hidden:true};
  }
}
function list(db){
  const raw=db.prepare('SELECT id,body,created,topic,kind,updated FROM memory_entries UNION ALL '+
    'SELECT id,body,created,NULL,NULL,created FROM facts ORDER BY updated DESC,id LIMIT ?').all(2*max+1);
  need(raw.length<=2*max&&new Set(raw.map(r=>r.id)).size===raw.length,'请先核查项目记忆记录。 / Check the project memory records.');
  return raw;
}
function find(d,db){
  const search=d.action==='recall';
  shape(d,['action','kind','offset',...(search?['query']:[])]);
  const offset=d.offset??0;
  need(Number.isSafeInteger(offset)&&offset>=0&&offset<=2*max);
  if(Object.hasOwn(d,'kind'))need(kinds.includes(d.kind));
  const q=search?norm(line(d.query,64)):'';
  if(search)need(q.length>=2,'请给出两个字以上的主题或关键词。 / Enter at least two letters or characters.');
  const meta=summary(db);
  if(meta.mode==='off')return {...meta,items:[],disabled:true};
  const hits=[];
  for(const fact of list(db).map(item)){
    if(d.kind&&d.kind!==fact.kind)continue;
    const topic=norm(fact.topic||'');
    const score=!search?1:topic===q?4:topic.includes(q)?3:topic.length>=2&&q.includes(topic)?2:
      norm(fact.body||'').includes(q)?1:0;
    if(score>0)hits.push({score,fact});
  }
  const size=search?3:8;
  const items=hits.sort((a,b)=>b.score-a.score).slice(offset,offset+size).map(hit=>hit.fact);
  return {...meta,items,matched:hits.length,...(hits.length>offset+size?{more:offset+size}:{})};
}
function propose(change,rows,mode){
  const {op}=change||{};
  need(['put','remove','clear','mode'].includes(op));
  if(op==='mode'){
    shape(change,['op','mode']);
    need(modes.includes(change.mode));
    return {op,before:mode,after:change.mode,count:rows.length};
  }
  if(op==='clear'){
    shape(change,['op']);
    return {op,count:rows.length};
  }
  need(mode!=='off','本项目记忆已关闭。可重新开启或清空。 / Memory is off. Re-enable or clear it first.');
  const before=Object.hasOwn(change,'id')?rows.find(f=>f.id===change.id):undefined;
  if(Object.hasOwn(change,'id'))need(before,'没有对应的本项目记忆。 / That entry is not in this project.');
  if(op==='remove'){
    shape(change,['op','id']);need(before);
    return {op,before};
  }
  shape(change,['op','topic','body','kind','id']);
  const topic=line(change.topic,48),body=line(change.body,240),kind=change.kind;
  need(norm(topic).length>=2&&kinds.includes(kind),'请提供明确的主题和类型。 / Supply a topic and a valid type.');
  const after={topic,kind,body};
  const conflict=rows.find(f=>f!==before&&f.topic&&norm(f.topic)===norm(topic));
  if(conflict)return {ready:false,op,reason:'same-topic',existing:conflict,after};
  const match=rows.find(f=>f!==before&&f.body&&key(f.body)===key(body));
  if(match)return {ready:false,op,reason:'duplicate',existing:match};
  if(before?.body===body&&before.topic===topic&&before.kind===kind)return {ready:false,op,reason:'unchanged',existing:before};
  need(before||rows.length<max,'已有 64 条记忆，请先整理。 / All 64 slots are full. Review existing notes first.');
  return {op,before:before??null,after};
}
function execute(d,{db,key:project}){
  if(d.action==='memoryStatus'){
    shape(d,['action']);return summary(db);
  }
  if(d.action==='memories'||d.action==='recall')return find(d,db);
  // Old write commands cannot bypass the new per-change confirmation.
  if(d.action==='remember'||d.action==='forget'){
    need(false,'请改用 previewMemory 先核对具体条目，再确认保存或移除。 / Use previewMemory to review the exact change before saving or removing.');
  }
  const preview=d.action==='previewMemory';
  shape(d,['action','change',...(preview?[]:['preview','confirmed'])]);
  const {mode,revision}=control(db),raw=list(db);
  const result=propose(d.change,raw.map(item),mode);
  if(result.ready===false){
    need(preview,'有相同的主题或内容，请先查看原条目。 / Review the matching entry first.');
    return result;
  }
  const values=['project-memory-1',project,require('./host.cjs').thread(),mode,revision,digest(raw),result];
  if(preview)return {...result,ready:true,project:project.slice(0,12),...ticket(values)};
  confirm(d,values);
  const {op,before,after}=result;
  let id=before?.id;
  if(op==='put'){
    const at=new Date().toISOString();
    if(!before)id=randomUUID();
    else db.prepare('DELETE FROM facts WHERE id=?').run(id);
    db.prepare('INSERT OR REPLACE INTO memory_entries(id,topic,kind,body,created,updated) VALUES(?,?,?,?,?,?)')
      .run(id,after.topic,after.kind,after.body,before?.created||at,at);
  }else if(op==='remove'){
    const removed=db.prepare('DELETE FROM memory_entries WHERE id=?').run(id).changes;
    need(removed+db.prepare('DELETE FROM facts WHERE id=?').run(id).changes===1);
  }else if(op==='clear'){
    db.exec('DELETE FROM memory_entries; DELETE FROM facts;');
  }
  db.prepare('INSERT OR REPLACE INTO memory_control(id,mode,revision) VALUES(1,?,?)').run(op==='mode'?after:mode,randomUUID());
  return {saved:true,op,...(id?{id}:{}),...summary(db)};
}
module.exports={actions,setup,summary,execute};
