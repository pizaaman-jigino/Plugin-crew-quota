'use strict';
const test=require('node:test');
const {sandbox,assert,fs,path,sim,paid}=require('./fixtures.cjs');
function rig(t){
  const f=sandbox(t);f.install('install','all');
  function save(changes,scope='personal',opts={}){
    const request={action:'preview',changes,scope};
    const {token}=f.enter('codex','--assignments',request,opts);
    if(opts.fail)return;
    assert.ok(token);
    return f.enter('codex','--assignments',{...request,action:'save',token});
  }
  const plan=(data,env=paid,fail=false,h='codex',family)=>f.enter(h,'--plan',data,{env,fail,family});
  function start(input,env=paid,h='codex'){
    const go=(flag,d)=>f.enter(h,flag,d,{env});
    go('on');
    const p=go('--plan',input);
    const {run}=go('--local',{action:'begin',label:'分工实验'});
    return go('--active',{...input,run,preview:p.preview,...(input.work?{approval:p.work.approval}:{})});
  }
  return {f,save,plan,start};
}
const duty=(area,lead,review=[],never=[])=>({type:'rule',area,rule:{lead,review,never}});
test('preferred unavailable, review unavailable and ambiguous domains ask before any substitution, including on deep tasks',t=>{
  const {f,save,plan}=rig(t);
  save(duty('code',['claude','gemini']));
  const task='调试这段程序代码';
  const normal=plan({task,effort:'deep',allowPaid:true,adaptive:true});
  assert.deepEqual(normal.selected,['claude']);assert.deepEqual(normal.duties.alternates,['agy']);
  save({type:'channel',channel:'claude-code'});
  const held=plan({task,effort:'deep',allowPaid:true},{...paid,TEST_SIM:'no-claude'});
  assert.deepEqual(held.selected,[]);assert.deepEqual(held.duties.alternates,['agy']);
  assert.equal(held.reason,'preferred-unavailable');assert.equal(held.preview,undefined);
  assert.deepEqual(plan({task,members:['agy']}).selected,['agy']);
  save(duty('code',['gemini'],['claude']));
  assert.equal(plan({task},{TEST_SIM:'no-claude'}).reason,'reviewer-unavailable');
  assert.equal(plan({task:'帮我写代码并核算预算'}).reason,'ambiguous');
  assert.deepEqual(plan({task:'帮我写代码并核算预算',domain:'code'}).selected,['agy','claude']);
  assert.equal(plan({task:'润色这个通知'}).reason,'unassigned');
  assert.deepEqual(f.log(),[]);
});
test('host leads locally, independent reviewer still gets its proper role. No calls to the host or unselected same-family tool',t=>{
  const {f,save,plan}=rig(t);
  save(duty('design',['claude','gemini'],['codex']));
  const owner=plan({task:'润色书信'},sim,false,'claude');
  assert.deepEqual(owner.selected,['gpt']);assert.equal(owner.duties.hostLead,true);
  assert.deepEqual(owner.duties.review,['gpt']);
  assert.equal(plan({task:'润色标题'}).reason,'reviewer-unavailable');
  save(duty('design',['claude','gemini']));
  const solo=plan({task:'润色书信'},sim,false,'claude');
  assert.equal(solo.reason,'host-only');assert.equal(solo.preview,undefined);
  assert.deepEqual(f.log(),[]);
});
test('banned duties block all, explicit assignments, project overrides and domain relabeling',t=>{
  const {f,save,plan}=rig(t);
  save(duty('design',['gemini'],[],['claude','deepseek']));
  const task='润色一封信';
  assert.deepEqual(plan({task,route:'all',allowPaid:true}).selected,['agy']);
  for(const extra of [{members:['claude']},{members:['dsh'],allowPaid:true},{members:['claude'],domain:'ideas'}])
    plan({task,...extra},paid,true);
  save(duty('design',['claude']),'project',{fail:true});
  save(duty('ideas',['claude']),'project');
  assert.deepEqual(plan({task,domain:'ideas'}).selected,[]);
  save({type:'guide',answers:[['gemini'],{lead:['study']}]});
  plan({task:'请出题',members:['claude']},paid,true);
  assert.deepEqual(plan({task:'创意'}).selected,[]);
  assert.deepEqual(f.log(),[]);
});
test('paid primary, reviewer and quota ceiling never silently spend or promote an alternate',t=>{
  const {f,save,plan}=rig(t),task='计算预算';
  save(duty('numbers',['deepseek','gemini']));
  assert.equal(plan({task}).reason,'preferred-unavailable');
  assert.equal(plan({task,allowPaid:true}).paidRequests,1);
  save(duty('numbers',['gemini'],['deepseek']));
  assert.equal(plan({task}).reason,'reviewer-unavailable');
  assert.deepEqual(plan({task,allowPaid:true}).duties.review,['dsh']);
  const changes={maxPaidCalls:0};
  const p=f.enter('codex','--settings',{action:'preview',changes});
  f.enter('codex','--settings',{action:'save',changes,token:p.token});
  assert.equal(plan({task,allowPaid:true}).reason,'reviewer-unavailable');
  assert.deepEqual(f.log(),[]);
});
test('custom duties use local labels only. Simulated advisors receive separate writer and reviewer briefs',t=>{
  const {f,save,plan,start}=rig(t);
  save(duty('作品集',['gemini'],['claude']));
  const input={task:'用简短的话介绍春天',area:'作品集'};
  assert.equal(plan({task:input.task}).reason,'ambiguous');
  plan({...input,area:'没设置'},sim,true);
  const p=plan(input);
  assert.deepEqual(p.duties.lead,['agy']);assert.deepEqual(p.duties.review,['claude']);
  const out=start(input,{TEST_SIM:'duties'});
  assert.ok(out.replies.every(x=>x.status==='ok'));
  assert.deepEqual(f.log().sort(),['agy','claude']);
  assert.doesNotMatch(JSON.stringify(out),/作品集/);
});
test('cross-checked files retain duty order and reject swapped identities even when the caller asks',t=>{
  const {f,save,plan,start}=rig(t);
  save(duty('design',['codex'],['gemini']));
  const testFile="require('node:test')('draft',()=>require('node:assert').strictEqual(require('node:fs').readFileSync('title.txt','utf8'),'春游日记'));";
  fs.writeFileSync(path.join(f.cwd,'checks.test.cjs'),testFile);
  const item={id:'title',path:'title.txt',goal:'撰写春游标题',expect:[['has','春游']]};
  const work={files:[item],tests:[['node','--test','checks.test.cjs']]};
  const input={task:'润色春游标题',work};
  const file=plan(input,sim,false,'claude').work.files[0];
  assert.equal(file.owner,'gpt');assert.equal(file.reviewer,'agy');
  const swapped={files:[{...item,owner:'agy',reviewer:'gpt'}],tests:work.tests};
  for(const x of [{},{members:['agy','gpt']}])plan({...input,...x,work:swapped},sim,true,'claude');
  const r=start(input,{TEST_SIM:'work'},'claude');
  assert.equal(r.next,'planSteps');assert.deepEqual(f.log().sort(),['agy','gpt']);
});
test('manual reviewer cannot become the author; explicit work needs two independent people',t=>{
  const {save,plan}=rig(t);
  save(duty('design',['gemini'],['claude']));
  const only=plan({task:'润色标题',members:['claude']});
  assert.deepEqual(only.duties.lead,[]);assert.deepEqual(only.duties.review,['claude']);
  assert.equal(only.duties.hostLead,true);
  save(duty('design',['gemini']));
  const wait=plan({task:'润色标题',work:{files:[],tests:[]}});
  assert.equal(wait.reason,'needs-checker');assert.equal(wait.preview,undefined);
});
