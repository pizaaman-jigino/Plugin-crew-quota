'use strict';
const test=require('node:test');
const {sandbox,assert,fs,path,sim,paid}=require('./fixtures.cjs');
function env(t){
  const f=sandbox(t);f.install('install','all');
  function roles(d,h='codex',opts={}){return f.enter(h,'--assignments',d,opts);}
  function save(changes,scope='personal',h='codex'){
    const data={action:'preview',changes,scope};
    const {token}=roles(data,h);assert.match(token,/^[a-f0-9]{64}$/);
    return roles({...data,action:'save',token},h);
  }
  function plan(task,extra={},options={}){return f.enter('codex','--plan',{task,...extra},{env:paid,...options});}
  return {f,roles,save,plan};
}
const set=(area,lead)=>({type:'rule',area,rule:{lead:[lead]}});
const chosen={type:'guide',answers:[['gemini','claude'],'invalid']};
test('preview, checking quota and showing roles stay non-interactive. First real automatic dispatch stops until a choice',t=>{
  const {f,roles,save,plan}=env(t),task='请给读书会出个创意';
  assert.equal(roles({action:'show'}).setup,'offer');
  assert.equal(f.enter('codex','--check',null,{env:sim}).setup,'offer');
  const initial=plan(task);
  assert.equal(initial.setupPending,true);assert.ok(initial.preview);
  f.quota('codex','--usage','--project');
  assert.equal(roles({action:'show'}).setup,'offer');
  f.enter('codex','on');
  const a=f.enter('codex','--local',{action:'begin',label:'首次分工'});
  assert.match(f.enter('codex','--active',{task,run:a.run,preview:initial.preview},{env:paid,fail:true}),/Set roles/);
  save({type:'skip'});
  for(const item of [plan(task),plan(task,{effort:'deep',allowPaid:true}),plan(task,{workload:'bulk',allowPaid:true})]){
    assert.equal(item.reason,'host-only');assert.deepEqual(item.selected,[]);assert.equal(item.preview,undefined);
  }
  assert.deepEqual(plan(task,{members:['agy']}).selected,['agy']);
  assert.equal(roles({action:'show'},'claude').setup,'skip');
  save(set('ideas','claude'));
  assert.deepEqual(plan(task).selected,['claude']);
  assert.deepEqual(f.log(),[]);
});
test('personal duties are shared on three hosts, scoped overrides inherit all other areas and reset safely',t=>{
  const {f,roles,save,plan}=env(t);
  const second=path.join(f.dir,'另一个项目');
  fs.mkdirSync(second);
  save({type:'guide',answers:[['claude','gemini'],'agy',{lead:['code']},{lead:['ideas']}]});
  const view=roles({action:'show'});
  for(const h of ['claude','agy'])assert.deepEqual(roles({action:'show'},h),view);
  save(set('code','gemini'),'project','claude');
  assert.deepEqual(plan('调试程序').selected,['agy']);
  assert.deepEqual(plan('调试程序',{},{cwd:second}).selected,['claude']);
  assert.deepEqual(plan('活动创意').selected,['agy']);
  const file=fs.readdirSync(path.join(f.home,'.crew-quota')).find(x=>/^assignments-[a-f0-9]{64}\.json$/.test(x));
  assert.ok(file);
  const bytes=fs.readFileSync(path.join(f.home,'.crew-quota',file),'utf8');
  assert.doesNotMatch(bytes,/小项目|朋友 A|调试程序|活动创意/);
  fs.writeFileSync(path.join(second,'assignments.json'),bytes);
  assert.deepEqual(plan('调试程序',{},{cwd:second}).selected,['claude']);
  save({type:'reset'},'project');
  assert.deepEqual(plan('调试程序').selected,['claude']);
  assert.deepEqual(f.log(),[]);
});
test('one-off overrides never edit stored choices. Future choices only touch the selected duty',t=>{
  const {f,roles,save,plan}=env(t);
  save(set('ideas','gemini'));save(set('code','claude'));
  const prior=roles({action:'show'});
  const ambiguous=plan('看一下这些材料');
  assert.equal(ambiguous.reason,'ambiguous');assert.equal(ambiguous.preview,undefined);
  assert.deepEqual(ambiguous.duties.options,['host','once','remember']);
  assert.deepEqual(plan('看一下这些材料',{members:['agy']}).selected,['agy']);
  assert.deepEqual(roles({action:'show'}),prior);
  save(set('general','host'));
  assert.deepEqual(plan('看一下这些材料',{domain:'general'}).selected,[]);
  save(set('design','gemini'));
  assert.deepEqual(plan('请润色通知').selected,['agy']);
  assert.deepEqual(plan('请调试程序').selected,['claude']);
  assert.deepEqual(f.log(),[]);
});
test('saving requires the same complete preview in the same OS account and project, stale or injected data cannot change it',t=>{
  const {f,roles,save}=env(t),changes=set('ideas','gemini'),scope='project';
  const preview={action:'preview',changes,scope};
  const pending={action:'save',changes,scope,token:roles(preview).token};
  const alt=path.join(f.dir,'other');fs.mkdirSync(alt);
  for(const extra of [{token:undefined},{changes:set('ideas','deepseek')},{scope:'personal'},{approval:true},{project:alt}])
    roles({...pending,...extra},'codex',{fail:true});
  roles(pending,'codex',{cwd:alt,fail:true});
  const locked=roles({action:'preview',changes:{type:'guide',answers:[]}});
  assert.equal(locked.token,undefined);
  save(set('ideas','gemini'));save({type:'reset'});
  assert.match(roles(pending,'codex',{fail:true}),/Preview again/);
  for(const bad of [chosen,{type:'rule',area:'code',rule:{lead:['claude'],never:['claude']}},
    {type:'channel',channel:'external'},{type:'guide',answers:[['gemini'],{lead:['bad/path']}]},
    {type:'rule',area:'admin',rule:{lead:['codex'],allowPaid:true}},{type:'skip',answers:[]}]){
    roles({action:'preview',changes:bad},'codex',{fail:true});
  }
  roles({action:'preview',scope:'project',changes:{type:'channel',channel:'agy'}},'codex',{fail:true});
  assert.deepEqual(f.log(),[]);
});
test('a damaged assignment file fails closed. No provider or project text in the diagnostic',t=>{
  const {f,save,plan}=env(t);
  save(set('code','gemini'));
  const file=path.join(f.home,'.crew-quota','assignments.json');
  for(const text of ['broken-private-fixture',JSON.stringify({schema:2}),JSON.stringify({schema:1,revision:'0'.repeat(36),data:{}}),'a'.repeat(32769)]){
    fs.writeFileSync(file,text);
    assert.match(plan('测试代码',{members:['claude']},{fail:true}),/Cannot safely/);
  }
  assert.deepEqual(f.log(),[]);
});
test('setup requests in Chinese or English never call an advisor while chat mode is on',t=>{
  const {f,plan}=env(t);
  f.enter('codex','on');
  for(const task of ['设置分工','给助手分工','调整个人分工','Configure advisor roles','Crew edit roles','Change Claude channel']){
    const payload={task,route:'all'},p=plan(task,payload);
    const {run}=f.enter('codex','--local',{action:'begin',label:'分工'});
    f.enter('codex','--active',{...payload,run,preview:p.preview},{env:paid,fail:true});
  }
  assert.deepEqual(f.log(),[]);
});
