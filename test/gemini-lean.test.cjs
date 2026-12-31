'use strict';
const test=require('node:test');
const {sandbox,assert,fs,path,sim}=require('./fixtures.cjs');
const {stage}=require('../skills/crew/scripts/brief-mode.cjs');
test('isolated creative profile uses only static instructions, no default tools and cleans up its own file',t=>{
  const f=sandbox(t);
  assert.throws(()=>stage(f.cwd,'value from the request'));
  const a=stage(f.cwd,'creative');
  assert.match(a.name,/^crew-ideas-[0-9a-f]{16}$/);
  const raw=fs.readFileSync(path.join(f.cwd,'.agents','agents',a.name+'.md'),'utf8');
  for(const k of ['tools','mcpServers','skills','plugins','hooks'])assert.ok(raw.includes(k+': []'));
  assert.match(raw,/excludeDefaultComponents: true/);assert.match(raw,/distinct ideas/);
  assert.doesNotMatch(raw,/Write just the requested short text/);
  a.clean();assert.deepEqual(fs.readdirSync(f.cwd),[]);
});
for(const [mode,issue,sent,phase] of [
  ['idea-handshake-timeout','AGY_HANDSHAKE',false,'starting'],
  ['idea-disconnect','AGY_EXIT',true,'working']
])test('does not resend or discard a completed peer · '+phase,t=>{
  const f=sandbox(t);f.install('install','codex');
  const call=(flag,data,opts)=>f.enter('codex',flag,data,{env:sim,...opts});
  const changes={language:'zh'},q=call('--settings',{action:'preview',changes});
  call('--settings',{action:'save',changes,token:q.token});call('on');
  const task={task:'头脑风暴三个方向，再做复杂架构设计',allowPaid:false};
  const p=call('--plan',task);
  assert.equal(p.gemini.profile,'creative');
  const {run}=call('--local',{action:'begin',label:'Timeout case'});
  const args={run,...task,preview:p.preview};
  const out=call('--active',args,{env:{TEST_SIM:mode}});
  const failure=out.replies.find(x=>x.id==='agy'),complete=out.replies.find(x=>x.id==='claude');
  assert.equal(failure.issue,issue);assert.equal(failure.retry,false);
  assert.equal(failure.status,'failed');assert.equal(failure.execution.phase,phase);
  assert.equal(failure.execution.sent,sent);
  assert.equal(complete.status,'ok');assert.equal(complete.execution.profile,'standard');
  assert.equal(complete.execution.confirmed,'claude-opus-5-5-high');
  const last=f.quota('codex','--usage','--project',run).last.members;
  assert.equal(last.agy.execution.detail.sent,sent);
  assert.equal(last.agy.execution.detail.profile,'creative');
  assert.equal(last.claude.records,1);
  call('--active',args,{fail:true});assert.deepEqual(f.log().sort(),['agy','claude']);
});
