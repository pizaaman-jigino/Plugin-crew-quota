'use strict';
const test=require('node:test');
const {sandbox,assert,sim,paid,fs,path}=require('./fixtures.cjs');
const {usage}=require('../skills/crew/scripts/claude-code.cjs');
const {candidates}=require('../skills/crew/scripts/availability.cjs');
const msg={task:'测试问题 confidential-fixture',members:['claude'],allowClaudeCode:true};
function setup(t,channel='claude-code'){
  const f=sandbox(t);f.install('install','all');
  const role=(data,h='codex')=>f.enter(h,'--assignments',data);
  const use=(channel,h)=>{
    const changes={type:'channel',channel};
    const {token}=role({action:'preview',changes},h);
    return role({action:'save',changes,token},h);
  };
  if(channel)use(channel);
  function call(h,flag,data,mode='mock',fail=false){
    const env={...paid,TEST_SIM:mode};
    // One harmless marker for every excluded environment name. No credential values in fixtures.
    for(const key of ['ANTHROPIC_API_KEY','CLAUDE_CODE_OAUTH_TOKEN','ANTHROPIC_AUTH_TOKEN'])env[key]='fixture';
    return f.enter(h,flag,data,{family:h==='agy'?'gemini':undefined,env,fail});
  }
  function start(h='codex',task=msg,mode){
    call(h,'on');
    const p=call(h,'--plan',task,mode);
    const {run}=call(h,'--local',{action:'begin',label:'模拟独立咨询'});
    return {p,run,request:{...task,run,preview:p.preview}};
  }
  return {f,use,call,start};
}
test('trusted native paths on Windows and macOS exclude cwd, PATH bait and shell shims',()=>{
  const win=candidates('claude','win32','D:\\fixture',{PATH:'D:\\bait'});
  assert.deepEqual(win,['D:\\fixture\\.local\\bin\\claude.exe']);
  assert.deepEqual(candidates('claude','darwin','/Users/fixture',{}),
    ['/Users/fixture/.local/bin/claude','/opt/homebrew/bin/claude','/usr/local/bin/claude']);
  assert.deepEqual(candidates('claude','linux','/home/test',{}),[]);
});
test('personal default remains AGY and explicit channel change invalidates earlier preview',t=>{
  const {f,call,start,use}=setup(t,null);
  const {p,request}=start();
  assert.equal(p.connections.claude,'agy-cli');assert.equal(p.loginChecked,false);
  use('claude-code','claude');
  assert.match(call('codex','--active',request,'mock',true),/Preview again/);
  assert.equal(call('codex','--check').connections.claude,'claude-code');
  use('agy','agy');
  assert.match(call('codex','--active',request,'mock',true),/Preview again/);
  const plan=call('codex','--plan',msg);
  call('codex','--active',{...request,preview:plan.preview});
  assert.deepEqual(f.log(),['claude']);
});
test('native advisor is never a second self, even across two CLI hosts',t=>{
  const {f,call}=setup(t);
  for(const h of ['claude','agy']){
    const options={env:paid,family:h==='agy'?'claude':undefined};
    const p=f.enter(h,'--plan',{task:'测试问题',route:'all',allowPaid:true},options);
    assert.ok(p.excluded.claude&&!p.selected.includes('claude'));
    f.enter(h,'--plan',msg,{...options,fail:true});
  }
  assert.ok(call('agy','--check').enabled.includes('claude'));
  assert.ok(!call('agy','--check').enabled.includes('agy'));
  const unknown=f.enter('agy','--check',null,{env:sim});
  assert.deepEqual(unknown.enabled,[]);
  assert.deepEqual(f.log(),[]);
});
test('native consent and payment consent cannot imply one another',t=>{
  const {f,start,call}=setup(t);
  const {request}=start('codex',{task:msg.task,members:['claude'],allowPaid:true});
  assert.match(call('codex','--active',request,'mock',true),/Confirm use/);
  call('codex','--active',{...request,allowClaudeCode:true},'mock',true);
  call('codex','--plan',{...msg,members:['claude','dsh']},'mock',true);
  for(const bad of [{channel:'agy'},{allowClaudeCode:'yes'},{settings:{}}])
    call('codex','--plan',{...msg,...bad},'mock',true);
  assert.deepEqual(f.log(),[]);
});
for(const h of ['codex','agy'])test('official CLI protocol via '+h+' has one reply, correct cache units, no AGY fallback',t=>{
  const {f,call,start}=setup(t);
  const {request,p,run}=start(h);
  assert.equal(p.claudeCode,true);assert.equal(p.paidRequests,0);
  assert.deepEqual(f.log(),[]);
  const reply=call(h,'--active',request);
  assert.equal(reply.replies[0].status,'ok');
  assert.equal(reply.replies[0].requestedModel,'claude-code-default');
  assert.equal(reply.replies[0].advice,'原生独立意见');
  assert.doesNotMatch(JSON.stringify(reply),/private-test-location|fake-private-test|never-sent/);
  const q=f.quota(h,'--usage','--project',run).last;
  assert.equal(q.members.claude.tokens,1500);
  assert.deepEqual(q.members.claude.channels,{'claude-code':{records:1,reported:1,tokens:1500}});
  assert.equal(q.members.claude.records,1);
  call(h,'--active',request,'mock',true);
  assert.deepEqual(f.log(),['cc-check','cc-prompt']);
  assert.ok(!fs.readdirSync(f.dir).some(x=>x.startsWith('crew-cc-')));
});
test('auth rejection or incompatible installed CLI never sends a prompt',t=>{
  const {f,call,start}=setup(t);
  const modes=['cc-logged-out','cc-api','cc-oauth','cc-cloud','cc-old','cc-bad-auth'];
  for(const mode of modes){
    const {request}=start('codex',{...msg,task:msg.task+' '+mode},mode);
    const r=call('codex','--active',request,mode).replies[0];
    assert.equal(r.issue,'CLAUDE_LOGIN');assert.equal(r.retry,false);
  }
  assert.deepEqual(f.log(),modes.map(()=>'cc-check'));
  call('codex','--plan',msg,'no-claude',true);
  assert.deepEqual(f.log(),modes.map(()=>'cc-check'));
});
test('extra turns, truncation, tool activity, duplicate results and errors never become an approved answer',t=>{
  const {f,call,start}=setup(t);
  const modes=['cc-tool','cc-multi','cc-two','cc-error','cc-truncated','cc-refusal'];
  for(const mode of modes){
    const {request}=start('codex',{...msg,task:msg.task+' '+mode},mode);
    const r=call('codex','--active',request,mode).replies[0];
    assert.equal(r.status,'failed');assert.equal(r.retry,false);assert.equal(r.advice,undefined);
  }
  assert.deepEqual(f.log(),modes.flatMap(()=>['cc-check','cc-prompt']));
});
test('partial or impossible counters do not manufacture usage',()=>{
  assert.deepEqual(usage({input_tokens:10,output_tokens:3}),{input_tokens:10,output_tokens:3});
  for(const x of [{cache_read_input_tokens:null},{cache_creation_input_tokens:-3},{total_tokens:15},{output_tokens:1.8},{input_tokens:Number.MAX_SAFE_INTEGER}])
    assert.equal(usage({input_tokens:10,output_tokens:3,...x}),undefined);
});
test('an unavailable official account holds every peer, including a previously approved paid advisor',t=>{
  const {f,call,start}=setup(t);
  const job={...msg,members:['dsh','agy','claude'],allowPaid:true};
  const {request,run}=start('codex',job,'cc-api');
  const out=call('codex','--active',request,'cc-api');
  assert.equal(out.replies.length,3);
  assert.ok(out.replies.every(r=>r.status==='unavailable'&&r.retry===false));
  assert.equal(out.replies.find(r=>r.id==='dsh').issue,'GROUP_HELD');
  assert.deepEqual(f.log(),['cc-check']);
  const q=f.quota('codex','--usage','--project',run).last;
  assert.equal(q.members.dsh.statuses.unavailable,1);
  assert.equal(q.members.dsh.tokens,undefined);
});
test('quota preserves both routes from separate calls and withholds missing token counts',t=>{
  const {f,call,start,use}=setup(t);
  const a=start();
  call('codex','--active',a.request);
  const b=start('codex',{...msg,task:'测试问题 second'});
  call('codex','--active',b.request,'cc-unknown');
  use('agy');
  const c=start('codex',{...msg,task:'测试问题 third'});
  call('codex','--active',c.request);
  const q=f.quota('codex','--usage','--project').today.claude;
  assert.deepEqual(q.channels,{'claude-code':{records:2,reported:1,tokens:1500},'agy-cli':{records:1,reported:1,tokens:30}});
  assert.equal(q.tokens,1530);assert.equal(q.unknown,1);
});
