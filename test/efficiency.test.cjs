'use strict';
const test=require('node:test');
const {sandbox,assert,path,fs,paid}=require('./fixtures.cjs');
function demo(t){
  const f=sandbox(t);f.install('install','all');
  const plan=(d,opts={})=>f.enter('codex','--plan',d,{env:paid,...opts});
  const save=(changes,scope='personal')=>{
    const req={scope,action:'preview',changes};
    const {token}=f.enter('codex','--assignments',req);
    return f.enter('codex','--assignments',{...req,action:'save',token});
  };
  return {f,plan,save};
}
test('balanced skips only optional small work, with no hidden invitation or request',t=>{
  const {f,plan}=demo(t);
  for(const task of ['帮我润色这句话','请把这句话改成英文','精简这条通知','Please rewrite this sentence.','Translate one sentence to Chinese.']){
    const p=plan({task,context:'周三午后见。'});
    assert.equal(p.efficiency.mode,'balanced');assert.equal(p.efficiency.decision,'host-only',task);
    assert.equal(p.calls.initial,0);assert.equal(p.calls.max,0);assert.equal(p.calls.paidMax,0);
    assert.equal(p.preview,undefined);assert.ok(p.efficiency.optional.length);
    assert.equal(p.setupPending,undefined);assert.deepEqual(p.selected,[]);
  }
  const normal=plan({task:'润色这句话',efficiency:'suggest'});
  assert.equal(normal.efficiency.decision,'offer-host');assert.ok(normal.preview);
  assert.equal(normal.calls.held,'setup');
  assert.equal(normal.calls.optional,normal.calls.initial);
  const {run}=f.enter('codex','--local',{action:'begin',label:'一句话'});
  f.enter('codex','on');
  f.enter('codex','--active',{task:'润色这句话',run,preview:normal.preview},{env:paid,fail:true});
  for(const data of [{task:'改写这条通知',members:['agy']},{task:'翻译短句',route:'all'},
    {task:'润色发布公告并复核风险'},{task:'改写合同'},{task:'Translate and verify the dose.'},
    {task:'改写这句',effort:'deep'},{task:'把这段代码改成英文'},{task:'润色这条',context:'长'.repeat(421)}]){
    const p=plan(data);
    assert.equal(p.efficiency.decision,'keep');assert.ok(p.calls.max>=1);
  }
  plan({task:'润色通知',efficiency:'skip-paid'},{fail:true});
  assert.deepEqual(f.log(),[]);
});
test('personal, project and one-off scope across apps, independent of role reset',t=>{
  const {f,plan,save}=demo(t);
  const other=path.join(f.dir,'unrelated');fs.mkdirSync(other);
  const set=mode=>({type:'efficiency',mode});
  save(set('suggest'));
  const task='润色这句话';
  const local=save(set('balanced'),'project');
  assert.equal(local.efficiencySource,'project');
  assert.equal(f.enter('claude','--plan',{task},{env:paid}).efficiency.decision,'host-only');
  assert.equal(f.enter('agy','--plan',{task},{cwd:other,family:'gemini',env:paid}).efficiency.decision,'offer-host');
  assert.equal(plan({task,efficiency:'suggest'}).efficiency.source,'once');
  assert.equal(plan({task}).efficiency.mode,'balanced');
  save({type:'reset'},'project');
  assert.equal(plan({task}).efficiency.mode,'balanced');
  save(set('inherit'),'project');
  assert.equal(plan({task}).efficiency.mode,'suggest');
  save(set('economy'));
  assert.equal(plan({task:'概括这条通知'}).efficiency.decision,'host-only');
  assert.equal(plan({task:'概括这条通知',efficiency:'balanced'}).efficiency.decision,'keep');
  const d={task,members:['agy']},p=plan(d);
  save(set('inherit'));
  const {run}=f.enter('codex','--local',{action:'begin',label:'改动前确认'});
  f.enter('codex','on');
  f.enter('codex','--active',{...d,run,preview:p.preview},{env:paid,fail:true});
  assert.equal(plan(d).efficiency.source,'default');
  assert.deepEqual(f.log(),[]);
});
test('a short edit with a saved lead and reviewer keeps both. A missing reviewer stays blocked',t=>{
  const {f,plan,save}=demo(t);
  save({type:'rule',area:'design',rule:{lead:['claude'],review:['deepseek']}});
  const task='润色这句通知';
  const held=plan({task});
  assert.equal(held.reason,'reviewer-unavailable');
  assert.equal(held.calls.held,'choose-roles');assert.equal(held.calls.max,0);assert.ok(!held.preview);
  for(const efficiency of ['balanced','economy','suggest']){
    const p=plan({task,efficiency,allowPaid:true});
    assert.deepEqual(p.selected,['claude','dsh']);assert.equal(p.paidRequests,1);
    assert.equal(p.calls.max,2);assert.equal(p.calls.paidInitial,1);
    assert.deepEqual(p.duties.review,['dsh']);assert.equal(p.efficiency.decision,'keep');
  }
  assert.deepEqual(f.log(),[]);
});
test('one subscription plus two paid batches plus a separate review account for four potential requests',t=>{
  const {f,plan}=demo(t);
  const task='整理两批报名名单';
  const input={task,members:['agy','dsh'],dshBatches:['甲组两人','乙组三人'],dshReview:true,allowPaid:true};
  const p=plan(input);
  assert.deepEqual(p.calls,{initial:3,followUp:1,max:4,paidInitial:2,paidMax:3,byAdvisor:{agy:1,dsh:2},held:null,optional:0});
  assert.equal(p.paidRequests,3);assert.deepEqual(f.log(),[]);
  const {run}=f.enter('codex','--local',{action:'begin',label:'名单'});
  f.enter('codex','on');
  const first=f.enter('codex','--active',{...input,run,preview:p.preview},{env:paid});
  assert.deepEqual(first.plan.calls,p.calls);assert.equal(f.log().length,3);
  assert.equal(f.quota('agy','--usage','--project',run).last.members.dsh.records,2);
  f.enter('codex','--review',{task,run,allowPaid:true,draft:'共五人，分两组'},{env:paid});
  assert.equal(f.log().length,p.calls.max);
  const last=f.quota('claude','--usage','--project',run).last;
  assert.equal(last.members.dsh.records,p.calls.paidMax);assert.equal(last.members.agy.records,1);
  assert.equal(last.members.dsh.tokens,4500);
});
