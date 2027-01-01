'use strict';
// Account-local metadata only. No project record bodies, credential fields,
// provider settings or Drive folder identifiers belong in this database.
const path=require('node:path'),fs=require('node:fs');
const {DatabaseSync}=require('node:sqlite');
const {need}=require('./local-data.cjs');
const {folder}=require('./preferences.cjs');
const guardError='本机自定义目录设置异常。没有改动原文件或其他接力方式。';
function check(pathname){
  const stat=fs.lstatSync(pathname,{throwIfNoEntry:false});
  if(stat)need(stat.isFile()&&!stat.isSymbolicLink()&&stat.nlink===1&&fs.realpathSync.native(pathname)===pathname,guardError);
  return !!stat;
}
function use(create,fn){
  const home=folder(create);
  if(!home)return fn(null);
  const file=path.join(home,'portable-v1.sqlite');
  if(!check(file)&&!create)return fn(null);
  for(const ext of ['-journal','-wal','-shm'])check(file+ext);
  const db=new DatabaseSync(file,{timeout:4000});
  try{
    check(file);
    if(process.platform!=='win32')fs.chmodSync(file,0o600);
    db.exec('PRAGMA trusted_schema=OFF; PRAGMA synchronous=FULL; PRAGMA secure_delete=ON; BEGIN IMMEDIATE;');
    db.exec('CREATE TABLE IF NOT EXISTS location(id INTEGER PRIMARY KEY CHECK(id=1),data TEXT NOT NULL);'+
      'CREATE TABLE IF NOT EXISTS binding(scope TEXT PRIMARY KEY,data TEXT NOT NULL);'+
      'CREATE TABLE IF NOT EXISTS known(project TEXT,id TEXT,name TEXT NOT NULL,PRIMARY KEY(project,id));'+
      'CREATE TABLE IF NOT EXISTS approvals(id TEXT PRIMARY KEY,until_ms INTEGER NOT NULL);');
    const get=(sql,...args)=>{const row=db.prepare(sql).get(...args);return row?JSON.parse(row.data):null;};
    const change=(sql,...args)=>db.prepare(sql).run(...args);
    const out=fn({
      link:get('SELECT data FROM location WHERE id=1'),
      connect(config){change('INSERT INTO location VALUES(1,?)',JSON.stringify(config));},
      prefer(config){change('UPDATE location SET data=? WHERE id=1',JSON.stringify(config));},
      disconnect(){db.exec('DELETE FROM known;DELETE FROM binding;DELETE FROM location;');},
      binding:key=>get('SELECT data FROM binding WHERE scope=?',key),
      bind(key,info){change('INSERT INTO binding VALUES(?,?)',key,JSON.stringify(info));},
      unbind(key){change('DELETE FROM binding WHERE scope=?',key);},
      catalog:()=>db.prepare('SELECT project,id,name FROM known').all(),
      remember(rows){
        const save=db.prepare('INSERT OR IGNORE INTO known VALUES(?,?,?)');
        for(const {project,id,name} of rows)save.run(project,id,name);
      },
      spend(preview){
        const now=Date.now();
        change('DELETE FROM approvals WHERE until_ms<=?',now);
        need(change('INSERT OR IGNORE INTO approvals VALUES(?,?)',preview,Number(preview.split('.')[0])+600000).changes===1,
          '本次确认已使用，请核对上次结果。');
      }
    });
    db.exec('COMMIT');return out;
  }catch(err){
    try{db.exec('ROLLBACK');}catch{}
    throw err;
  }finally{db.close();}
}
module.exports={use};
