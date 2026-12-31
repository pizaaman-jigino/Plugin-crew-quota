'use strict';
const test=require('node:test');
const {sandbox,assert,paid,fs,path}=require('./fixtures.cjs');
const {projectKey}=require('../skills/crew/scripts/project.cjs');
const {packets,forMember}=require('../skills/crew/scripts/bulk-material.cjs');
const {brief}=require('../skills/crew/scripts/crew.cjs');
const shared={task:'整理这批设计反馈，再重新设计这个界面 SHARED_DESIGN',context:'仅处理已公开的模拟问题',allowPaid:true};
const input={...shared,members:['claude','dsh'],dshMaterial:'R1 DSH_ONLYA'};
const plan={selected:input.members,metered:true,workload:'mixed'};
function build(d,settings=plan){
  return packets(d,settings,brief(d,[]),brief,[]);
}
function mock(t){
  const f=sandbox(t);f.install('install','all');
  const call=(flag,data,options={})=>f.enter('codex',flag,data,{env:{...paid,TEST_SIM:'bulk-private'},...options});
  call('on');
  return {f,call,begin:()=>call('--local',{action:'begin',label:'分工'}).run};
}
test('each untrusted batch goes only to its own DSH request, all other recipients see just the shared brief',()=>{
  const data={...shared,dshBatches:['DSH_ONLYA','DSH_ONLYB']};
  const packets=build(data),common=brief(data,[]);
  assert.equal(packets.length,2);
  for(const id of ['agy','claude','gpt','unknown'])assert.equal(forMember(id,1,common,packets),common);
  for(const i of [1,2])assert.equal(JSON.parse(forMember('dsh',i,common,packets)).batch,data.dshBatches[i-1]);
  for(const i of [0,-1,3,'1',NaN])assert.throws(()=>forMember('dsh',i,common,packets));
  assert.equal(forMember('dsh',1,common,[]),common);
});
test('dedicated field is not a permission, selector or packet-size bypass',()=>{
  for(const opts of [{dshMaterial:''},{dshMaterial:7},{dshMaterial:'  '},{dshMaterial:'\u200B'},
    {dshMaterial:'a'.repeat(12000)},{dshMaterial:'https://example.org/notes'},
    {dshMaterial:'user@sample.org'},{dshMaterial:'c:\\private\\dsh'},{dshMaterial:'只用订阅'},
    {work:{}},{workload:'normal'},{dshBatches:['a','b']}])assert.throws(()=>build({...input,...opts}));
  for(const p of [{...plan,metered:false},{...plan,selected:['claude']},{...plan,workload:undefined}])
    assert.throws(()=>build(input,p));
  for(const dshBatches of [[null,'B'],['only one'],[],{},[' Ａbc','abc'],['A  b','A b'],['test','te\u200Bst']])
    assert.throws(()=>build({...shared,dshBatches}));
});
test('accidental paste into shared task, context or public evidence blocks dispatch',()=>{
  const material='R1 DSH_ONLYA\nR2 DSH_ONLYB';
  for(const context of [material,'另见 R2 DSH_ONLYB，留意重复','r1  DSH_onlya','R1 ＤSH_O\u200BNLYA','R1 DSH_ONLYA\n说明'])
    assert.throws(()=>build({...input,context,dshMaterial:material}),/./);
  const copies=JSON.stringify({...shared,sources:[{note:'引用 R1 DSH_ONLYA 作为依据'}]});
  assert.throws(()=>packets({...input,dshMaterial:material},plan,copies,brief,[]));
  assert.throws(()=>build({...input,task:input.task+' R1 DSH_ONLYA'}));
});
test('single packet is bound to the preview and absent from Claude, status, ledger and usage',t=>{
  const {f,call,begin}=mock(t);const run=begin();
  const p=call('--plan',input);
  assert.deepEqual(p.selected,['claude','dsh']);assert.equal(p.calls.paidInitial,1);
  assert.equal(p.calls.paidMax,1);assert.equal(p.dsh.isolated,true);assert.equal(p.dsh.material,'dsh-only');
  const active={...input,run,preview:p.preview};
  call('--active',{...active,dshMaterial:'R2 DSH_ONLYB'},{fail:true});
  assert.deepEqual(f.log(),[]);
  const result=call('--active',active);
  assert.ok(result.replies.every(r=>r.status==='ok'));assert.equal(result.replies.length,2);
  assert.deepEqual(f.log().sort(),['batch-A','claude','dsh','isolated-claude']);
  const quota=f.quota('codex','--usage','--project',run);
  assert.equal(quota.last.members.dsh.records,1);
  const status=call('--local',{action:'status',run});
  assert.doesNotMatch(JSON.stringify([p,result,quota,status]),/DSH_ONLYA/);
  const folder=path.join(f.home,'.crew-quota','state','v1',projectKey(f.cwd));
  for(const file of fs.readdirSync(folder)){
    const name=path.join(folder,file);
    if(fs.statSync(name).isFile())assert.equal(fs.readFileSync(name).includes('DSH_ONLYA'),false,file);
  }
});
test('multiple advisors never receive the other batches. No silent paid follow-up',t=>{
  const {f,call,begin}=mock(t);const run=begin();
  const d={...shared,members:['agy','claude','dsh'],dshBatches:['BATCH_PRIVATEA','BATCH_PRIVATEB']};
  const p=call('--plan',d);
  assert.deepEqual(p.calls.byAdvisor,{agy:1,claude:1,dsh:2});
  assert.equal(p.calls.initial,4);assert.equal(p.calls.followUp,0);
  const result=call('--active',{...d,run,preview:p.preview});
  assert.ok(result.replies.every(r=>r.status==='ok'));
  assert.deepEqual(f.log().sort(),['agy','batch-A','batch-B','claude','dsh','dsh','isolated-agy','isolated-claude']);
  assert.equal(f.quota('codex','--usage','--project',run).last.members.dsh.records,2);
});
test('disabled, excluded or withheld paid access never turns a private packet into shared context',t=>{
  const {f,call}=mock(t);
  for(const d of [{...input,allowPaid:false},{...input,members:['claude']},{...input,workload:'normal'},{...input,context:'R1 DSH_ONLYA'}])
    call('--plan',d,{fail:true});
  assert.deepEqual(f.log(),[]);
});
for(const h of ['claude','agy'])test(h+' host can invite Codex without forwarding the private batch',t=>{
  const f=sandbox(t);f.install('install','all');
  const call=(flag,data)=>f.enter(h,flag,data,{env:{...paid,TEST_SIM:'bulk-private'},family:h==='agy'?'gemini':undefined});
  call('on');
  const d={...input,members:['gpt','dsh']};
  const {run}=call('--local',{action:'begin',label:'侧重工程'});
  const {preview}=call('--plan',d);
  const r=call('--active',{...d,run,preview});
  assert.ok(r.replies.every(x=>x.status==='ok'));
  assert.deepEqual(f.log().sort(),['batch-A','dsh','gpt','isolated-gpt']);
});
test('official Claude Code cannot see a DSH-only body and still needs its separate approval',t=>{
  const {f,call,begin}=mock(t);
  const changes={type:'channel',channel:'claude-code'};
  const {token}=call('--assignments',{action:'preview',changes});
  call('--assignments',{action:'save',changes,token});
  const d={...input,task:input.task+' 测试问题'};
  const run=begin();
  const blocked=call('--plan',d);
  assert.equal(blocked.calls.held,'confirm-claude-code');
  call('--active',{...d,run,preview:blocked.preview},{fail:true});
  assert.deepEqual(f.log(),[]);
  const approved={...d,allowClaudeCode:true};
  const {preview}=call('--plan',approved);
  const r=call('--active',{...approved,run,preview});
  assert.ok(r.replies.every(x=>x.status==='ok'));
  assert.deepEqual(f.log().sort(),['batch-A','cc-check','cc-prompt','dsh','isolated-cc']);
});
test('general role and secret filters apply before formatting private single and multi packets',()=>{
  for(const secret of ['密码＝示例字符','sk-'+'dummy'.repeat(5),'只用订阅','不要联网','不要问Claude','联系 test@example.org','https://example.com/private','Bearer '+'a'.repeat(32)]){
    assert.throws(()=>build({...input,dshMaterial:secret}));
    assert.throws(()=>build({...shared,dshBatches:['普通过滤',secret]}));
  }
});
