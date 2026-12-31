'use strict';
const test=require('node:test');
const {sandbox,assert,paid,fs,path}=require('./fixtures.cjs');
const {DatabaseSync}=require('node:sqlite');
const {projectKey}=require('../skills/crew/scripts/project.cjs');
test('one run moves Codex → Claude Code → AGY. No invitations, memory or old approvals travel in a card',t=>{
  const f=sandbox(t);f.install('install','all');
  const call=(h,op,d,fail=false)=>f.enter(h,op,d,{env:{...paid,TEST_SIM:'private-notes'},family:h==='agy'?'gemini':undefined,fail});
  const local=(h,action,data={},fail=false)=>call(h,'--local',{action,...data},fail);
  const change={op:'put',kind:'term',topic:'内部示例词',body:'MEMORYNOTE 只用于本机核对。'};
  const save=local('codex','previewMemory',{change});
  local('codex','saveMemory',{change,confirmed:true,preview:save.preview});
  const {run}=local('codex','begin',{label:'Book club'});
  local('codex','checkpoint',{run,progress:'Outline drafted',next:'choose date'});
  function handoff(h,to){
    const a={run,to,card:{goal:'Plan',done:'LOCALCARD',next:'Check'}};
    const p=local(h,'previewHandoff',a);
    assert.doesNotMatch(JSON.stringify(p),/MEMORYNOTE|内部示例词/);
    local(h,'offerHandoff',{...a,preview:p.preview,confirmed:true});
    const take=local(to,'previewTake',{run});
    const r=local(to,'acceptHandoff',{run,preview:take.preview,confirmed:true});
    assert.equal(r.run,run);assert.equal(r.card.done,'LOCALCARD');
    assert.equal(call(to,'status').active,false);
    local(h,'finish',{run,progress:'stop' },true);
  }
  handoff('codex','claude');
  const tiny=call('claude','--plan',{task:'请翻译这句短语'});
  assert.equal(tiny.calls.max,0);assert.equal(tiny.preview,undefined);
  assert.equal(local('claude','recall',{query:'内部示例词'}).items[0].body,change.body);
  handoff('claude','agy');
  const s=local('agy','status',{run});
  assert.equal(s.progress,'Outline drafted');
  assert.deepEqual(f.log(),[]);
  const data={task:'核算活动安排',members:['gpt','dsh'],allowPaid:true};
  const p=call('agy','--plan',data);
  assert.equal(p.calls.initial,2);
  assert.doesNotMatch(JSON.stringify(p),/内部示例词|LOCALCARD|MEMORYNOTE/);
  call('agy','on');
  call('agy','--active',{...data,run,preview:p.preview},true);
  assert.deepEqual(f.log(),[]);
  local('agy','finish',{run,progress:'已完成'});
  const other=local('agy','begin',{label:'New consultation'});
  const response=call('agy','--active',{...data,run:other.run,preview:p.preview});
  assert.equal(response.replies.every(r=>r.status==='ok'),true);
  assert.deepEqual(f.log().sort(),['dsh','gpt']);
  const quota=f.quota('codex','--usage','--project',other.run);
  assert.equal(quota.last.members.dsh.records,1);assert.equal(quota.last.members.gpt.records,1);
  assert.doesNotMatch(JSON.stringify(quota),/内部示例词|LOCALCARD|MEMORYNOTE/);
  const file=path.join(f.home,'.crew-quota','state','v1',projectKey(f.cwd),'project.sqlite');
  const db=new DatabaseSync(file,{readOnly:true});
  try{
    assert.equal(db.prepare('SELECT COUNT(*) n FROM handoffs').get().n,0);
    assert.doesNotMatch(db.prepare('SELECT data FROM runs WHERE id=?').get(run).data,/LOCALCARD|MEMORYNOTE/);
  }finally{db.close();}
  assert.equal(fs.readdirSync(f.cwd).length,0);
});
