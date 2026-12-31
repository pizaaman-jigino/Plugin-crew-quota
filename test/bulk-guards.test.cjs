'use strict';
const test=require('node:test');
const {sandbox,assert,paid}=require('./fixtures.cjs');
const {analyze,jobText}=require('../skills/crew/scripts/dsh-work.cjs');
const none={count:0,required:false,state:'none'};
const base={selected:['dsh'],workload:'bulk',domain:'general',effort:'standard',evidence:none};
const batches=['A1','B1'],risk='批量核对跨表冲突';
const analyzeTask=(task,opts={},plan={},settings={})=>analyze({task,dshBatches:batches,...opts},{...base,...plan},settings);
const review={task:risk,members:['dsh'],allowPaid:true,dshBatches:batches};
function sample(t){
  const f=sandbox(t);f.install('install','all');
  const call=(flag,data,opts={})=>f.enter('codex',flag,data,{env:paid,...opts});
  const change=(changes,scope)=>{
    const setting=scope?'--assignments':'--settings';
    const req={action:'preview',changes,scope};
    const {token}=call(setting,req);
    return call(setting,{...req,action:'save',token});
  };
  return {f,call,change};
}
test('splitting routine work does not inflate effort, reasoning, or buy a review',()=>{
  for(const dshBatches of [undefined,batches,Array.from({length:32},(_,i)=>'A'+i)]){
    const d=analyzeTask('批量提取标题，按编号排序',{dshBatches});
    assert.equal(d.reviewMode,'none');assert.equal(d.review,false);
    assert.equal(d.effort,'standard');assert.equal(d.reasoning,'low');
    assert.equal(d.requests,dshBatches?.length||1);
  }
});
test('risk and explicit review requests are shown separately. Never downgrade serious work',()=>{
  for(const task of [risk,'两批金额汇总并核算差额','Reconcile amounts across sheets','复杂计算和约束']){
    const d=analyzeTask(task);
    assert.equal(d.reviewMode,'risk');assert.equal(d.requests,3);assert.equal(d.review,true);
    assert.ok(['high','deep'].includes(d.effort));
  }
  const explicit=analyzeTask('提取各行编号',{dshReview:true});
  assert.equal(explicit.reviewMode,'requested');assert.equal(explicit.requests,3);
  assert.equal(analyzeTask(risk,{dshBatches:undefined}).review,true);
  assert.equal(analyzeTask(risk+'，不要复核').review,false);
  assert.equal(analyzeTask(risk+'，不需要再额外复核').review,false);
  assert.equal(analyzeTask('提取所有标题',{dshBatches:undefined},{effort:'deep'}).reviewMode,'risk');
  assert.throws(()=>analyzeTask(risk+'，最多调用一次'));
  assert.equal(analyzeTask(risk,{dshReview:false}).reviewMode,'local');
  assert.equal(analyzeTask(risk,{}, {}, {maxPaidCalls:2}).reviewMode,'local');
  assert.equal(analyzeTask(risk,{}, {}, {maxPaidCalls:3}).reviewMode,'risk');
  assert.throws(()=>analyzeTask(risk+'，只调用一次'));
  assert.throws(()=>analyzeTask('整理清单，禁止复核',{dshReview:true}));
  assert.equal(analyzeTask(risk+'，只调用一次',{dshBatches:undefined}).requests,1);
});
test('paid follow-up never replaces a separate reviewer or changes a review-only role',()=>{
  for(const duties of [{lead:['dsh'],review:['agy']},{lead:['claude'],review:['dsh']}]){
    const dsh=analyzeTask(risk,{},{duties});
    assert.equal(dsh.reviewMode,'assigned');assert.equal(dsh.requests,2);
    const prompt=jobText({...base,duties,dsh},1,false,'dsh');
    if(duties.review.includes('dsh'))assert.match(prompt,/仅按复核职责/);
    else assert.match(prompt,/保留原编号/);
  }
});
test('the snapshot distinguishes first-pass spend, reserved review, denial and no permission',t=>{
  const {f,call,change}=sample(t);
  const p=call('--plan',review);
  assert.deepEqual([p.calls.initial,p.calls.paidInitial,p.calls.followUp,p.calls.paidMax,p.paidRequests],[2,2,1,3,3]);
  change({maxPaidCalls:2});
  const q=call('--plan',review);
  assert.equal(q.dsh.reviewMode,'local');assert.equal(q.paidRequests,2);
  assert.notEqual(q.preview,p.preview);
  call('--plan',{...review,dshReview:true},{fail:true});
  change({maxPaidCalls:1});
  call('--plan',review,{fail:true});
  change({maxPaidCalls:0});
  call('--plan',review,{fail:true});
  const free=call('--plan',{task:'批量提取80份架构设计文档的标题，按编号排序',allowPaid:true});
  assert.equal(free.calls.paidMax,0);assert.ok(!free.selected.includes('dsh'));
  assert.deepEqual(f.log(),[]);
});
test('an unconfigured area or an explicit skip cannot silently start the paid default',t=>{
  const {f,call,change}=sample(t);
  const input={task:'整理100条界面设计反馈',allowPaid:true};
  change({type:'skip'},'personal');
  assert.deepEqual(call('--plan',input).selected,[]);
  change({type:'rule',area:'design',rule:{lead:['claude'],never:['deepseek']}},'personal');
  const view=call('--plan',input);
  assert.deepEqual(view.selected,['claude']);assert.equal(view.paidRequests,0);
  call('--plan',{...input,dshMaterial:'红色'}, {fail:true});
  const unknown=call('--plan',{...input,task:'批量整理80段摘录'});
  assert.equal(unknown.duties.needsChoice,true);assert.equal(unknown.calls.paidMax,0);
  assert.deepEqual(f.log(),[]);
});
test('an explicit custom area can put the bulk writer first without changing other projects',t=>{
  const {f,call,change}=sample(t);
  change({type:'rule',area:'批量整理',rule:{lead:['deepseek']}},'project');
  const item={task:'批量整理80条记录',area:'批量整理',allowPaid:true};
  const p=call('--plan',item);
  assert.equal(p.duties.scope,'project');assert.deepEqual(p.selected,['dsh']);
  const q=call('--plan',{...item,allowPaid:false});
  assert.equal(q.duties.needsChoice,true);assert.equal(q.preview,undefined);
  const elsewhere=require('node:path').join(f.dir,'other');require('node:fs').mkdirSync(elsewhere);
  call('--plan',item,{cwd:elsewhere,fail:true});
  assert.deepEqual(f.log(),[]);
});
