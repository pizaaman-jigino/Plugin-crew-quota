'use strict';
const test=require('node:test');
const {sandbox,root,places,assert,randomUUID,fs,path,paid}=require('./fixtures.cjs');
const {resolve,detect}=require('../skills/crew/scripts/host.cjs');
test('all three hosts have isolated personal entries and one shared state location',t=>{
  const f=sandbox(t);f.install('install','all');
  for(const h of Object.keys(places)){
    const dir=path.dirname(f.file(h));
    const env=h==='codex'?{CODEX_THREAD_ID:f.session}:h==='claude'?{CLAUDECODE:'1'}:{};
    const base=detect(dir,env,f.home);
    assert.equal(base.verified,true);assert.equal(base.id,h);
    for(const skill of ['crew','quota']){
      const md=fs.readFileSync(path.join(f.home,places[h],skill,'SKILL.md'),'utf8');
      assert.ok(md.includes(places[h]+'/'+skill+'/scripts/'));assert.ok(!md.includes('%%'));
      if(h==='claude'&&skill==='crew')assert.ok(md.includes('$'+'{CLAUDE_SESSION_ID}'));
    }
    assert.equal(f.enter(h,'status').active,false);
    assert.equal(f.enter(h,'on').active,true);
    assert.equal(f.enter(h,'status',{},{session:randomUUID()}).active,false);
  }
  assert.ok(!fs.existsSync(path.join(f.home,'.agents','crew-state')));
  assert.deepEqual(f.log(),[]);
});
test('host and model exclusions, ambiguous identity, nested invocations',t=>{
  const f=sandbox(t);f.install('install','all');
  for(const [h,family,expected] of [
    ['codex',undefined,['agy','claude','dsh']],['claude',undefined,['gpt','agy','dsh']],
    ['agy','gemini',['gpt','dsh']],['agy','claude',['gpt','dsh']],
    ['agy','gpt',['dsh']],['agy','deepseek',['gpt']],['agy',undefined,[]]
  ]){
    const check=f.enter(h,'--check',undefined,{family,env:paid});
    assert.deepEqual(check.enabled,expected);
    const p=f.enter(h,'--plan',{task:'比较开放日方案',allowPaid:true,route:'all'},{family,env:paid});
    assert.deepEqual([...p.selected].sort(),expected.slice().sort());
    assert.ok(!p.selected.some(id=>p.excluded[id]));
    if(!expected.length)assert.equal(p.preview,undefined);
  }
  const mismatch=[['codex',{CLAUDECODE:'1'}],['codex',{CODEX_THREAD_ID:''}],['agy',{CODEX_THREAD_ID:f.session}],['claude',{CREW_CHILD:'1'}]];
  for(const [h,conflict] of mismatch){
    const info=f.enter(h,'--check',undefined,{env:{...paid,...conflict}});
    assert.equal(info.verified,false);assert.deepEqual(info.enabled,[]);
  }
  assert.equal(f.enter('claude','--check',undefined,{env:{...paid,ANTHROPIC_BASE_URL:'simulated'}}).enabled.length,0);
  assert.throws(()=>resolve({id:'claude',verified:true,family:'claude'},'gpt'));
  assert.equal(detect(root,{},f.home).verified,false);
  assert.deepEqual(f.log(),[]);
});
test('explicit self-name, forged controls, missing or inconsistent session do not cause fallback',t=>{
  const f=sandbox(t);f.install('install','all');
  for(const [h,member,family] of [['codex','gpt'],['claude','claude'],['agy','agy','gemini'],['agy','claude','gemini'],['agy','gpt','gpt']]){
    const msg=f.enter(h,'--plan',{task:'做一个测试',members:[member],allowPaid:true},{family,env:paid,fail:true});
    assert.match(msg,/主持人/);
  }
  for(const extra of [{host:'agy'},{family:'gpt'},{allowPaid:'yes'},{members:['dsh']},{members:['gpt','agy']},{context:'/Users/test/foo'}])
    f.enter('claude','--plan',{task:'核对标题',...extra},{env:paid,fail:!extra.members?.includes('gpt')});
  f.enter('claude','on',null,{extra:[],fail:true});
  f.enter('codex','on',null,{extra:['--session',randomUUID()],fail:true});
  f.enter('agy','--check',null,{extra:['--family','gemini','--family','gpt'],fail:true});
  const session=f.enter('agy','--session-id',undefined,{extra:[]}).session;
  assert.match(session,/^[a-f0-9-]{36}$/);assert.notEqual(session,f.enter('agy','--session-id',undefined,{extra:[]}).session);
  assert.deepEqual(f.log(),[]);
});
test('offline preview without advisors works, forced paid calls require both conditions',t=>{
  const f=sandbox(t);f.install('install','claude');
  const task={task:'想一个读书会名字',route:'all'};
  const view=(extra,env)=>f.enter('claude','--plan',{...task,...extra},{env});
  assert.deepEqual(view({allowPaid:true},{TEST_SIM:'none'}).selected,[]);
  assert.deepEqual(view({},paid).selected.sort(),['agy','gpt']);
  assert.deepEqual(view({}, {...paid,TEST_SIM:'paid-only'}).selected,[]);
  assert.deepEqual(view({allowPaid:true},{...paid,TEST_SIM:'paid-only'}).selected,['dsh']);
  assert.equal(view({allowPaid:true},paid).paidRequests,1);
  assert.equal(view({allowPaid:true,dshReview:true},paid).paidRequests,2);
  assert.deepEqual(f.log(),[]);
});
