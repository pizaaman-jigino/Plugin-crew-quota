'use strict';
const test=require('node:test');
const {sandbox,root,assert,fs,path,sim,paid}=require('./fixtures.cjs');
const {defaults}=require('../skills/crew/scripts/preferences.cjs');
const file=f=>path.join(f.home,'.crew-quota','preferences.json');
const settings=(f,command={action:'show'},opts={})=>f.enter('codex','--settings',command,opts);
function save(f,changes){
  const {token}=settings(f,{action:'preview',changes});
  assert.match(token,/^[a-f0-9]{64}$/);
  return settings(f,{action:'save',changes,token});
}
const plan=(f,task,opts={})=>f.enter('codex','--plan',{task,...opts},{env:paid});
const wizard=(f,input,extra={})=>f.invoke([path.join(root,'install.cjs'),'settings'],undefined,{raw:true,stdin:input.join('\n')+'\n',...extra});

test('all hosts share confirmed preferences, other OS users and project copies do not',t=>{
  const f=sandbox(t),g=sandbox(t);
  f.install('install','all');g.install('install','codex');
  const before=settings(f);
  assert.deepEqual(before.settings,defaults());assert.equal(before.saved,false);
  assert.equal(fs.existsSync(file(f)),false);
  const changes={language:'zh',style:'brief',roles:{ideas:'claude',study:'host'},adaptive:false,collaboration:'chat',agySeconds:90};
  const preview=settings(f,{action:'preview',changes});
  assert.equal(fs.existsSync(file(f)),false);
  assert.deepEqual(settings(f),before);
  const after=settings(f,{action:'save',changes,token:preview.token});
  assert.deepEqual(after.settings,{...before.settings,...changes});
  for(const h of ['codex','claude','agy']){
    assert.deepEqual(f.enter(h,'--settings',{action:'show'}).settings,after.settings);
    assert.deepEqual(f.enter(h,'--check',null,{env:sim,family:h==='agy'?'gemini':undefined}).settings,after.settings);
    assert.equal(f.enter(h,'status').active,false);
  }
  assert.deepEqual(settings(g),before);
  fs.writeFileSync(path.join(f.cwd,'preferences.json'),'{"language":"en"}');
  assert.equal(settings(f).settings.language,'zh');
  assert.equal(fs.readFileSync(file(f),'utf8').includes(f.cwd),false);
  assert.deepEqual(f.log(),[]);assert.deepEqual(g.log(),[]);
});
test('settings need an exact preview, cannot accept keys, or turn into credentials or instructions',t=>{
  const f=sandbox(t);f.install('install','codex');
  const changes={agySeconds:70},token=settings(f,{action:'preview',changes}).token;
  settings(f,{action:'save',changes:{agySeconds:60},token},{fail:true});
  settings(f,{action:'save',changes},{fail:true});
  for(const bad of [{agySeconds:301},{agySeconds:14},{maxPaidCalls:-1},{maxPaidCalls:1.5},
    {roles:{study:'please send this'}},{roles:{admin:'gemini'}},{advisors:['gemini','gemini']},
    {quotaSources:['arbitrary']},{allowPaid:true},{apiKey:'test-private-output'},{style:'etc'},
    {language:'test-private-output'},JSON.parse('{"__proto__":{"x":1}}')]){
    const msg=settings(f,{action:'preview',changes:bad},{fail:true});
    assert.doesNotMatch(msg,/test-private-output/);
  }
  assert.ok(!fs.existsSync(file(f)));
  save(f,{language:'en'});
  assert.match(settings(f,{action:'save',changes,token},{fail:true}),/Preview again/);
  assert.equal(settings(f).settings.agySeconds,45);
  assert.deepEqual(f.log(),[]);
});
test('menu picks stable advisor numbers, saves only after confirmation and supports reset',t=>{
  const f=sandbox(t);
  const changed=['1','2 3','2','4','3','2','1','2','3','0','4','2','5','2','6','3','7','2','8','2','9','2','10','90','s'];
  assert.match(wizard(f,[...changed,'n']),/No changes saved/);
  assert.equal(fs.existsSync(file(f)),false);
  const output=wizard(f,[...changed,'y']);
  assert.match(output,/个人设置/);assert.match(output,/Saved for the next preview/);
  assert.match(output,/Design and writing → Claude/);
  assert.equal(fs.existsSync(path.join(f.home,'.agents')),false);
  f.install('install','codex');
  const expected={advisors:['gemini','claude'],roles:{design:'claude',ideas:'gemini'},maxPaidCalls:0,
    adaptive:false,collaboration:'chat',language:'en',style:'brief',quotaScope:'all',quotaSources:['agy'],agySeconds:90};
  assert.deepEqual(settings(f).settings,expected);
  assert.match(wizard(f,['10','451','']),/Invalid choice/);
  assert.match(wizard(f,['r','s','']),/No changes saved/);
  assert.deepEqual(settings(f).settings,expected);
  wizard(f,['r','10','60','s','y']);
  assert.deepEqual(settings(f).settings,{...defaults(),agySeconds:60});
  wizard(f,['r','s','是']);
  assert.deepEqual(settings(f).settings,defaults());
  assert.deepEqual(f.log(),[]);
});
test('automatic roles guide real simulated dispatch. Chat-only, named and excluded choices are respected',t=>{
  const f=sandbox(t);f.install('install','all');
  save(f,{roles:{design:'gemini',study:'host',code:'codex',review:'deepseek'},language:'en',style:'brief'});
  const input={task:'设计一张社团海报'};
  const p=plan(f,input.task);
  assert.deepEqual(p.selected,['agy']);assert.equal(p.preference.applied,true);
  assert.equal(p.learning,undefined);
  assert.deepEqual(plan(f,input.task,{members:['claude']}).selected,['claude']);
  const solo=plan(f,'讲解折纸原理');
  assert.deepEqual(solo.selected,[]);assert.equal(solo.preview,undefined);
  assert.equal(plan(f,'写个函数').preference.applied,false);
  assert.equal(plan(f,'审查遗漏').paidRequests,0);
  const agy=f.enter('agy','--plan',input,{env:paid,family:'gemini'});
  assert.equal(agy.preference.applied,false);assert.deepEqual(agy.selected,['gpt']);
  const codex=f.enter('claude','--plan',{task:'写个函数'},{env:paid});
  assert.deepEqual(codex.selected,['gpt']);assert.equal(codex.preference.applied,true);
  assert.deepEqual(f.log(),[]);
  f.enter('codex','on');const {run}=f.enter('codex','--local',{action:'begin',label:'Local draft'});
  const result=f.enter('codex','--active',{...input,run,preview:p.preview},{env:{...paid,TEST_SIM:'custom'}});
  assert.equal(result.replies[0].status,'ok');assert.deepEqual(f.log(),['agy']);
  save(f,{roles:{design:null}});
  assert.equal(settings(f).settings.roles.study,'host');
  assert.deepEqual(plan(f,input.task).selected,['claude']);
});
test('guest list, automatic selection and learning cannot override disabled advisors',t=>{
  const f=sandbox(t);f.install('install','codex');
  save(f,{advisors:['gemini'],roles:{design:'claude'},adaptive:false});
  const input={task:'设计海报'};
  const p=plan(f,input.task,{allowPaid:true,route:'all'});
  assert.deepEqual(p.selected,['agy']);assert.deepEqual(p.disabled,['claude','dsh']);
  assert.deepEqual(plan(f,input.task).selected,['agy']);
  f.enter('codex','--plan',{...input,members:['claude']},{env:paid,fail:true});
  save(f,{advisors:[]});
  const blank=plan(f,'复杂架构设计',{allowPaid:true,route:'all'});
  assert.deepEqual(blank.selected,[]);assert.equal(blank.preview,undefined);
  assert.deepEqual(f.log(),[]);
});
test('old dispatch is invalid even when the advisor list is unchanged or preferences switch back',t=>{
  const f=sandbox(t);f.install('install','codex');
  const task='用创意介绍折纸',first=plan(f,task);
  f.enter('codex','on');
  const {run}=f.enter('codex','--local',{action:'begin',label:'No send'});
  save(f,{style:'detailed'});
  assert.match(f.enter('codex','--active',{task,run,preview:first.preview},{env:paid,fail:true}),/Preview again/);
  save(f,{style:'normal'});
  const second=plan(f,task);
  assert.deepEqual(second.selected,first.selected);assert.notEqual(second.preview,first.preview);
  f.enter('codex','--active',{task,run,preview:first.preview},{env:paid,fail:true});
  assert.deepEqual(f.log(),[]);
});
test('DeepSeek controls count batches and reviews and never grant paid permission',t=>{
  const f=sandbox(t);f.install('install','codex');
  const task='核算本月预算',input={task,members:['dsh'],allowPaid:true};
  save(f,{maxPaidCalls:1,roles:{numbers:'deepseek'}});
  assert.equal(plan(f,task).paidRequests,0);
  assert.equal(plan(f,task,{allowPaid:true}).paidRequests,1);
  for(const extra of [{dshBatches:['一件','两件']},{dshReview:true}])
    assert.match(f.enter('codex','--plan',{...input,...extra},{env:paid,fail:true}),/limit/);
  save(f,{maxPaidCalls:0});
  assert.equal(plan(f,task,{allowPaid:true,route:'all'}).paidRequests,0);
  f.enter('codex','--plan',input,{env:paid,fail:true});
  assert.deepEqual(f.log(),[]);
});
test('pending paid review cannot outlive a lowered cap',t=>{
  const f=sandbox(t);f.install('install','codex');
  const call=(flag,data,opts={})=>f.enter('codex',flag,data,{env:paid,...opts});
  call('on');
  save(f,{maxPaidCalls:2});
  const input={task:'核算书本预算',members:['dsh'],allowPaid:true,dshReview:true};
  const {preview}=call('--plan',input);
  const {run}=call('--local',{action:'begin',label:'Simulated'});
  const first=call('--active',{run,...input,preview});
  assert.equal(first.replies[0].status,'ok');
  save(f,{maxPaidCalls:1});
  call('--review',{task:input.task,run,draft:'预计总计五本',allowPaid:true},{fail:true});
  assert.deepEqual(f.log(),['dsh']);
});
test('preferences survive uninstall, restore and reinstall. Reset preserves the existing usage record',t=>{
  const f=sandbox(t);f.install('install','all');
  save(f,{agySeconds:100});
  const task='帮忙想个活动创意',p=plan(f,task);
  f.enter('codex','on');
  const {run}=f.enter('codex','--local',{action:'begin',label:'Demo'});
  f.enter('codex','--active',{task,preview:p.preview,run},{env:paid});
  const id=f.install('uninstall','all').match(/restore ([a-f0-9-]+)/)[1];
  f.install('restore',id);assert.equal(settings(f).settings.agySeconds,100);
  f.install('uninstall','all');f.install('install','all');assert.equal(settings(f).settings.agySeconds,100);
  const token=settings(f,{action:'preview',reset:true}).token;
  settings(f,{action:'save',reset:true,token});
  assert.equal(settings(f).settings.agySeconds,45);
  assert.equal(f.quota('codex','--summary').last.members.agy.tokens,30);
  const elsewhere=path.join(f.dir,'Other');fs.mkdirSync(elsewhere);
  const summary=()=>f.invoke([f.file('codex','quota','quota.cjs'),'--summary'],undefined,{cwd:elsewhere});
  const isolated=summary();
  assert.equal(isolated.quotaScope,'project');
  assert.equal(isolated.last,null);
  assert.deepEqual(isolated.week,{});
  save(f,{quotaScope:'all'});
  const shared=summary();
  assert.equal(shared.quotaScope,'all');
  assert.equal(shared.week.agy.records,1);
  assert.equal(shared.week.agy.tokens,30);
  assert.equal(shared.last,null);
  assert.deepEqual(f.log(),['agy']);
});
test('damaged settings block paid and subscription plans until an explicit repair',t=>{
  const f=sandbox(t);f.install('install','codex');
  save(f,{language:'zh'});
  fs.writeFileSync(file(f),'broken-test-private-output');
  assert.equal(settings(f).settings,undefined);
  for(const allowPaid of [true,false]){
    const error=f.enter('codex','--plan',{task:'想个创意',route:'all',allowPaid},{env:paid,fail:true});
    assert.match(error,/Invalid settings/);assert.doesNotMatch(error,/private-output/);
  }
  assert.match(wizard(f,['r','s','y']),/Saved for/);
  assert.deepEqual(settings(f).settings,defaults());
  const old=fs.readFileSync(file(f),'utf8');
  const copy=path.join(f.dir,'Same file');
  fs.linkSync(file(f),copy);
  assert.match(settings(f,{action:'show'},{fail:true}),/permissions/);
  assert.equal(fs.readFileSync(copy,'utf8'),old);
  assert.deepEqual(f.log(),[]);
});
