'use strict';
const test=require('node:test');
const {sandbox,assert,paid}=require('./fixtures.cjs');
const {select}=require('../skills/crew/scripts/routing.cjs');
const {analyze,workload,jobText}=require('../skills/crew/scripts/dsh-work.cjs');
const roster=['agy','claude','dsh'].map(id=>({id}));
const none={required:false,state:'none',count:0};
const route=(task,args={},source=none)=>select({task,allowPaid:true,...args},roster,'standard',source);
for(const task of [
  '把100条界面设计反馈按编号去重，不改内容',
  '批量提取80份架构设计文档的标题，按编号排序',
  '把全部修复记录按模块整理，标出空白',
  '帮我把这批角色设计稿按术语表统一命名',
  '按编号摘出每份策略报告的标题',
  '所有条目的括号改成全角，给每行加前缀',
  '把１０１份界面设计记录逐条分类',
  'Sort 200 UI design feedback entries by number',
  'Extract titles from 80 architecture design documents',
  'Normalize all bug fix logs by date',
  '逐条整理已完成的架构设计文档，不需要重新设计',
  '把 100 条现有界面设计反馈去重，禁止重做界面',
  '分组提取20份代码修复记录，不需要修改代码',
  '逐条提取100份架构设计文档，仅整理，暂不做任何设计',
  'Extract titles from 80 UI design docs without redesigning anything'
])test('routine action, existing material: '+task,()=>{
  const p=route(task);
  assert.equal(p.workload,'bulk');
  assert.equal(p.reason,'bulk');
  assert.deepEqual(p.selected,['dsh']);
});
for(const task of [
  '把100条界面设计反馈按编号去重，再重新设计这个界面',
  '批量整理设计反馈，提出改进建议',
  '提取80份架构设计文档的标题，然后写一个脚本',
  '整理所有角色，给每个角色编写新台词',
  '把每条投诉归类，并判断哪些最重要',
  '逐页整理现有设计稿，再给出一个方案',
  'Extract 80 design reviews and redesign the UI',
  'Sort 200 rows and implement a new script'
])test('preserve specialist work: '+task,()=>{
  const p=route(task);
  assert.equal(p.workload,'mixed');
  assert.ok(p.selected.includes('dsh'));assert.ok(p.selected.length>=2);
  const view={...p,dsh:analyze({task},p)};
  assert.match(jobText(view,1,false,'dsh'),/不重复做创意和工程方案/);
  assert.match(jobText(view,1,false,p.selected.find(id=>id!=='dsh')),/不要逐条重复处理/);
});
for(const [task,lead] of [
  ['给每一个稀有角色的台词分类，再为其续写一段','agy'],
  ['整理 100 条界面反馈，不需要重新设计，再写一个脚本','claude'],
  ['整理反馈后再设计反馈表，把每条问题分类','claude'],
  ['整理100条反馈并给出新的设计方案','claude'],
  ['Extract headlines from 100 design documents and create an implementation plan','claude']
])test('a positive request still gets its specialist: '+task,()=>{
  assert.deepEqual(route(task).selected,[lead,'dsh']);
});
test('same two public examples use a single paid call, changing the verb brings Claude back',t=>{
  const f=sandbox(t);f.install('install','codex');
  const preview=task=>f.enter('codex','--plan',{task,allowPaid:true},{env:paid});
  const a='把100条界面设计反馈按编号去重，不改内容';
  for(const task of [a,'批量提取80份架构设计文档的标题，按编号排序']){
    const p=preview(task);
    assert.deepEqual(p.selected,['dsh']);
    assert.equal(p.effort,'standard');
    assert.equal(p.calls.initial,1);assert.equal(p.calls.max,1);
    assert.equal(p.dsh.review,false);assert.equal(p.dsh.reviewMode,'none');
  }
  assert.deepEqual(preview(a+'，再重新设计这个界面').selected,['claude','dsh']);
  assert.deepEqual(f.log(),[]);
});
test('a tiny edit, forced normal workload or context hint cannot start bulk work',()=>{
  for(const task of ['检查整个系统是否合理','给一个人物起名','整理一条记录','总结这份报告']){
    assert.equal(workload({task,context:'请分批统计200行'},none).kind,'normal');
  }
  assert.equal(route('整理所有条目',{workload:'normal'}).workload,undefined);
  assert.equal(route('整理所有条目',{}, {required:true,count:0,state:'needed'}).workload,'mixed');
});
test('explicit roster, host and saved primary rules take precedence',()=>{
  const task='整理100条界面设计反馈';
  assert.deepEqual(route(task,{members:['claude']}).selected,['claude']);
  assert.deepEqual(route(task,{route:'all'}).selected,['agy','claude','dsh']);
  for(const [choice,selected] of [['host',[]],['claude',['claude']]]){
    const p=select({task,allowPaid:true},roster,'standard',none,{settings:{roles:{design:choice}}});
    assert.deepEqual(p.selected,selected);
  }
  assert.equal(route(task,{allowPaid:false}).metered,false);
  assert.throws(()=>route(task,{members:['dsh'],allowPaid:false}));
});
