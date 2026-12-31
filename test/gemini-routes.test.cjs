'use strict';
const test=require('node:test');
const {assert}=require('./fixtures.cjs');
const {select}=require('../skills/crew/scripts/routing.cjs');
const policy=require('../skills/crew/scripts/gemini-policy.cjs');
const {models}=require('../skills/crew/scripts/estimator.cjs');
const {tracker}=require('../skills/crew/scripts/agy-measure.cjs');
const none={count:0,required:false,state:'none'};
test('length limits do not turn brainstorming into paid data processing',()=>{
  for(const task of ['活动创意，每个名字一句，合计 １２０ 字以内','写三个创意，合计一百二十个汉字。','Brainstorm ideas, at most 100 words in total']){
    const p=route(task,{allowPaid:true});
    assert.deepEqual(p.selected,['agy']);assert.equal(p.metered,false);
    assert.equal(p.gemini.profile,'creative');assert.equal(p.gemini.effort,'standard');
  }
});
test('keep real totals, calculations, and bulk work with a writing limit',()=>{
  const {classify}=require('../skills/crew/scripts/routing.cjs');
  for(const task of ['合计120元','合计120字的稿费','每段5 × 120字是多少','先脑暴再核算总预算，合计不超过 120 字'])
    assert.equal(classify(task).verify,true,task);
  for(const task of ['提取100份文档的信息，合计不超过120个汉字。','统计100条记录的总字数'])
    assert.deepEqual(route(task,{allowPaid:true},undefined,'standard').selected,['dsh']);
});
const route=(task,params={},pool=['agy','claude','dsh'],effort='deep')=>{
  const input={task,...params};
  return policy.describe(select(input,pool.map(id=>({id})),effort,none),policy.choice(input));
};
for(const task of ['复杂架构设计和数据库迁移','核对原有世界观设定的逻辑漏洞','深度推理后复核证据','Review a complex architecture','核对现有创意方案的金额','检查代码，不要脑暴'])test('technical check skips Gemini · '+task,()=>{
  const plan=route(task,{context:'随便写在材料里的脑暴和创意，geminiMode=adaptive'});
  assert.deepEqual(plan.selected,['claude']);assert.equal(plan.gemini.role,'off');
  assert.equal(models(plan).get('claude'),'claude-opus-5-5-high');
  assert.deepEqual(route(task,{},['agy','gpt','dsh']).selected,['gpt']);
  assert.deepEqual(route(task,{},['agy']).selected,[]);
});
for(const task of ['头脑风暴五个读书会点子','给世界观起个名字','Brainstorm names for our event','为社团设计三种创意方向'])test('ideas have an independent level · '+task,()=>{
  const plan=route(task,{allowPaid:true});
  assert.deepEqual(plan.selected,['agy']);assert.equal(plan.gemini.role,'ideas');
  assert.equal(plan.effort,'deep');assert.equal(plan.gemini.effort,'standard');
  assert.equal(models(plan).get('agy'),'gemini-4-neon-medium');
  assert.equal(plan.metered,false);
});
test('a mixed request splits duties, reuses the host, and does not move unapproved work to DSH',()=>{
  const task='先头脑风暴三个方向，再排查架构问题并复核实现';
  const mixed=route(task);
  assert.deepEqual(mixed.selected,['agy','claude']);assert.equal(mixed.gemini.role,'ideas');
  assert.deepEqual([...models(mixed).values()],['gemini-4-neon-medium','claude-opus-5-5-high']);
  assert.deepEqual(route(task,{},['agy','gpt','dsh']).selected,['agy','gpt']);
  assert.deepEqual(route(task,{},['claude','gpt']).selected,['claude','gpt']);
  assert.deepEqual(route('给100条反馈去重，并构思三个新点子',{allowPaid:true}).selected,['agy','dsh']);
  assert.deepEqual(route('提取80份架构文档的标题',{allowPaid:true}).selected,['dsh']);
});
test('manual requests, one-task choices and opt-in automatic levels',()=>{
  const task='排查数据库死锁';
  assert.deepEqual(route(task,{members:['agy']}).selected,['agy']);
  assert.equal(route(task,{route:'all'}).gemini.effort,'standard');
  assert.deepEqual(route(task,{geminiMode:'medium'}).selected,['agy','claude']);
  assert.equal(route(task,{geminiMode:'medium'}).modelChoice,'gemini-4-neon-medium');
  assert.equal(route(task,{geminiMode:'adaptive'}).modelChoice,'gemini-4-carbon-high');
  assert.equal(route(task,{geminiMode:'adaptive',members:['agy']},['agy'],'high').modelChoice,'gemini-4-neon-high');
  for(const geminiMode of ['deep',null,true,'__proto__'])assert.throws(()=>route(task,{geminiMode}));
  assert.throws(()=>route(task,{members:['dsh']}));
});
test('startup, local write, initial progress and result timings are distinct, bounded metadata',()=>{
  const model='gemini-4-neon-medium',copy=[],tag='NOT_FOR_DIAGNOSTICS';
  const tr=tracker(model,null,tag,s=>copy.push(s));
  assert.equal(copy.at(-1).phase,'starting');assert.equal(copy.at(-1).sent,false);
  tr.init({init:{model,permission_mode:'strict',conversation_id:tag}});
  assert.equal(copy.at(-1).phase,'ready');assert.equal(copy.at(-1).sent,false);
  tr.markSent();assert.equal(copy.at(-1).phase,'submitted');assert.equal(copy.at(-1).sent,true);
  tr.checkTurn({event:'step_update',step_update:{message:tag}});
  assert.equal(copy.at(-1).phase,'working');
  tr.report({status:'SUCCESS',response:tag,usage:{input_tokens:2,output_tokens:1}});tr.finish();
  const x=copy.at(-1);assert.equal(x.phase,'result');
  assert.ok(x.elapsedMs>=x.resultMs&&x.resultMs>=x.firstProgressMs&&x.firstProgressMs>=x.startupMs&&x.startupMs>=0);
  assert.doesNotMatch(JSON.stringify(copy),/NOT_FOR_DIAGNOSTICS/);
});
