'use strict';
// Deliberately separate from the task/usage databases. Persistent records
// only contain the confirmed folder, local bindings and revision headers.
const fs=require('node:fs'),path=require('node:path');
const {DatabaseSync}=require('node:sqlite');
const {need}=require('./local-data.cjs');
const {folder}=require('./preferences.cjs');
const {unsafe,mismatch}=require('./relay-files.cjs');
const {header}=require('./relay-format.cjs');
function guarded(file){
  const st=fs.lstatSync(file,{throwIfNoEntry:false});
  if(st)need(st.isFile()&&!st.isSymbolicLink()&&st.nlink===1&&fs.realpathSync.native(file)===file,unsafe);
  return !!st;
}
const parse=row=>row?JSON.parse(row.data):null;
function use(create,fn){
  const root=folder(create);
  if(!root)return fn(null);
  const file=path.join(root,'relay-v1.sqlite');
  if(!guarded(file)&&!create)return fn(null);
  for(const suffix of ['-journal','-wal','-shm'])guarded(file+suffix);
  const db=new DatabaseSync(file,{timeout:4500});
  try{
    guarded(file);
    if(process.platform!=='win32')fs.chmodSync(file,0o600);
    db.exec('PRAGMA trusted_schema=OFF; PRAGMA secure_delete=ON; PRAGMA synchronous=FULL; BEGIN IMMEDIATE;');
    db.exec('CREATE TABLE IF NOT EXISTS link(k INTEGER PRIMARY KEY CHECK(k=1),data TEXT NOT NULL);'+
      'CREATE TABLE IF NOT EXISTS bound(scope TEXT PRIMARY KEY,data TEXT NOT NULL);'+
      'CREATE TABLE IF NOT EXISTS headers(id TEXT PRIMARY KEY, project TEXT NOT NULL, data TEXT NOT NULL);'+
      'CREATE INDEX IF NOT EXISTS relay_project ON headers(project);'+
      'CREATE TABLE IF NOT EXISTS outbox(scope TEXT PRIMARY KEY,project TEXT UNIQUE,data TEXT NOT NULL);'+
      'CREATE TABLE IF NOT EXISTS spent(stamp TEXT PRIMARY KEY, expires INTEGER NOT NULL);');
    const get=(s,...v)=>parse(db.prepare(s).get(...v));
    const write=(s,...v)=>db.prepare(s).run(...v);
    const link=get('SELECT data FROM link WHERE k=1');
    const result=fn({root,link,
      connect(cfg){write('INSERT INTO link VALUES(1,?)',JSON.stringify(cfg));},
      disconnect(){
        need(!db.prepare('SELECT 1 FROM outbox LIMIT 1').get(),'还有待核对的上传。请先核实是否送达，或放弃本机暂存。');
        db.exec('DELETE FROM headers; DELETE FROM bound; DELETE FROM link;');
      },
      bind(scope,b){write('INSERT INTO bound VALUES(?,?)',scope,JSON.stringify(b));},
      unbind(scope){write('DELETE FROM bound WHERE scope=?',scope);},
      bound:scope=>get('SELECT data FROM bound WHERE scope=?',scope),
      waiting:scope=>get('SELECT data FROM outbox WHERE scope=?',scope),
      pending:project=>get('SELECT data FROM outbox WHERE project=?',project),
      stage(scope,item){
        write('INSERT INTO outbox VALUES(?,?,?)',scope,item.project,JSON.stringify(item));
      },
      mark(scope,data){write('UPDATE outbox SET data=? WHERE scope=?',JSON.stringify(data),scope);},
      settled(scope){write('DELETE FROM outbox WHERE scope=?',scope);},
      spend(stamp){
        write('DELETE FROM spent WHERE expires<=?',Date.now());
        const x=write('INSERT OR IGNORE INTO spent VALUES(?,?)',stamp,Number(stamp.split('.')[0])+600000);
        need(x.changes===1,'这次确认已使用，请先核对上一版是否送达。');
      },
      index:()=>new Map(db.prepare('SELECT id,data FROM headers').all().map(x=>[x.id,parse(x)])),
      remember(record,info){
        const value=JSON.stringify({...header(record),sha:info.sha,size:info.size});
        const row=db.prepare('SELECT data FROM headers WHERE id=?').get(record.id);
        need(!row||row.data===value,mismatch);
        if(!row)write('INSERT INTO headers VALUES(?,?,?)',record.id,record.project,value);
      }
    });
    db.exec('COMMIT');return result;
  }catch(e){
    try{db.exec('ROLLBACK');}catch{}
    throw e;
  }finally{db.close();}
}
module.exports={use};
