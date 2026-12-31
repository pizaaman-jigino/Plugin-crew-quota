'use strict';
const test=require('node:test');
const {sandbox,assert,fs,path,paid,randomUUID}=require('./fixtures.cjs');
const setup=require('./fixtures.cjs').linkedProject;
test('ties a personal token receipt and two independent hosted advisor receipts to one parent',t=>{
  const {f,add,link,begin,usage,run}=setup(t);add();assert.equal(usage().last,null);
  assert.equal(link().total,1);assert.ok(link().existing);
  for(const id of ['claude','agy']){
    const child=begin();
    const input={task:'写一段活动邀请。只给正文。',members:[id],allowPaid:false,effort:'standard',domain:'ideas'};
    const preview=f.enter('codex','--plan',input,{env:paid}).preview;
    const res=f.enter('codex','--active',{...input,run:child,preview},{env:paid});
    assert.equal(res.replies[0].status,'ok');
    f.enter('codex','--local',{action:'finish',run:child,progress:'checked'});
    assert.equal(link({child,origin:'crew'}).linked,true);
  }
  const u=usage();
  assert.equal(u.last.run,run);assert.equal(u.last.linkedSteps,3);
  const m=u.last.members;assert.equal(m.dsh.tokens,1500);assert.equal(m.dsh.estimatedCny.min,'0.00241200');
  assert.equal(m.agy.tokens+m.claude.tokens,60);assert.equal(m.agy.execution.verified,1);
  assert.equal(m.claude.execution.detail.model,'claude-sonnet-5-5-medium');
  assert.deepEqual(f.quota('agy','--usage','--project').last.members,u.last.members);
  assert.deepEqual(f.log(),['claude','agy']);
});
test('link requires a specific confirmation, source, current project and owner, once per parent',t=>{
  const {add,run,link,begin,usage,child}=setup(t);add();
  for(const q of [{confirmed:false},{child:randomUUID()},{origin:'crew'},{origin:'other'},{child:run},{root:'fake'},{child:'../../x'}])link(q,{fail:true});
  link({},{session:randomUUID(),fail:true});
  assert.equal(usage().last,null);
  link();link({run:begin()},{fail:true});
  assert.equal(usage().last.members.dsh.tokens,1500);
  assert.equal(usage().last.members.dsh.records,1);
});
test('unsettled, future and denied claims cannot be linked as settled',t=>{
  const {add,link,child,usage}=setup(t);
  add(child,Date.now()-100,'dsh','pending');link({},{fail:true});
  const next=randomUUID();add(next,Date.now()+5000);link({child:next},{fail:true});
  assert.equal(usage().last,null);
});
test('a lost database records a gap even without a surviving number and a new unrelated claim is ignored',t=>{
  const {f,add,child,link,usage,file}=setup(t);
  add();link();add(child,Date.now()-400,'dsh.review');
  assert.equal(usage().last.members.dsh.tokens,1500);
  const other=path.join(f.dir,'empty-project');fs.mkdirSync(other);
  assert.equal(f.invoke([f.file('codex','quota','quota.cjs'),'--usage','--project'],undefined,{cwd:other}).last,null);
  fs.renameSync(file,file+'.missing');
  const h=usage();assert.ok(h.last.partial);assert.equal(h.last.missingLinked,1);
  assert.equal(h.last.members.dsh,undefined);assert.ok(h.coverage.todayPartial);assert.equal(h.unreadable,0);
  assert.deepEqual(f.log(),[]);
});
