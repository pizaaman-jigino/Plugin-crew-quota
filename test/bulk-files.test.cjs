'use strict';
const test=require('node:test');
const {sandbox,assert,paid,fs,path}=require('./fixtures.cjs');
const {select}=require('../skills/crew/scripts/routing.cjs');
const roster=['agy','claude','dsh'].map(id=>({id}));
const none={required:false,state:'none',count:0};
const files=[{id:'first',path:'first.txt',goal:'第一份必须为红',expect:[['has','红']]},
  {id:'second',path:'second.md',goal:'第二份必须为蓝',expect:[['has','蓝']]}];
const tests=[['node','--test','checks.test.cjs']];
const input={task:'把100条记录按编号去重，分成两份',allowPaid:true,work:{files,tests}};
function env(t){
  const f=sandbox(t);f.install('install','all');
  const call=(flag,data,opts={})=>f.enter('codex',flag,data,{env:{...paid,TEST_SIM:'bulk-files'},...opts});
  const code="const fs=require('node:fs'),a=require('node:assert/strict');require('node:test')('both files',()=>{a.equal(fs.readFileSync('first.txt','utf8'),'红');a.equal(fs.readFileSync('second.md','utf8'),'蓝')});";
  fs.writeFileSync(path.join(f.cwd,'checks.test.cjs'),code);
  const save=rule=>{
    const data={action:'preview',scope:'personal',changes:{type:'rule',area:'general',rule}};
    const {token}=call('--assignments',data);
    call('--assignments',{...data,action:'save',token});
  };
  return {f,call,save};
}
test('default text and data files use one batch writer and one subscription checker',t=>{
  const {f,call}=env(t);const p=call('--plan',input);
  assert.equal(p.batchOwner,'dsh');
  assert.deepEqual(p.selected,['claude','dsh']);
  assert.deepEqual(p.work.files.map(x=>[x.owner,x.reviewer]),[['dsh','claude'],['dsh','claude']]);
  const wider=call('--plan',{...input,geminiMode:'medium'});
  assert.deepEqual(wider.selected,['agy','dsh']);
  assert.deepEqual(wider.work.files.map(x=>[x.owner,x.reviewer]),[['dsh','agy'],['dsh','agy']]);
  assert.equal(p.calls.initial,2);assert.equal(p.calls.paidMax,1);assert.equal(p.dsh.reviewMode,'assigned');
  assert.equal(p.calls.held,'setup');
  const manual=call('--plan',{...input,members:['claude','agy'],work:{tests,files:files.map(x=>({...x,owner:'claude',reviewer:'agy'}))}});
  assert.equal(manual.batchOwner,undefined);
  const text=call('--plan',{...input,workload:'bulk',allowPaid:false});
  assert.equal(text.calls.paidMax,0);assert.ok(text.work.files.every(x=>x.owner!==x.reviewer));
  const pinned=call('--plan',{...input,workload:'bulk',members:['claude','dsh'],
    work:{tests,files:files.map(x=>({...x,owner:'claude',reviewer:'dsh'}))}});
  assert.ok(pinned.work.files.every(x=>x.owner==='claude'&&x.reviewer==='dsh'));
  call('--plan',{...input,workload:'bulk',work:{tests,files:[{...files[0],path:'code.js'}]}},{fail:true});
  assert.equal(manual.calls.paidMax,0);assert.ok(manual.work.files.every(x=>x.owner==='claude'));
  assert.deepEqual(f.log(),[]);
});
test('sensitive file types, explicit roles and design work are not auto-pinned to DSH',()=>{
  const choose=(f,task=input.task,opts={})=>select({...input,task,work:{files:[f],tests},...opts},roster,'standard',none);
  for(const file of [{path:'first.js'},{path:'style.css'},{path:'first.csv',owner:'agy'},{path:'file.md',reviewer:'claude'}]){
    assert.equal(choose(file).batchOwner,undefined);
  }
  for(const path of ['a.md','b.csv','c.json','d.TXT'])assert.equal(choose({path}).batchOwner,'dsh');
  assert.equal(choose(files[0],input.task+'，再设计新界面').batchOwner,undefined);
  assert.equal(choose(files[0],input.task,{allowPaid:false}).metered,false);
  assert.equal(choose(files[0],input.task,{members:['agy','dsh']}).batchOwner,undefined);
  assert.equal(choose({...files[0],goal:input.task},'给一封信润色').metered,false);
});
test('work needs an independent checker, an unchanged preview and separate local acceptance',t=>{
  const {f,call,save}=env(t);call('on');
  save({lead:['deepseek'],review:['gemini']});
  const d={...input,domain:'general'};
  const p=call('--plan',d);
  assert.equal(p.dsh.reviewMode,'assigned');
  assert.equal(p.batchOwner,'dsh');assert.equal(p.calls.held,null);
  assert.deepEqual(p.duties.review,['agy']);assert.equal(p.calls.max,2);
  const {run}=call('--local',{action:'begin',label:'核对两份输出'});
  const payload={...d,run,preview:p.preview,approval:p.work.approval};
  call('--active',{...payload,approval:'stale'},{fail:true});
  assert.deepEqual(f.log(),[]);
  const result=call('--active',payload);
  assert.equal(result.next,'planSteps');
  assert.deepEqual(f.log().sort(),['agy','dsh']);
  assert.ok(!fs.existsSync(path.join(f.cwd,'first.txt')));
  const ready=call('--local',{action:'planSteps',run,tests});
  assert.equal(ready.ready,true);
  const completed=call('--local',{action:'advance',run,tests,approval:ready.approval});
  assert.equal(completed.stage,'verified');
  assert.equal(fs.readFileSync(path.join(f.cwd,'first.txt'),'utf8'),'红');
  assert.equal(fs.readFileSync(path.join(f.cwd,'second.md'),'utf8'),'蓝');
  assert.equal(f.quota('codex','--usage','--project',run).last.members.dsh.records,1);
  assert.deepEqual(f.log().sort(),['agy','dsh']);
});
test('cannot silently add a checker to a saved lead or combine different delivery modes',t=>{
  const {f,call,save}=env(t);
  for(const extra of [{dshMaterial:'A1'},{dshBatches:['A1','A2']},{dshReview:true}])
    call('--plan',{...input,...extra},{fail:true});
  save({lead:['deepseek']});
  const view=call('--plan',{...input,domain:'general'});
  assert.equal(view.reason,'needs-checker');assert.ok(view.duties.needsChoice);assert.equal(view.preview,undefined);
  assert.deepEqual(f.log(),[]);
});
test('bad data from the writer never reaches either local file, no automatic resubmission',t=>{
  const {f,call,save}=env(t);
  call('on');save({lead:['deepseek'],review:['gemini']});
  const d={...input,domain:'general'};
  const p=call('--plan',d);
  const {run}=call('--local',{action:'begin',label:'故意出错'});
  const runData={...d,run,preview:p.preview,approval:p.work.approval};
  call('--active',runData,{env:{...paid,TEST_SIM:'bulk-files-bad'}});
  const ready=call('--local',{action:'planSteps',run,tests});
  assert.equal(ready.ready,false);
  assert.ok(!ready.approval);
  for(const item of files)assert.ok(!fs.existsSync(path.join(f.cwd,item.path)));
  assert.deepEqual(f.log().sort(),['agy','dsh']);
});
