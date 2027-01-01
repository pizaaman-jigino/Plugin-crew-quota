'use strict';
// One account-local, versioned roster. A preview never creates the store.
// Updates and single-use send authorizations are checked under a write lock.
const fs=require('node:fs'),path=require('node:path');
const {randomUUID}=require('node:crypto');
const {need,shape,digest}=require('./local-data.cjs');
const list=require('./provider-list.cjs');
const invalid='本机助手名单无法安全读取，请检查文件或恢复备份。没有派工。';
const fresh=()=>({revision:'initial',builtins:true,items:[]});
function check(file){
  const st=fs.lstatSync(file,{throwIfNoEntry:false});
  if(st)need(st.isFile()&&st.nlink===1&&!st.isSymbolicLink()&&fs.realpathSync.native(file)===file,invalid);
  return !!st;
}
function clean(s){
  shape(s,['revision','builtins','items']);
  need(typeof s.revision==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(s.revision)&&
    typeof s.builtins==='boolean'&&Array.isArray(s.items)&&s.items.length<=list.ids.length,invalid);
  const items=s.items.map(list.config);
  need(new Set(items.map(i=>i.id)).size===items.length,invalid);
  return {revision:s.revision,builtins:s.builtins,items};
}
function work(write,fn){
  let db;
  try{
    const root=require('./preferences.cjs').folder(write),file=root&&path.join(root,'providers-v1.sqlite');
    const exists=file&&check(file);
    if(!write&&!exists)return fn(fresh());
    for(const ext of ['-journal','-wal','-shm'])check(file+ext);
    const {DatabaseSync}=require('node:sqlite');
    db=new DatabaseSync(file,{readOnly:!write,timeout:4000});
    need(check(file),invalid);
    if(write&&process.platform!=='win32')fs.chmodSync(file,0o600);
    db.exec('PRAGMA trusted_schema=OFF;');
    if(write){
      db.exec('PRAGMA synchronous=FULL; PRAGMA secure_delete=ON; BEGIN IMMEDIATE;');
      if(!exists)db.exec('CREATE TABLE roster(id INTEGER PRIMARY KEY CHECK(id=1),data TEXT NOT NULL);'+
        'CREATE TABLE used(id TEXT PRIMARY KEY,expires INTEGER NOT NULL);');
    }
    const row=db.prepare('SELECT data FROM roster WHERE id=1').get();
    need(row||!exists,invalid);
    const value=row?clean(JSON.parse(row.data)):fresh();
    const result=fn(value,db);
    if(write)db.exec('COMMIT');
    return result;
  }catch(e){
    try{db?.exec('ROLLBACK');}catch{}
    if(e?.publicMessage)throw e;
    need(false,invalid);
  }finally{db?.close();}
}
function read(){return work(false,s=>s);}
function save(revision,next){
  return work(true,(prev,db)=>{
    need(prev.revision===revision,'助手名单已变化，请重新预览。');
    const updated=clean({...next,revision:randomUUID()});
    db.prepare('INSERT OR REPLACE INTO roster(id,data) VALUES(1,?)').run(JSON.stringify(updated));
    return updated;
  });
}
function spend(revision,preview){
  work(true,(s,db)=>{
    need(s.revision===revision&&revision!=='initial','助手名单已变化，请重新预览。');
    const now=Date.now(),at=Number(preview.split('.')[0]);
    need(Number.isSafeInteger(at)&&now>=at&&now<at+600000);
    db.prepare('DELETE FROM used WHERE expires<?').run(now-86400000);
    need(db.prepare('INSERT OR IGNORE INTO used VALUES(?,?)').run(digest(preview),at+600000).changes===1,
      '这份预览已用过。请先核对上一单，不要自动重发。');
  });
}
// Optional reference for a preview. Limit the read to this project, model
// and role. No private prompt, quota, file names or application IDs are read.
function recent(root,plan,id,model){
  const home=require('./preferences.cjs').folder(false);
  if(!home||!list.known(id)||!list.validModel(id,model))return [];
  let dir=home;
  for(const part of ['state','v1',require('./project.cjs').projectKey(root)]){
    dir=path.join(dir,part);
    const st=fs.lstatSync(dir,{throwIfNoEntry:false});
    if(!st)return [];
    need(st.isDirectory()&&!st.isSymbolicLink()&&fs.realpathSync.native(dir)===dir,invalid);
  }
  const p=path.join(dir,'project.sqlite');
  if(!check(p))return [];
  for(const ext of ['-journal','-wal','-shm'])check(p+ext);
  const db=new (require('node:sqlite').DatabaseSync)(p,{readOnly:true,timeout:700});
  try{
    db.exec('PRAGMA trusted_schema=OFF; PRAGMA query_only=ON;');
    const now=Date.now();
    const policy=require('./adaptive.cjs').policy;
    return db.prepare("SELECT c.agent,c.model,c.input,c.output,c.cached,c.status,"+
      "json_extract(r.data,'$.advisors.'||c.agent) AS final,json_extract(r.data,'$.dispatch.effort') AS effort "+
      "FROM advisor_counts c JOIN advisor_reservations a USING(run,agent,started) JOIN runs r ON r.id=c.run "+
      "WHERE c.agent=? AND c.model=? AND c.status='ok' AND c.started BETWEEN ? AND ? "+
      "AND c.ended BETWEEN c.started AND ? AND json_valid(r.data) AND json_extract(r.data,'$.dispatch.domain')=? "+
      "AND json_extract(r.data,'$.stage') IN ('done','verified') "+
      "AND json_type(r.data,'$.work') IS NULL AND json_type(r.data,'$.dispatch.workload') IS NULL "+
      "ORDER BY c.started DESC,c.rowid DESC LIMIT ?")
      .all(id,model,now-86400000*policy.days,now,now,plan.domain,policy.limit);
  }finally{db.close();}
}
module.exports={read,save,spend,recent};
