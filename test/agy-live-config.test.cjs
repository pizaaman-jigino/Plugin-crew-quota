'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {check,read,select}=require('../skills/crew/scripts/agy-model.cjs');
const {tracker}=require('../skills/crew/scripts/agy-measure.cjs');
const claude='claude-sonnet-5-5-medium',gemini='gemini-4-neon-low';
const cfg=(name,level)=>[{id:'model',type:'select',currentValue:name,options:['claude-sonnet-5-5','gemini-4-neon'].map(value=>({value}))},
  {id:'thought_level',type:'select',currentValue:level,options:['low','medium','high'].map(value=>({value}))}];
const state={sessionId:'sample',configOptions:cfg('gemini-4-neon','high'),models:{availableModels:[claude,gemini].map(modelId=>({modelId}))}};
test('AGY 1.6.4 split model and thought level round trip in one session',async()=>{
  const requested=[];
  async function rpc(method,{configId,value,sessionId}){
    assert.equal(method,'session/set_config_option');assert.equal(configId,'model');assert.equal(sessionId,'sample');
    requested.push(value);
    return {configOptions:value===claude?cfg('claude-sonnet-5-5','medium'):cfg('gemini-4-neon','low')};
  }
  assert.equal((await select(rpc,state,claude)).family,'claude');
  assert.equal((await select(rpc,state,gemini)).model,gemini);
  assert.deepEqual(requested,[claude,gemini]);
});
test('split-only clients set the selected model then read back both fields',async()=>{
  let calls=0;
  const rpc=async(m,p)=>{calls++;assert.equal(p.configId,calls===1?'model':'thought_level');
    return {configOptions:cfg('gemini-4-neon',calls===1?'high':'low')};};
  assert.equal((await select(rpc,{...state,models:null},gemini)).level,'low');assert.equal(calls,2);
});
test('missing or contradictory levels, stale sessions, unknown alias and duplicate options cannot confirm',async()=>{
  assert.equal(check(gemini,'gemini-4-neon').state,'model-only');
  assert.equal(check(gemini,null).state,'unreported');
  assert.equal(check(claude,'claude-unknown-high').state,'mismatch');
  assert.equal(check(gemini,gemini,'medium').state,'mismatch');
  const c=cfg('gemini-4-neon','low');
  assert.throws(()=>read(gemini,[...c,c[0]]));
  for(const x of [{sessionId:'different',configOptions:c},{configOptions:[c[0]]},{configOptions:[]},{configOptions:cfg('gemini-4-neon','high')},{configOptions:cfg('claude-sonnet-5-5','low')},{}])
    await assert.rejects(select(async()=>x,state,gemini));
  await assert.rejects(select(async()=>{assert.fail('unknown model must never be proposed')},state,'gemini-4-neon-max'));
});
test('reject mismatched init before sending text, reject a changed provider or conversation later',()=>{
  const make=()=>tracker(gemini,'only-this-agent','sensitive fixture',()=>{});
  const event={conversation_id:'C',init:{model:gemini,permission_mode:'strict',agent:'only-this-agent'}};
  for(const part of [{model:claude},{agent:'other'},{permission_mode:'auto'},{model:'gemini-4-neon'}]){
    const t=make();assert.throws(()=>t.init({...event,init:{...event.init,...part}}));assert.ok(!t.ready);
  }
  for(const result of [{conversation_id:'other'},{model:claude},{model_id:'other'}]){
    const t=make();t.init(event);assert.throws(()=>t.checkTurn({result}));
  }
});
test('count the last output once, expose thinking as a subset and do not retain private text',()=>{
  let reported;const prompt='短文fixture',t=tracker(gemini,null,prompt,x=>reported=x);
  t.init({init:{model:gemini,permission_mode:'strict',tools:['example-tool']}});t.markSent();
  t.checkTurn({result:{model:gemini}});
  t.report({response:'private-example',num_turns:1,usage:{input_tokens:10,output_tokens:12,thinking_tokens:9}});
  assert.equal(reported.thinking,9);assert.equal(reported.promptBytes,Buffer.byteLength(prompt));assert.equal(reported.listedTools,1);
  assert.ok(reported.terminalModel);assert.doesNotMatch(JSON.stringify(reported),/fixture|example-tool|private-example/);
  for(const n of [13,-1,1.5,null,undefined]){
    const x=tracker(gemini,null,prompt,v=>reported=v);x.init({init:{model:gemini,permission_mode:'strict'}});
    x.report({usage:{thinking_tokens:n,output_tokens:12}});assert.equal(reported.thinking,undefined);
  }
});
