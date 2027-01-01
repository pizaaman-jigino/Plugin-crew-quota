'use strict';
const test=require('node:test');
const {assert:a,fs,path,paid,sandbox,randomUUID}=require('./fixtures.cjs');
const common='大家一起讨论一下，读书会的第一场要怎么玩？';
function setup(t){
  const f=sandbox(t);
  f.install('install','all');
  const call=(flag,data,options={})=>f.enter('codex',flag,data,{env:paid,...options});
  const local=(action,data={},opts)=>call('--local',{action,...data},opts);
  const plan=q=>call('--plan',q);
  const quota=(...opts)=>f.invoke([f.file('codex','quota','quota.cjs'),...opts],undefined,{env:{CODEX_THREAD_ID:f.session}});
  const changes={style:'brief'};
  const {token}=call('--settings',{action:'preview',changes});
  call('--settings',{action:'save',changes,token});
  call('on');
  return {...f,call,local,plan,quota};
}
test('a public discussion has no implied spending, even when a key exists',t=>{
  const c=setup(t),d={task:common};
  for(const q of [d,{...d,discussion:true},{...d,discussion:true,allowPaid:false},
    {task:'Everyone, share your suggestions for a book club.'}]){
    const p=c.plan(q);
    a.equal(p.discussionPoints,true);a.deepEqual(p.selected,['agy','claude']);
    a.equal(p.calls.paidMax,0);a.equal(p.paidRequests,0);
  }
  const paidPlan=c.plan({...d,allowPaid:true});
  a.deepEqual(paidPlan.selected,['agy','claude','dsh']);a.equal(paidPlan.calls.paidMax,1);
  const {run}=c.local('begin',{label:'Scope'});
  c.call('--active',{run,...d,preview:paidPlan.preview},{env:paid,fail:true});
  c.call('--active',{run,...d,allowPaid:true,preview:c.plan(d).preview},{env:paid,fail:true});
  for(const extra of [{grant:true},{allowPaid:'yes'},{members:['dsh']},{discussion:1}]){
    c.call('--plan',{...d,...extra},{env:paid,fail:true});
  }
  a.deepEqual(c.log(),[]);
});
test('work, quotations and selecting previous ideas do not invite a new group',t=>{
  const c=setup(t);
  for(const task of ['给书展想三个标题','请把“大家一起讨论一下”翻译成英文','先头脑风暴三个玩法方向，再做架构设计',
    '不用讨论，先调整标题字体','按大家讨论好的办法做']){
    const p=c.plan({task});a.notEqual(p.discussionPoints,true,task);
  }
  a.notEqual(c.plan({task:common,discussion:false}).discussionPoints,true);
  a.deepEqual(c.plan({task:common,members:['claude']}).selected,['claude']);
  const reused=c.plan({task:'采用 Gemini 的第一条建议'});
  a.equal(reused.localAction,'combine');a.deepEqual(reused.selected,[]);
  a.equal(reused.preview,undefined);a.deepEqual(c.log(),[]);
});
test('compare, check, combine and report feedback without dispatching again',t=>{
  const c=setup(t),q={task:common,discussion:true,allowPaid:true};
  const {run}=c.local('begin',{label:'Choices'});
  const r=c.call('--active',{...q,run,preview:c.plan(q).preview});
  a.ok(r.replies.every(x=>x.status==='ok'&&x.points.length===1));
  a.deepEqual(c.log().sort(),['agy','claude','dsh']);
  const {basis,check}=c.local('compare',{run,host:['idea'],issues:[
    {kind:'fact',yes:['agy.1','codex.1'],no:['dsh.1'],watch:['dsh.1']}]});
  a.ok(check.includes('dsh.1'));
  const data=c.local('checkPoint',{run,basis,point:'dsh.1',sample:{kind:'budget',limit:25000,lines:[{qty:8,unit:3500}]}});
  a.equal(data.measurement.overBy,'3000');a.equal(data.execution,false);
  const result=c.local('combine',{run,basis,take:['Gemini.1','Claude.1']});
  a.equal(result.execution,false);a.deepEqual(result.selected,['agy.1','claude.1']);
  c.local('combine',{run,basis:'old',take:['Gemini.1']},{fail:true});
  c.local('finish',{run,progress:'Done'});
  const request={run,basis,items:[{point:'dsh.1',state:'effective',keyFix:true},{point:'agy.1',state:'adopted'}]};
  const p=c.local('previewEffects',request);a.equal(p.ready,true);
  c.local('saveEffects',{...request,preview:p.preview},{fail:true});
  const apply={...request,preview:p.preview,confirmed:true};
  a.equal(c.local('saveEffects',apply).saved,true);
  c.local('saveEffects',apply,{fail:true});
  const report=c.quota('--effects');
  a.equal(report.rounds,1);a.equal(report.members.agy.awaitingResult,1);
  a.equal(report.members.dsh.effective,1);a.equal(report.members.dsh.keyFix,1);
  a.ok(!JSON.stringify(report).includes(common));a.deepEqual(c.log().sort(),['agy','claude','dsh']);
});
test('user preferences, project lessons and one-turn requests have independent scope',t=>{
  const c=setup(t),other=path.join(c.dir,'B');fs.mkdirSync(other);
  const habit={op:'put',topic:'回答方式',body:'先说结论再举一个日常例子。'};
  const lesson={op:'put',kind:'experience',topic:'编号去重',
    lesson:{when:'清单有同名条目',method:'对照各项编号',result:'保留同名不同编号的记录。'}};
  const preview=c.local('previewHabit',{change:habit}).preview;
  const h={change:habit,preview,confirmed:true};
  c.local('saveHabit',h,{cwd:other,fail:true});
  c.local('saveHabit',h,{session:randomUUID(),fail:true});
  a.equal(c.local('saveHabit',h).saved,true);
  const p=c.local('previewMemory',{change:lesson});
  c.local('saveMemory',{change:lesson,preview:p.preview,confirmed:true});
  const topics=['回答方式','编号去重'];
  const g=c.local('guidance',{topics});
  a.equal(g.answers[0].note.body,habit.body);
  a.equal(g.answers[1].lessons[0].lesson.result,lesson.lesson.result);
  const elsewhere=c.local('guidance',{topics},{cwd:other});
  a.equal(elsewhere.answers[0].source,'personal');
  a.equal(elsewhere.answers[1].lessons.length,0);
  a.equal(c.local('guidance',{topics,temporary:[topics[0]]}).answers[0].source,'temporary');
  a.equal(c.local('guidance',{topics}).answers[0].source,'personal');
  a.deepEqual(c.log(),[]);
});
test('language examples do not authorize paid work across hosts',t=>{
  const c=setup(t);
  for(const [h,family,advisors] of [['codex',undefined,['agy','claude']],['claude',undefined,['gpt','agy']],['agy','gemini',['gpt']]]){
    const p=c.enter(h,'--plan',{task:common,discussion:true},{env:paid,family});
    a.deepEqual([...p.selected].sort(),advisors.sort());
    a.equal(p.calls.paidMax,0);
    if(h!=='codex')a.equal(p.discussionPoints,undefined);
  }
  a.deepEqual(c.log(),[]);
});

test('a fresh account has no external providers and keeps the regular setup prompt',t=>{
  const f=sandbox(t);
  f.install('install','all');
  const call=(flag,d)=>f.enter('codex',flag,d,{env:paid});
  const q=call('--check');
  a.equal(q.settings.collaboration,'once');a.equal(q.settings.language,'auto');
  a.equal(q.settings.quotaScope,'project');a.equal(q.setup,'offer');
  a.equal(call('status').active,false);
  const p=call('--plan',{task:common,discussion:true});
  a.equal(p.calls.paidMax,0);a.equal(p.calls.held,'setup');
  a.deepEqual(call('--providers',{action:'show'}).items,[]);
  a.equal(call('status').active,false);a.deepEqual(f.log(),[]);
});
test('even a disabled credential cannot be forwarded in someone else’s summary',t=>{
  const c=setup(t);
  const marker=randomUUID();
  for(const name of ['GROK','QWEN','KIMI','GLM','DEEPSEEK']){
    const env={...paid,['CREW_'+name+'_API_KEY']:marker};
    const error=c.call('--plan',{task:'Review an event plan',members:['agy'],context:marker},{env,fail:true});
    a.ok(!error.includes(marker));
  }
  a.deepEqual(c.log(),[]);
});
