'use strict';
// Identity never comes from the task, an advisor, the working tree or the list of installed CLIs.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {createHash,randomUUID}=require('node:crypto');
const places=Object.freeze({codex:'.agents/skills',claude:'.claude/skills',agy:'.gemini/config/skills'});
const labels=Object.freeze({codex:'Codex',claude:'Claude Code',agy:'Antigravity'});
const channels=Object.freeze({gpt:'codex',agy:'agy',claude:'agy',dsh:'deepseek'});
const families=Object.freeze({gpt:'gpt',agy:'gemini',claude:'claude',dsh:'deepseek'});
const uuid=s=>typeof s==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(s)&&!/^0[-0]+$/.test(s);
function refuse(publicMessage){throw Object.assign(Error(publicMessage),{publicMessage});}
function detect(dir=__dirname,env=process.env,home=os.homedir()){
  const canon=p=>process.platform==='win32'?p.toLowerCase():p;
  let id;
  try{
    const real=canon(fs.realpathSync.native(dir)),base=fs.realpathSync.native(home);
    id=Object.keys(places).find(name=>real===canon(path.join(base,places[name],'crew','scripts')));
  }catch{}
  const untrusted=reason=>({id:id||'unknown',label:labels[id]||'未识别',reason,verified:false});
  if(!id)return untrusted('请从已安装的技能目录运行。');
  const cx=env.CODEX_THREAD_ID,cc=env.CLAUDECODE==='1'||env.CLAUDE_SESSION_ID;
  if(env.CREW_CHILD==='1'||(cx&&id!=='codex')||(cc&&id!=='claude'))
    return untrusted('宿主信息冲突或检测到嵌套调用。请直接从当前应用打开对应技能。');
  if(id==='codex'&&!uuid(cx))return untrusted('未确认 Codex 对话。若在 Antigravity 中使用，请安装 agy 入口。');
  const thirdParty=id==='claude'&&['ANTHROPIC_BASE_URL','CLAUDE_CODE_USE_BEDROCK','CLAUDE_CODE_USE_VERTEX','CLAUDE_CODE_USE_FOUNDRY'].some(k=>env[k]);
  return {id,label:labels[id],verified:true,family:id==='codex'?'gpt':id==='claude'&&!thirdParty?'claude':null};
}
function resolve(base,family){
  if(family!==undefined&&!Object.values(families).includes(family))refuse('未知模型系列，请先核实当前模型。');
  if(base.family&&family&&base.family!==family)refuse('当前模型与入口冲突，未派工。');
  const model=base.family||family||null,excluded={};
  for(const id of Object.keys(channels)){
    if(!base.verified)excluded[id]=base.reason;
    else if(channels[id]===base.id)excluded[id]='当前主平台';
    else if(!model)excluded[id]='当前模型待确认';
    else if(families[id]===model||base.id==='claude'&&id==='claude')excluded[id]='同一模型系列';
  }
  return Object.freeze({...base,family:model,excluded:Object.freeze(excluded)});
}
let ctx=resolve(detect()),session,configured=false;
function init(argv){
  if(configured)refuse('本进程已绑定会话。');
  const args=argv.slice(1),options=new Map();
  while(args.length){
    const k=args.shift(),v=args.shift();
    if(!['--family','--session'].includes(k)||options.has(k)||!v||v.startsWith('-'))refuse('会话参数无效。');
    options.set(k,v);
  }
  ctx=resolve(detect(),options.get('--family'));
  const supplied=options.get('--session');
  if(ctx.id==='codex'&&supplied)refuse('Codex 使用当前对话，不能指定其他会话。');
  const native=ctx.id==='codex'?process.env.CODEX_THREAD_ID:ctx.id==='claude'?process.env.CLAUDE_SESSION_ID:undefined;
  if(supplied&&(!uuid(supplied)||native&&native!==supplied))refuse('会话编号无效或不一致。');
  session=native||supplied;
  configured=true;
}
function thread(){
  if(!configured||!ctx.verified||!uuid(session))refuse('缺少当前对话编号，请回到主平台打开技能。');
  const s=createHash('sha256').update('crew/host/v1/'+ctx.id+'/'+session.toLowerCase()).digest('hex');
  return [s.slice(0,8),s.slice(8,12),s.slice(12,16),s.slice(16,20),s.slice(20,32)].join('-');
}
function guard(id){
  thread();
  if(!Object.hasOwn(channels,id)||ctx.excluded[id])refuse('不能调用当前主持人、同系列模型或未确认的顾问。');
}
function begin(){
  if(!ctx.verified||ctx.id!=='agy')refuse('只有 Antigravity 入口需要生成本次对话编号。');
  return {session:randomUUID()};
}
function summary(){return {host:ctx.id,platform:ctx.label,family:ctx.family,verified:ctx.verified,excluded:ctx.excluded,...(ctx.reason?{reason:ctx.reason}:{})};}
module.exports={detect,resolve,init,thread,guard,begin,summary,places};
