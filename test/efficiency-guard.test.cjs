'use strict';
const test=require('node:test');
const {sandbox,assert,paid,path,fs}=require('./fixtures.cjs');
test('call menu can cancel or override calls without editing the advisor list',t=>{
  const f=sandbox(t);f.install('install','all');
  const wizard=(lines,project=false)=>f.invoke([path.join(f.root,'install.cjs'),'roles',...(project?['--project']:[])],
    undefined,{raw:true,stdin:lines.join('\n')+'\n'});
  const state=()=>f.enter('claude','--assignments',{action:'show'});
  const start=state();
  assert.match(wizard(['5','2','n']),/Assignments unchanged/);
  assert.deepEqual(state(),start);
  assert.match(wizard(['5','2','y']),/Economy/);
  assert.equal(state().efficiency,'economy');
  assert.match(wizard(['5','3','y'],true),/Suggest only/);
  assert.equal(state().efficiencySource,'project');
  assert.equal(state().efficiency,'suggest');
  assert.deepEqual(state().personal.rules,start.personal.rules);
  assert.match(wizard(['5','4','y'],true),/Saved/);
  assert.equal(state().efficiency,'economy');assert.deepEqual(f.log(),[]);
});
test('recent first-request median is isolated by project, category and effort; failed or missing usage stays unknown',t=>{
  const f=sandbox(t);f.install('install','all');
  const call=(flag,d,options)=>f.enter('codex',flag,d,{env:paid,...options});
  const other=path.join(f.dir,'other');fs.mkdirSync(other);
  const base={task:'整理本次清单',members:['dsh'],allowPaid:true};
  call('on');
  const ref=(d=base,opts)=>call('--plan',d,opts).reference;
  assert.equal(ref().byAdvisor.dsh.medianTokens,null);
  for(let i=0;i<4;i++){
    const input={...base,task:base.task+' '+String(i)};
    const {run}=call('--local',{action:'begin',label:'资料整理'});
    const {preview}=call('--plan',input);
    call('--active',{...input,run,preview},i===0?{env:{...paid,TEST_SIM:'short'}}:undefined);
    call('--local',{action:'finish',run,progress:'已检查'});
    if(i<3)assert.equal(ref().byAdvisor.dsh.medianTokens,null);
  }
  const current=ref();
  assert.equal(current.basis,'project-first-request');
  assert.deepEqual(current.byAdvisor.dsh,{samples:3,medianTokens:1500});
  assert.equal(ref(base,{cwd:other}).byAdvisor.dsh.samples,0);
  assert.equal(ref({...base,effort:'deep'}).byAdvisor.dsh.samples,0);
  assert.equal(ref({...base,domain:'review'}).byAdvisor.dsh.samples,0);
  assert.equal(ref({...base,adaptive:false}),undefined);
  assert.equal(ref({...base,dshBatches:['甲','乙']}),undefined);
  assert.doesNotMatch(JSON.stringify(current),/资料|清单|核对|private|simulat/i);
  assert.equal(f.log().length,4);
});
test('never sacrifice a user-requested follow-up, including when it exceeds a budget',t=>{
  const f=sandbox(t);f.install('install','all');
  const call=(flag,d,fail=false)=>f.enter('codex',flag,d,{env:paid,fail});
  const changes={maxPaidCalls:1};
  const {token}=call('--settings',{action:'preview',changes});
  call('--settings',{action:'save',changes,token});
  const input={task:'改写提醒',members:['dsh'],allowPaid:true,efficiency:'economy'};
  assert.equal(call('--plan',input).calls.paidMax,1);
  assert.match(call('--plan',{...input,dshReview:true},true),/DeepSeek call limit/);
  assert.match(call('--plan',{...input,dshBatches:['A','B']},true),/DeepSeek call limit/);
  call('--plan',{...input,allowPaid:false},true);
  assert.deepEqual(f.log(),[]);
});
test('the call preview identifies the pending first-party account decision without starting its CLI',t=>{
  const f=sandbox(t);f.install('install','all');
  const req={action:'preview',changes:{type:'channel',channel:'claude-code'}};
  const {token}=f.enter('codex','--assignments',req);
  f.enter('codex','--assignments',{...req,action:'save',token});
  const draft={task:'润色这句通知',members:['claude']};
  const a=f.enter('codex','--plan',draft,{env:paid});
  const b=f.enter('codex','--plan',{...draft,allowClaudeCode:true},{env:paid});
  assert.equal(a.calls.held,'confirm-claude-code');assert.equal(b.calls.held,null);
  assert.equal(b.calls.initial,1);assert.notEqual(b.preview,a.preview);
  assert.deepEqual(f.log(),[]);
});
