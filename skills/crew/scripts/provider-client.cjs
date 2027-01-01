'use strict';
const list=require('./provider-list.cjs');
const {call,issue}=require('./provider-http.cjs');
const {need}=require('./local-data.cjs');
const remote=v=>!!(v?.remote_model||v?.remote_host||v?.remote||v?.cloud||v?.is_remote||
  v?.details?.remote_host||v?.details?.remote_model||v?.type==='cloud'||v?.type==='remote');
const requireFormat=ok=>{if(!ok)throw issue('PROVIDER_FORMAT');};
function localModels(id,data){
  const rows=id==='ollama'?data.models:data.data;
  requireFormat(Array.isArray(rows)&&!data.error);
  return [...new Set(rows.filter(x=>!remote(x)).map(x=>id==='ollama'?x?.name||x?.model:x?.id)
    .filter(name=>list.validModel(id,name)))];
}
async function models(id){
  need(list.local(id));
  const demo={id,site:'local',enabled:false,model:'local',roles:[]};
  try{
    const data=await call(demo,'models');
    const items=localModels(id,data);
    return {id,models:items.slice(0,200),more:items.length>200,modelRequests:0};
  }catch{need(false,'无法查看本机模型列表，请核对本机服务。没有发送任务。');}
}
async function preflight(d,options){
  if(d.id==='ollama'){
    const info=await call(d,'inspect',{model:d.model},options);
    if(!info.details||!info.details.format||remote(info)||info.error||
       /^\s*FROM\s+[^\r\n]*(?:https?:\/\/|[:_-]cloud\b)/im.test(info.modelfile||'')||
       (Array.isArray(info.capabilities)&&!info.capabilities.includes('completion')))
      throw issue('PROVIDER_LOCAL');
  }else if(d.id==='lmstudio'){
    const info=await call(d,'models',null,options);
    if(!localModels(d.id,info).includes(d.model))throw issue('PROVIDER_LOCAL');
  }
}
function body(d,text){
  if(d.id==='grok')return {model:d.model,input:text,store:false};
  return {model:d.model,messages:[{role:'user',content:text}],stream:false};
}
function usage(id,r){
  if(id==='ollama')return {prompt_tokens:r.prompt_eval_count,completion_tokens:r.eval_count};
  const u=r.usage;
  if(!u||typeof u!=='object'||Array.isArray(u))return;
  return {...u,prompt_tokens:u.prompt_tokens??u.input_tokens,
    completion_tokens:u.completion_tokens??u.output_tokens,
    cached_input_tokens:u.cached_input_tokens??u.input_tokens_details?.cached_tokens,
    completion_tokens_details:u.completion_tokens_details??u.output_tokens_details};
}
function extract(id,r){
  requireFormat(!r.error&&!r.errors&&!r.tool_calls&&!r.function_call);
  let text;
  if(id==='grok'){
    if(r.status==='incomplete')throw issue('PROVIDER_TRUNCATED');
    requireFormat(r.status==='completed'&&Array.isArray(r.output)&&
      r.output.every(o=>o?.type==='message'||o?.type==='reasoning'));
    const messages=r.output.filter(o=>o.type==='message');
    requireFormat(messages.length===1);
    const [m]=messages;
    requireFormat(m.role==='assistant'&&(!m.status||m.status==='completed')&&Array.isArray(m.content)&&
      m.content.every(c=>c?.type==='output_text'&&typeof c.text==='string'));
    text=m.content.map(c=>c.text).join('\n');
  }else{
    let m;
    if(id==='ollama'){
      if(r.done_reason==='length')throw issue('PROVIDER_TRUNCATED');
      requireFormat(r.done===true&&(!r.done_reason||r.done_reason==='stop')&&!remote(r));
      m=r.message;
    }else{
      requireFormat(Array.isArray(r.choices)&&r.choices.length===1);
      const [c]=r.choices;
      if(c?.finish_reason==='length')throw issue('PROVIDER_TRUNCATED');
      requireFormat(c?.finish_reason==='stop');
      m=c.message;
    }
    requireFormat(m?.role==='assistant'&&!m.refusal&&!m.function_call&&
      (m.tool_calls==null||Array.isArray(m.tool_calls)&&m.tool_calls.length===0));
    text=m.content;
  }
  requireFormat(typeof text==='string'&&!!text.trim()&&!/<\/?(?:think(?:ing)?|analysis|reasoning)(?:\s|>)/i.test(text)&&
    !/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(text));
  const k=list.credential(id);
  requireFormat(!k||!text.includes(k));
  return text.trim();
}
async function ask(d,text,options={}){
  const entry=list.config(d);
  if(!entry.enabled||!text||typeof text!=='string')throw issue('PROVIDER_SETUP');
  const record=require('./meter.cjs').capture(d.id);
  await preflight(entry,options);
  const data=await call(entry,'chat',body(entry,text),options);
  record(usage(d.id,data));
  return extract(d.id,data);
}
module.exports={models,ask,extract,body,usage,localModels};
