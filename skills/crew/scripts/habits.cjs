'use strict';
// Local, opt-in personal guidance for the host. Never read by the planner,
// the adapters, the handoff formatter, the role settings or quota readers.
const fs=require('node:fs'),path=require('node:path');
const {DatabaseSync}=require('node:sqlite');
const prefs=require('./preferences.cjs');
const memory=require('./memory.cjs');
const {need,shape,line,digest}=require('./local-data.cjs');
const actions=new Map([
  ['habitStatus','memoryStatus'],['habits','memories'],['recallHabit','recall'],
  ['previewHabit','previewMemory'],['saveHabit','saveMemory'],['guidance','guidance']
]);
const unsafe='本机个人偏好没有安全打开。请检查用户目录，不会改用项目文件。';
function local(file){
  for(const suffix of ['','-wal','-shm','-journal']){
    const p=file+suffix,s=fs.lstatSync(p,{throwIfNoEntry:false});
    if(s)need(s.isFile()&&!s.isSymbolicLink()&&s.nlink===1&&fs.realpathSync.native(p)===p,unsafe);
  }
}
function populate(db){
  db.exec('CREATE TABLE IF NOT EXISTS facts(id TEXT PRIMARY KEY, body TEXT UNIQUE, created TEXT)');
  db.exec('CREATE TABLE IF NOT EXISTS habit_paused(id TEXT PRIMARY KEY)');
  memory.setup(db);
}
function withHabits(write,fn){
  return prefs.guarded(()=>{
    const dir=prefs.folder(),p=dir&&path.join(dir,'habits-v1.sqlite');
    if(p)local(p);
    const exists=p&&fs.existsSync(p);
    if(!exists){
      // An empty read or a cancelled preview must not create a personal file.
      // Validate first-use writes in memory before exclusive creation.
      const empty=new DatabaseSync(':memory:');
      try{populate(empty);const value=fn(empty);if(!write)return value;}
      finally{empty.close();}
    }
    const file=p||path.join(prefs.folder(true),'habits-v1.sqlite');
    if(!exists){
      const fd=fs.openSync(file,'wx',0o600);fs.closeSync(fd);
    }
    local(file);
    const db=new DatabaseSync(file,{readOnly:!write,timeout:3000,allowExtension:false});
    try{
      db.exec('PRAGMA trusted_schema=OFF; PRAGMA secure_delete=ON;');
      if(write)db.exec('PRAGMA synchronous=FULL; BEGIN IMMEDIATE');
      else db.exec('PRAGMA query_only=ON; BEGIN');
      if(!exists)populate(db);
      const valid=db.prepare("SELECT count(*) AS n FROM sqlite_master WHERE type='table' AND name IN ('facts','memory_entries','memory_control','habit_paused')").get();
      need(valid.n===4,unsafe);
      const check=db.prepare("SELECT 1 FROM memory_entries WHERE kind IS NOT 'preference' UNION ALL SELECT 1 FROM facts LIMIT 1").get();
      need(!check,unsafe);
      const value=fn(db);
      db.exec('COMMIT');
      return value;
    }finally{db.close();}
  });
}
// Aliases apply only to a few common headings, not to the contents of notes.
const defaults=['回答方式','协作方式','验收方式'];
const names=new Map();
for(const [standard,...variants] of [
  ['回答方式','回答风格','回复方式','回复风格','表达风格','答复风格','答复方式'],
  ['协作方式','分工习惯','讨论习惯','协作习惯'],['验收方式','验收习惯','验证习惯']
])for(const name of [standard,...variants])names.set(memory.norm(name),memory.norm(standard));
function topicKey(s){const n=memory.norm(line(s,48));need(n.length>1);return names.get(n)||n;}
function guidance(d,project,personal){
  shape(d,['action','topics','temporary','explicit']);
  if(Object.hasOwn(d,'explicit'))need(typeof d.explicit==='boolean');
  const {topics=defaults,temporary=[]}=d;
  need([topics,temporary].every(t=>Array.isArray(t)&&t.length<=12)&&topics.length>0);
  const subjects=new Map();
  for(const topic of [...topics,...temporary]){
    const k=topicKey(topic);
    if(!subjects.has(k))subjects.set(k,topic);
  }
  need(subjects.size<=12);
  const once=new Set(temporary.map(topicKey));
  const projectMode=memory.summary(project).mode;
  const common=personal?memory.visible(personal,true):[],here=memory.visible(project);
  const answers=[];
  for(const [key,topic] of subjects){
    const match=row=>{
      const n=memory.norm(row.topic);
      return (names.get(n)||n)===key;
    };
    const hits=here.filter(match);
    const rules=hits.filter(x=>x.kind!=='experience');
    const candidates=once.has(key)?[]:rules.length?rules:common.filter(match);
    const source=once.has(key)?'temporary':rules.length?'project':candidates.length?'personal':personal?'default':'unavailable';
    answers.push({topic,source,
      ...(candidates.length===1?{note:candidates[0]}:candidates.length?{needsChoice:true,candidates}:{}),
      // A temporary style override never hides a substantive project constraint.
      ...(source==='temporary'?{constraints:rules.filter(x=>x.kind==='constraint')}:{}),
      lessons:projectMode==='explicit'&&!d.explicit?[]:hits.filter(x=>x.kind==='experience')});
  }
  return {scope:'local-only',personalMode:personal?memory.summary(personal).mode:'unavailable',projectMode,
    answers,authorization:false};
}
function execute(d,{key,db:project}){
  need(actions.has(d.action));
  if(d.action==='guidance'){
    // A local file lock or damaged personal store cannot hide project rules.
    // Project read/input errors still propagate and no files are repaired here.
    try{return withHabits(false,db=>guidance(d,project,db));}
    catch{return guidance(d,project,null);}
  }
  return withHabits(d.action==='saveHabit',db=>{
    const input={...d,action:actions.get(d.action)};
    if(Object.hasOwn(input,'kind'))need(input.kind==='preference');
    if(d.change?.op==='put'){
      need(d.change.kind===undefined||d.change.kind==='preference');
      input.change={...d.change,kind:'preference'};
    }
    // Same file for all projects in this account. A confirmation issued
    // inside one project is not usable from another project or another chat.
    const account=fs.realpathSync.native(require('node:os').homedir());
    const out=memory.execute(input,{key:digest(['habits-v1',account,key]),db,personal:true});
    const {project:unused,...result}=out;
    return {scope:'personal-on-this-device',...result};
  });
}
module.exports={actions,execute};
