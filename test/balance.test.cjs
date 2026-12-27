'use strict';
const test=require('node:test');
const {PassThrough}=require('node:stream');
const {EventEmitter}=require('node:events');
const {sandbox,assert}=require('./fixtures.cjs');
const {agy,codex}=require('../skills/quota/scripts/subscriptions.cjs');
function mock(t){
  t.mock.timers.enable({apis:['setTimeout']});
  const baseline=process.listenerCount('exit');
  const c=new EventEmitter();
  let calls=0,kills=0;
  c.pid=42;c.stdout=new PassThrough();c.stderr=new PassThrough();c.stdin=new PassThrough();
  c.kill=()=>{kills++;};
  function start(tool,args,opts){
    calls++;
    assert.equal(opts.shell,false);
    if(tool==='agy'){
      assert.deepEqual(args,['usage','--json']);
      assert.deepEqual(opts.stdio,['ignore','pipe','pipe']);
    }
    return c;
  }
  t.after(()=>{assert.equal(calls,1);assert.equal(process.listenerCount('exit'),baseline);});
  return {start,child:c,killed:()=>kills,close:(exit=0)=>{c.exitCode=exit;c.emit('close',exit);}};
}
test('a response at 40 seconds succeeds without a second AGY request',async t=>{
  const x=mock(t),answer=agy(x.start);
  t.mock.timers.tick(40000);assert.equal(x.killed(),0);
  x.child.stdout.write(JSON.stringify({groups:[{name:'Gemini',buckets:[{window:'weekly',remainingFraction:.63}]}]}));
  x.close();
  const result=await answer;
  assert.equal(result.windows[0].remaining,63);
  assert.ok(Number.isSafeInteger(result.elapsedMs));
  t.mock.timers.tick(5000);assert.equal(x.killed(),0);
});
for(const value of [undefined,15,90,300]){
  const seconds=value??45;
  test('AGY stops once at the local deadline of '+seconds+' seconds',async t=>{
    const x=mock(t),answer=agy(x.start,value);
    t.mock.timers.tick(seconds*1000-1);assert.equal(x.killed(),0);
    t.mock.timers.tick(1);assert.equal(x.killed(),1);
    const outcome=await answer;
    assert.equal(outcome.issue,'local');assert.equal(outcome.waitSec,seconds);
    assert.ok(outcome.reason.includes(seconds+' 秒'));
    x.close(1);t.mock.timers.tick(1000);
    assert.equal(x.killed(),1);
  });
}
test('Codex keeps its own 15-second limit',async t=>{
  const x=mock(t),answer=codex(x.start);
  t.mock.timers.tick(14999);assert.equal(x.killed(),0);
  t.mock.timers.tick(1);assert.equal(x.killed(),1);
  assert.deepEqual((await answer).windows,[]);
});
for(const [issue,detail] of [['upstream','DEADLINE_EXCEEDED'],['network','ECONNREFUSED'],['login','invalid_grant'],['limited','HTTP 429'],['failed','unrecognized']]){
  test('failure category only, no diagnostic text for '+issue,async t=>{
    const x=mock(t),answer=agy(x.start);
    x.child.stderr.write(detail+' simulated-private-data');
    x.child.stdout.write('hidden-in-stdout');
    x.close(1);
    const res=await answer;
    assert.equal(res.issue,issue);
    assert.doesNotMatch(JSON.stringify(res),/private-data|hidden-in-stdout/);
    assert.deepEqual(res.windows,[]);assert.equal(x.killed(),0);
  });
}
test('timeout validation happens before launch',async()=>{
  let n=0;
  for(const seconds of ['45',null,0,14,30.1,301,Infinity])await assert.rejects(agy(()=>{n++;},seconds));
  assert.equal(n,0);
});
test('Quota accepts scoped edits only, contacts opted-in sources once and distinguishes provider timeout',t=>{
  const f=sandbox(t);f.install('install','all');
  const edit=(data,fail=false)=>f.invoke([f.file('codex','quota','quota.cjs'),'--settings'],data,
    {env:{CODEX_THREAD_ID:f.session},fail});
  const set=changes=>{
    const {token}=edit({action:'preview',changes});
    return edit({action:'save',changes,token});
  };
  const read=mode=>f.invoke([f.file('codex','quota','quota.cjs'),'/quota'],undefined,{env:{TEST_SIM:mode}});
  edit({action:'preview',changes:{advisors:['deepseek']}},true);
  edit({action:'preview',reset:true},true);
  set({quotaScope:'all',quotaSources:['agy'],agySeconds:90});
  const state=f.enter('agy','--settings',{action:'show'});
  assert.equal(state.settings.agySeconds,90);
  assert.equal(f.quota('claude','--summary').quotaScope,'all');
  assert.deepEqual(f.log(),[]);
  const good=read('quota-ok'),member=good.members.find(m=>m.id==='agy');
  assert.equal(member.windows.length,2);
  assert.equal(member.windows[0].remainingPercent,72);
  assert.ok(member.windows[1].name.includes('Claude'));
  assert.deepEqual(f.log(),['quota-agy']);
  const failure=read('quota-error');
  assert.match(failure.members.find(m=>m.id==='agy').reason,/AGY reported a request timeout/);
  assert.doesNotMatch(JSON.stringify(failure),/test-private-output/);
  set({quotaSources:[]});
  assert.deepEqual(read('quota-ok').members,[]);
  assert.deepEqual(f.log(),['quota-agy','quota-agy']);
});
