'use strict';
const test=require('node:test');
const {sandbox,assert,paid,randomUUID,fs,path}=require('./fixtures.cjs');
for(const [h,family,expected] of [['codex',null,['agy','claude']],['claude',null,['agy','gpt']],['agy','gemini',['gpt']],['agy','claude',['gpt']]]){
  test('end to end, no self or fallback — '+h+' / '+(family||'default'),t=>{
    const f=sandbox(t);f.install('install','all');
    const call=(flag,obj,opts)=>f.enter(h,flag,obj,{env:paid,family,...opts});
    const input={task:'为社团周末活动提出创意',route:'all'};
    const preview=call('--plan',input);
    assert.equal(preview.host,h);
    assert.deepEqual([...preview.selected].sort(),expected);
    assert.equal(preview.paidRequests,0);
    assert.match(preview.preview,/^[a-f0-9]{64}$/);
    const {run}=call('--local',{action:'begin',label:'校园活动'});
    const active={...input,run,preview:preview.preview};
    call('--active',active,{fail:true});
    call('on');
    call('--active',{...active,task:'任务有变化'},{fail:true});
    call('--active',{...active,allowPaid:true},{fail:true});
    call('--active',active,{fail:true,session:randomUUID()});
    if(family)call('--active',active,{family:'gpt',fail:true});
    assert.deepEqual(f.log(),[]);
    const result=call('--active',active);
    assert.equal(result.host,h);
    assert.deepEqual(result.replies.map(r=>r.id).sort(),expected);
    for(const r of result.replies){assert.equal(r.status,'ok');assert.notEqual(r.recorded,false);}
    call('--active',active,{fail:true});
    assert.deepEqual(f.log().sort(),expected);
    call('--local',{action:'finish',run,progress:'核对完成'});
    call('--local',{action:'review',run,ratings:expected.map(id=>({id,adopted:true,keyFix:false}))});
    const u=f.quota('agy','--usage','--project',run);
    assert.equal(u.last.run,run);assert.equal(u.coverage.partial,false);
    for(const id of expected){
      const member=u.last.members[id];
      assert.equal(member.records,1);assert.equal(member.tokens,id==='gpt'?1500:30);
      assert.equal(u.today[id].records,1);assert.equal(u.week[id].records,1);
    }
    const perf=f.quota('claude','--performance','--project',run);
    if(expected.includes('gpt'))assert.equal(perf.last.members.gpt.performance.adopted,1);
    call('off');
    assert.equal(call('status').active,false);
  });
}
test('paid opt-in, one ledger entry, no double counting, explicit follow-up only',t=>{
  const f=sandbox(t);f.install('install','claude');
  const call=(flag,obj,opts)=>f.enter('claude',flag,obj,{env:paid,...opts});
  call('on');
  const draft={task:'核算本次清单',draft:'草案检查共计六件物品'};
  const input={task:draft.task,members:['dsh'],allowPaid:true,dshReview:true};
  const {preview,paidRequests}=call('--plan',input);
  assert.equal(paidRequests,2);
  const {run}=call('--local',{action:'begin',label:'清单'});
  assert.deepEqual(f.log(),[]);
  const result=call('--active',{...input,run,preview});
  assert.equal(result.replies[0].status,'ok');
  const row=f.quota('claude','--usage','--project',run).last.members.dsh;
  assert.equal(row.tokens,1500);assert.equal(row.records,1);assert.equal(row.estimatedCny.min,'0.00241200');
  assert.ok(['0.00241200','0.00482400'].includes(row.estimatedCny.max));
  call('--review',{...draft,run},{fail:true});
  assert.deepEqual(f.log(),['dsh']);
  const data={...draft,run,allowPaid:true};
  const review=call('--review',data);
  assert.equal(review.replies[0].status,'ok');
  call('--review',data,{fail:true});
  const again=f.quota('claude','--usage','--project',run);
  assert.equal(again.last.members.dsh.records,2);assert.equal(again.last.members.dsh.tokens,3000);
  assert.deepEqual(f.log(),['dsh','dsh']);
  const other=path.join(f.dir,'另外的项目');fs.mkdirSync(other);
  const isolated=f.invoke([f.file('claude','quota','quota.cjs'),'--usage','--project'],null,{cwd:other});
  assert.equal(isolated.last,null);assert.equal(isolated.week.dsh?.records??0,0);
});
for(const [mode,id,expected] of [['api-login','gpt','failed'],['tool','gpt','failed'],['redirect','dsh','failed'],['short','dsh','truncated']]){
  test('fail closed, never retry — '+mode,t=>{
    const f=sandbox(t);f.install('install','claude');
    const call=(flag,data)=>f.enter('claude',flag,data,{env:{...paid,TEST_SIM:mode}});
    const input={task:'核对内容',members:[id],allowPaid:true};
    call('on');
    const {preview}=call('--plan',input);
    const {run}=call('--local',{action:'begin',label:'故障验证'});
    const r=call('--active',{...input,run,preview}).replies[0];
    assert.equal(r.status,expected);assert.equal(r.retry,false);
    assert.deepEqual(f.log(),mode==='api-login'?[]:[id]);
    const u=f.quota('claude','--usage','--project');
    assert.equal(u.last.members[id].records,1);
    if(mode==='short')assert.equal(u.last.members.dsh.tokens,1500);
    else assert.equal(u.last.members[id].unknown,1);
  });
}
