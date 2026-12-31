'use strict';
// Model slugs in print mode include the level. ACP surfaces two selectors.
const valid=/^((?:gemini-4-(?:neon|carbon|hydrogen)|claude-(?:sonnet|opus)-5-5))(?:-(low|medium|high|xhigh|max|none))?$/;
function split(id){
  const m=typeof id==='string'&&valid.exec(id);
  return m?{id:m[1],level:m[2],family:m[1].startsWith('gemini-')?'gemini':'claude'}:null;
}
function check(requested,selected,level){
  const req=split(requested),actual=split(selected);
  if(!req?.level)throw Error('Invalid AGY selection');
  if(selected==null||selected==='')return {state:'unreported'};
  if(!actual||actual.id!==req.id||actual.level&&actual.level!==req.level||
     level!==undefined&&level!==req.level)return {state:'mismatch'};
  if(!(level||actual.level))return {state:'model-only',model:req.id,family:req.family};
  return {state:'verified',model:requested,family:req.family,level:req.level};
}
function option(opts,k){
  const matches=Array.isArray(opts)?opts.filter(x=>x?.category===k||x?.id===k):[];
  if(matches.length>1)throw Error('Ambiguous selection');
  return matches[0];
}
function values(o){return (o?.options||[]).flatMap(x=>x.options||[x]).map(x=>x.value)}
function read(requested,opts){
  const model=option(opts,'model'),level=option(opts,'thought_level')||option(opts,'reasoning_effort');
  if([model,level].some(o=>o?.options&&o.currentValue&&!values(o).includes(o.currentValue)))return {state:'mismatch'};
  return check(requested,model?.currentValue,level?.currentValue);
}
function assertVerified(v){
  if(v.state!=='verified')throw Object.assign(Error('Unconfirmed AGY configuration'),{code:'AGY_SELECTION',state:v.state});
  return v;
}
// The caller owns the RPC correlation and only provides one live session.
// No generation, fallback, model probing by prompt or changes to another session.
async function select(rpc,session,requested){
  const {sessionId,configOptions,models}=session||{},expected=split(requested);
  const model=option(configOptions,'model');
  if(!sessionId||!expected?.level||!model?.id)throw Error('Missing AGY session or model');
  const full=models?.availableModels?.some(m=>m.modelId===requested)||values(model).includes(requested);
  if(!full&&!values(model).includes(expected.id))throw Error('Model not offered');
  const apply=async(configId,value)=>{
    const reply=await rpc('session/set_config_option',{sessionId,configId,value});
    if(!Array.isArray(reply?.configOptions)||reply.sessionId!==undefined&&reply.sessionId!==sessionId)
      throw Error('Missing AGY acknowledgement');
    return reply.configOptions;
  };
  let state=await apply(model.id,full?requested:expected.id);
  if(!full){
    const choice=option(state,'model');
    const level=option(state,'thought_level')||option(state,'reasoning_effort');
    if(choice?.currentValue!==expected.id||!level?.id||!values(level).includes(expected.level))
      throw Error('Invalid model/level pair');
    if(level.currentValue!==expected.level)state=await apply(level.id,expected.level);
  }
  return {...assertVerified(read(requested,state)),source:'acp-session'};
}
module.exports={split,check,read,select};
