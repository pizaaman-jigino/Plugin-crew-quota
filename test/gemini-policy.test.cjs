'use strict';
const test=require('node:test');
const {sandbox,sim,paid,assert,fs,path,root}=require('./fixtures.cjs');
const medium='gemini-4-neon-medium',carbon='gemini-4-carbon-high',opus='claude-opus-5-5-high';
function setup(t){
  const f=sandbox(t);f.install('install','all');
  const call=(flag,data,extra={})=>f.enter('codex',flag,data,{env:sim,...extra});
  const roles=(data,opts)=>call('--assignments',data,opts);
  const set=(changes,scope='personal')=>{
    const r={action:'preview',scope,changes},v=roles(r);
    assert.equal(v.ready,true);
    return roles({...r,action:'save',token:v.token});
  };
  const legacy=()=>{
    const changes={style:'brief'},preview=call('--settings',{action:'preview',changes});
    call('--settings',{action:'save',changes,token:preview.token});
  };
  const begin=()=>call('--local',{action:'begin',label:'Synthetic task'}).run;
  return {f,call,set,legacy,begin};
}
const mixed={task:'先头脑风暴三个玩法方向，再做复杂架构设计与深度复核',effort:'deep'};
test('a word cap keeps one Medium creative slot with paid advisors available',t=>{
  const {call,legacy}=setup(t);
  legacy();
  const input={"task":"为虚构的校园夜读活动发散三种完全不同的互动创意。每种只写一个名字和一句玩法，合计不超过120个汉字。不调用工具。","domain":"ideas","route":"auto","effort":"standard","allowPaid":false};
  for(const allowPaid of [false,true]){
    const p=call('--plan',{...input,allowPaid},{env:paid});
    assert.deepEqual(p.selected,['agy']);assert.equal(p.calls.initial,1);
    assert.equal(p.calls.paidMax,0);assert.equal(p.gemini.profile,'creative');
    assert.equal(p.gemini.model,medium);assert.equal(p.calls.held,null);
  }
});
test('simulated delivery pins Neon Medium while Claude keeps Opus High, then reads independent receipts',t=>{
  const {f,call,legacy,begin}=setup(t);
  assert.equal(call('--plan',mixed).calls.held,'setup');
  assert.equal(call('--check').geminiMode,'creative');
  legacy();call('on');
  const run=begin(),p=call('--plan',mixed);
  assert.deepEqual(p.selected,['agy','claude']);assert.equal(p.calls.initial,2);assert.equal(p.calls.paidMax,0);
  assert.equal(p.calls.held,null);assert.equal(p.gemini.model,medium);assert.equal(p.gemini.role,'ideas');
  const args={run,...mixed,preview:p.preview};
  call('--active',{...args,geminiMode:'adaptive'},{fail:true});assert.deepEqual(f.log(),[]);
  const replies=call('--active',args,{env:{TEST_SIM:'idea-split'}}).replies;
  assert.deepEqual(replies.map(x=>x.status),['ok','ok']);
  for(const [id,model] of [['agy',medium],['claude',opus]]){
    const v=replies.find(x=>x.id===id);
    assert.equal(v.requestedModel,model);assert.equal(v.execution.confirmed,model);
    assert.equal(v.execution.phase,'result');assert.ok(v.execution.elapsedMs>=v.execution.startupMs);
    assert.equal(v.execution.sent,true);
  }
  assert.deepEqual(f.log().sort(),['agy','claude']);
  const out=f.quota('codex','--usage','--project',run);
  for(const id of ['agy','claude']){
    const m=out.last.members[id];assert.equal(m.records,1);assert.equal(m.tokens,30);assert.equal(m.execution.verified,1);
    assert.equal(m.execution.detail.profile,id==='agy'?'creative':'standard');
  }
});
test('creative restrictions apply to automatic routing in three apps and do not allow self-recursion',t=>{
  const {f,legacy}=setup(t);legacy();
  const task={task:'深度推理并排查数据库死锁'};
  for(const [app,family,ids] of [['codex',undefined,['claude']],['claude',undefined,['gpt']],['agy','gemini',['gpt']],['agy','claude',['gpt']]]){
    const p=f.enter(app,'--plan',task,{family,env:paid});
    assert.deepEqual(p.selected,ids);assert.equal(p.calls.paidMax,0);assert.equal(p.gemini.role,'off');
  }
  assert.deepEqual(f.log(),[]);
});
test('personal, project and one-off choices cannot change existing duties or bypass previews',t=>{
  const {f,call,set,legacy,begin}=setup(t);legacy();call('on');const run=begin();
  const p=call('--plan',mixed);
  const personal=set({type:'gemini',mode:'adaptive'});
  assert.equal(personal.geminiSource,'personal');
  assert.equal(f.enter('claude','--assignments',{action:'show'}).geminiMode,'adaptive');
  assert.equal(call('--plan',mixed).modelChoice,carbon);
  call('--active',{...mixed,run,preview:p.preview},{fail:true});
  const project=set({type:'gemini',mode:'medium'},'project');assert.equal(project.geminiSource,'project');
  const other=path.join(f.dir,'other-project');fs.mkdirSync(other);
  assert.equal(call('--plan',mixed,{cwd:other}).modelChoice,carbon);
  assert.equal(call('--plan',mixed).gemini.source,'project');
  assert.equal(call('--plan',mixed).modelChoice,medium);
  assert.equal(call('--plan',{...mixed,geminiMode:'adaptive'}).modelChoice,carbon);
  assert.equal(call('--plan',mixed).modelChoice,medium);
  assert.equal(set({type:'reset'},'project').geminiMode,'medium');
  assert.equal(set({type:'gemini',mode:'inherit'},'project').geminiMode,'adaptive');
  assert.equal(set({type:'gemini',mode:'inherit'}).geminiMode,'creative');
  set({type:'rule',area:'code',rule:{lead:['claude'],review:['gemini']}});
  const input={task:'复杂架构设计',domain:'code',effort:'deep'};
  const plan=call('--plan',input);
  assert.deepEqual(plan.duties.review,['agy']);assert.equal(plan.gemini.role,'review');
  assert.equal(plan.gemini.model,medium);
  for(const mode of ['auto',42,null,{},'all'])call('--assignments',{action:'preview',changes:{type:'gemini',mode}},{fail:true});
  call('--plan',{...mixed,geminiMode:'invalid'},{fail:true});
  assert.deepEqual(f.log(),[]);
});
test('the opt-in wider mode gets the selected model and handshakes fail closed',t=>{
  const {call,begin,f}=setup(t);call('on');
  const task={task:'审查一份虚构资料',members:['agy'],effort:'deep',geminiMode:'adaptive'};
  const run=begin(),approved=call('--plan',task);
  const ok=call('--active',{...task,run,preview:approved.preview}).replies[0];
  assert.equal(ok.execution.confirmed,carbon);
  const next={...task,task:'分析另一份资料',geminiMode:'medium'};
  const q=call('--plan',next);
  const held=call('--active',{...next,run:begin(),preview:q.preview},{env:{TEST_SIM:'wrong-model'}}).replies[0];
  assert.equal(held.requestedModel,medium);assert.equal(held.execution.sent,false);
  assert.equal(held.issue,'AGY_SELECTION');assert.equal(held.retry,false);
  assert.deepEqual(f.log(),['agy','agy']);
});
test('bilingual assignment menu previews and saves only when confirmed',t=>{
  const {f,call}=setup(t);
  const enter=(answers)=>{
    const menu=path.join(root,'lib/assignment-menu.cjs');
    return f.invoke(['-e',"const values="+JSON.stringify(answers)+";require("+JSON.stringify(menu)+").menu(()=>values.shift(),'personal')"],null,{raw:true});
  };
  const text=enter(['6','3','n']);assert.match(text,/创意发散/);assert.match(text,/scale with difficulty/);
  assert.equal(call('--check').geminiMode,'creative');
  enter(['6','3','y']);assert.equal(call('--check').geminiMode,'adaptive');
  enter(['6','2','y']);assert.equal(call('--check').geminiMode,'medium');
  enter(['6','4','y']);assert.equal(call('--check').geminiMode,'creative');assert.deepEqual(f.log(),[]);
});
