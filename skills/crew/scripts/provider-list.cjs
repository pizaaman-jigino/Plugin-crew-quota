'use strict';
// Only data from this table may select a transport. Never take addresses,
// credentials, arbitrary headers, CLI arguments or prompt prefixes from a task.
const {need,shape}=require('./local-data.cjs');
const {domains}=require('./preferences.cjs');
const definitions={
  grok:{label:'Grok',sites:['global'],prefix:/^grok-[a-z0-9]/i},
  qwen:{label:'Qwen',sites:['cn','sg','us','jp'],prefix:/^qwen[a-z0-9.-]/i},
  kimi:{label:'Kimi',sites:['cn','intl'],prefix:/^(?:kimi|moonshot)-[a-z0-9]/i},
  glm:{label:'GLM',sites:['cn','intl'],prefix:/^glm-[a-z0-9]/i},
  ollama:{label:'Ollama',sites:['local'],port:11434},
  lmstudio:{label:'LM Studio',sites:['local'],port:1234}
};
const ids=Object.freeze(Object.keys(definitions));
const known=id=>typeof id==='string'&&ids.includes(id);
const local=id=>known(id)&&!!definitions[id].port;
const paid=id=>known(id)&&!local(id);
function keyName(id){if(paid(id))return 'CREW_'+id.toUpperCase()+'_API_KEY';}
const label=id=>definitions[id].label;
const zones={cn:'cn-beijing',sg:'ap-southeast-1',us:'us-east-1',jp:'ap-northeast-1'};
const oldQwen={cn:'dashscope.aliyuncs.com',sg:'dashscope-intl.aliyuncs.com'};
function validModel(id,model){
  if(!known(id)||typeof model!=='string'||model.length>96||!model||
    /(?:\.\.|cloud|remote|https?|[\\@?#]|\b(?:sk-|xai-|api[-_]?key|bearer)|[a-z0-9_-]{48,})/i.test(model))return false;
  if(local(id))return /^(?:[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*(?::[a-z0-9][a-z0-9._-]*)?$/i.test(model);
  return definitions[id].prefix.test(model)&&/^[a-z0-9][a-z0-9._-]*$/i.test(model);
}
function config(d){
  shape(d,['id','site','workspace','model','roles','enabled']);
  const {id,site,model,roles,enabled,workspace}=d;
  need(known(id)&&definitions[id].sites.includes(site),'请选择支持的助手和服务地区。');
  need(validModel(id,model),'请填写该助手的文字模型编号，不要填密钥、网址、远程模型或文件路径。');
  need(typeof enabled==='boolean'&&Array.isArray(roles)&&roles.length<=domains.length&&
    new Set(roles).size===roles.length&&roles.every(v=>domains.includes(v)),'请检查助手开关和分工。');
  if(workspace!==undefined)need(id==='qwen'&&typeof workspace==='string'&&
    /^[a-z0-9](?:[a-z0-9-]{0,60}[a-z0-9])?$/.test(workspace)&&!/^sk-|^xn--/.test(workspace),'请核对百炼业务空间编号。');
  if(id==='qwen')need(workspace||Object.hasOwn(oldQwen,site),'所选地区需要百炼业务空间编号。');
  return {id,model,site,...(workspace?{workspace}:{}),roles:domains.filter(v=>roles.includes(v)),enabled};
}
function address(d){
  const {id,site,workspace}=config(d);
  if(local(id))return {hostname:'127.0.0.1',port:definitions[id].port,path:id==='ollama'?'/api/chat':'/v1/chat/completions'};
  if(id==='grok')return {hostname:'api.grok.com',path:'/v1/responses'};
  if(id==='qwen')return {hostname:workspace?workspace+'.'+zones[site]+'.maas.aliyuncs.com':oldQwen[site],
    path:'/compatible-mode/v1/chat/completions'};
  if(id==='kimi')return {hostname:site==='cn'?'api.moonshot.cn':'api.moonshot.ai',path:'/v1/chat/completions'};
  return {hostname:site==='cn'?'open.bigmodel.cn':'api.z.ai',path:'/api/paas/v4/chat/completions'};
}
function credential(id){
  if(!paid(id))return;
  const value=process.env[keyName(id)];
  if(typeof value==='string'&&/^[A-Za-z0-9._~+/=-]{12,512}$/.test(value)&&!/^sk-sp-/i.test(value))return value;
}
function all(){
  return ids.map(id=>({id,label:label(id),sites:[...definitions[id].sites],paid:paid(id),
    ...(local(id)?{loopback:definitions[id].port}:{keyVariable:keyName(id)})}));
}
module.exports={ids,known,local,paid,label,keyName,validModel,config,address,credential,all};
