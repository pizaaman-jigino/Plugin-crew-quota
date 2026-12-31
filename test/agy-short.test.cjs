'use strict';
const {test}=require('node:test');
const {sandbox,assert,fs,path,paid}=require('./fixtures.cjs');
const {shape,stage}=require('../skills/crew/scripts/brief-mode.cjs');
const options={task:'把活动写成一段中文邀请，正文不超过100个汉字。只交付正文。',context:'周末带一本书，分成三组。',members:['agy'],domain:'ideas',effort:'standard',allowPaid:false,shortText:true};
const basic={effort:'standard',selected:['agy'],domain:'ideas',evidence:{required:false,count:0}};
test('short mode is narrow and respects protected assignments and explicit effort',()=>{
  assert.ok(shape(options,basic).shortText);
  for(const [d,p] of [[{shortText:false},{}],[{shortText:undefined},{}],[{context:'需要评估合同风险。'},{}],[{context:'一'.repeat(850)},{}],[{task:'短邀请只交付正文500字'},{}],
    [{task:'请设计邀请页面并编写代码，只交付正文。'},{}],[{work:{}},{}],[{}, {effort:'high'}],[{},{domain:'numbers'}],[{},{selected:['agy','dsh']}],
    [{},{selected:['claude']}],[{},{duties:{lead:['agy']}}],[{},{evidence:{count:1}}],[{},{preference:{applied:true}}]])assert.ok(!shape({...options,...d},{...basic,...p}).shortText);
});
test('temporary named agent has no requested tools, leaves unexpected workspace files untouched',t=>{
  const f=sandbox(t),p=stage(f.cwd),dir=path.join(f.cwd,'.agents','agents');
  const file=path.join(dir,p.name+'.md'),raw=fs.readFileSync(file,'utf8');
  assert.match(raw,/^tools: \[\]$/m);assert.match(raw,/^excludeDefaultComponents: true$/m);assert.doesNotMatch(raw,/周末|context/);
  p.clean();assert.deepEqual(fs.readdirSync(f.cwd),[]);
  const q=stage(f.cwd),outside=path.join(dir,'unknown');fs.writeFileSync(outside,'owned by another');
  q.clean();assert.equal(fs.readFileSync(outside,'utf8'),'owned by another');
});
test('short profile pinned through preview, gateway and read-only usage detail',t=>{
  const f=sandbox(t);f.install('install','codex');
  const call=(flag,q,fail=false)=>f.enter('codex',flag,q,{env:{...paid,TEST_SIM:'brief'},fail});
  call('on');const {run}=call('--local',{action:'begin',label:'short test'});
  const p=call('--plan',options);assert.equal(p.calls.max,1);assert.equal(p.modelChoice,'gemini-4-neon-low');
  call('--active',{...options,run,preview:p.preview,shortText:false},true);assert.deepEqual(f.log(),[]);
  const r=call('--active',{...options,run,preview:p.preview}).replies[0];
  assert.equal(r.status,'ok');assert.equal(r.execution.confirmed,p.modelChoice);
  assert.equal(r.execution.sent,true);assert.equal(r.execution.thinking,6);
  const u=f.quota('codex','--usage','--project',run).last.members.agy;
  assert.equal(u.tokens,30);assert.equal(u.execution.verified,1);assert.equal(u.execution.thinking,6);
  assert.deepEqual(f.log(),['agy']);
});
for(const mode of ['wrong-model','wrong-policy'])test('no send and no retry if handshake fails '+mode,t=>{
  const f=sandbox(t);f.install('install','codex');
  const call=(flag,q)=>f.enter('codex',flag,q,{env:{...paid,TEST_SIM:mode}});
  call('on');const {run}=call('--local',{action:'begin',label:'guarded'});
  const p=call('--plan',options);
  const r=call('--active',{...options,run,preview:p.preview}).replies[0];
  assert.equal(r.status,'failed');assert.equal(r.execution.sent,false);assert.equal(r.retry,false);
  assert.equal(r.issue,mode==='wrong-model'?'AGY_SELECTION':'AGY_PERMISSION');
  assert.deepEqual(f.log(),['agy']);
});
