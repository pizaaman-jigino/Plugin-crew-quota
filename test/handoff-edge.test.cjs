'use strict';
const test=require('node:test');
const {DatabaseSync}=require('node:sqlite');
const {sandbox,assert,fs,path,sim}=require('./fixtures.cjs');
const {projectKey}=require('../skills/crew/scripts/project.cjs');
function fixture(t){
  let db;
  t.after(()=>db?.close());
  const f=sandbox(t);f.install('install','all');
  const local=(d,opts)=>f.enter('codex','--local',d,opts);
  const {run}=local({action:'begin',label:'ready'});
  db=new DatabaseSync(path.join(f.home,'.crew-quota','state','v1',projectKey(f.cwd),'project.sqlite'));
  const read=()=>JSON.parse(db.prepare('SELECT data FROM runs WHERE id=?').get(run).data);
  const write=r=>db.prepare('UPDATE runs SET data=? WHERE id=?').run(JSON.stringify(r),run);
  const card={goal:'Review',done:'Draft',next:'Test'};
  const ask={action:'previewHandoff',run,card,to:'agy'};
  return {f,local,run,db,read,write,card,ask};
}
test('offers cannot export arbitrary payloads, secrets, or travel to an invalid host',t=>{
  const {f,local,ask,card}=fixture(t);
  for(const value of ['hello\nbye','user@example.org','https://example.org/','C:\\Users\\name','/Users/name/keys','\u202ehide','x'.repeat(161),'　'])
    local({...ask,card:{...card,next:value}},{fail:true});
  for(const value of [{to:'codex'},{to:'external'},{data:'room'},{card:{...card,tests:[]}}])local({...ask,...value},{fail:true});
  for(const task of ['交接到 Claude Code','请查看交接','handoff to AGY','让 Codex 接手','设置智能节流','记住这次决定','清空项目记忆','show project memory'])
    f.enter('codex','--plan',{task,members:['agy']},{fail:true,env:sim});
  assert.deepEqual(f.log(),[]);
});
test('unresolved, locked, unowned and ambiguous operations cannot transfer',t=>{
  const {local,run,db,read,write,ask}=fixture(t),base=read();
  for(const patch of [{busy:{kind:'consult',pid:process.pid}},{stage:'interrupted'},{stage:'paused'},{failures:3},
    {owner:undefined},{advisors:{dsh:'unknown'}},{advisors:{gpt:'pending'}},{dispatch:{dsh:{reviewStatus:'unknown'}}}]){
    write({...base,...patch});local(ask,{fail:true});
  }
  write(base);
  db.prepare('INSERT INTO advisor_reservations VALUES(?,?,?)').run(run,'dsh',Date.now());
  local(ask,{fail:true});
  assert.deepEqual(read(),base);
});
test('a live offer expires locally and an old confirmation cannot revive it',t=>{
  const {f,local,run,db,ask}=fixture(t);
  const preview=local(ask).preview;
  local({...ask,action:'offerHandoff',preview,confirmed:true});
  const take=f.enter('agy','--local',{action:'previewTake',run});
  db.prepare('UPDATE handoffs SET expires=0 WHERE run=?').run(run);
  f.enter('agy','--local',{action:'acceptHandoff',run,preview:take.preview,confirmed:true},{fail:true});
  assert.equal(db.prepare('SELECT COUNT(*) n FROM handoffs').get().n,0);
  assert.equal(local({action:'checkpoint',run,progress:'ready',next:'check'}).stage,'working');
  assert.deepEqual(f.log(),[]);
});
