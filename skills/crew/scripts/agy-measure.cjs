'use strict';
const {check}=require('./agy-model.cjs');
const count=n=>Number.isSafeInteger(n)&&n>=0;
const deny=code=>{throw Object.assign(Error('Unavailable AGY receipt'),{code})};
// The provider's final usage already includes reasoning. Character counters are
// diagnostic only. Never retain a partial answer, tool names, or a conversation ID.
function tracker(requested,agent,prompt,notify){
  const profile=agent?.startsWith('crew-ideas-')?'creative':agent?'short-text':'standard';
  const started=performance.now();
  const elapsed=()=>Math.max(0,Math.round(performance.now()-started));
  let ready=false,conversation,ended=false;
  const stats={requested,profile,selection:'pending',promptChars:[...prompt].length,
    promptBytes:Buffer.byteLength(prompt),sent:false,phase:'starting'};
  const update=()=>notify?.({...stats,elapsedMs:elapsed()});
  update();
  function fail(code){update();deny(code)}
  function init(event){
    if(ready||ended)fail('AGY_FORMAT');
    const data=event.init;
    stats.selection=check(requested,data?.model,data?.thought_level??data?.effort).state;
    if(stats.selection!=='verified')fail('AGY_SELECTION');
    if(data.permission_mode!=='strict'||(agent?data.agent!==agent:!!data.agent))
      fail('AGY_PERMISSION');
    if(Array.isArray(data.tools))stats.listedTools=data.tools.length;
    conversation=event.conversation_id||data.conversation_id;
    if(event.conversation_id&&data.conversation_id&&event.conversation_id!==data.conversation_id)fail('AGY_FORMAT');
    ready=true;stats.confirmed=requested;stats.strict=true;
    stats.startupMs=elapsed();stats.phase='ready';update();
  }
  function checkTurn(event){
    if(!ready||ended)fail('AGY_FORMAT');
    if(event.event==='step_update'&&stats.sent&&stats.firstProgressMs===undefined){
      stats.firstProgressMs=elapsed();stats.phase='working';update();
    }
    for(const x of [event,event.step_update,event.result]){
      if(!x)continue;
      if(conversation&&x.conversation_id&&x.conversation_id!==conversation)fail('AGY_FORMAT');
      if(x.model!==undefined||x.model_id!==undefined){
        for(const id of [x.model,x.model_id].filter(x=>x!==undefined)){
          const result=check(requested,id,x.thought_level??x.effort);
          if(!['verified','model-only'].includes(result.state)){
            stats.selection='mismatch';delete stats.confirmed;fail('AGY_SELECTION');
          }
          if(result.state==='verified'&&event.result===x)stats.terminalModel=true;
        }
      }
    }
  }
  function report(result){
    ended=true;stats.phase='result';stats.resultMs=elapsed();
    if(count(result.num_turns))stats.turns=result.num_turns;
    if(typeof result.response==='string')stats.responseChars=[...result.response.trim()].length;
    const u=result.usage;
    if(count(u?.thinking_tokens)&&count(u.output_tokens)&&u.thinking_tokens<=u.output_tokens)
      stats.thinking=u.thinking_tokens;
    update();
  }
  return {init,checkTurn,report,finish:update,markSent(){stats.sent=true;stats.phase='submitted';update()},get ready(){return ready}};
}
module.exports={tracker};
