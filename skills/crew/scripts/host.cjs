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
    // A fixed, opt-in user-local preview slot for exercising an installed release
    // without replacing a personal skill. Never accept a path from the task.
    if(!id&&env.CREW_LOCAL_PREVIEW==='1'){
      const candidate=Object.keys(places).find(name=>real===canon(path.join(base,'.crew-quota','preview',places[name],'crew','scripts')));
      if(candidate){
        const file=path.join(dir,'..','.crew-quota-install.json'),st=fs.lstatSync(file);
        if(!st.isFile()||st.nlink!==1||st.size>1024)throw Error('Invalid preview install.');
        const mark=JSON.parse(fs.readFileSync(file,'utf8'));
        if(mark.product==='crew-quota'&&mark.name==='crew'&&mark.host===candidate)id=candidate;
      }
    }
  }catch{}
  const untrusted=reason=>({id:id||'unknown',label:labels[id]||'未识别 / Unknown',reason,verified:false});
  if(!id)return untrusted('请使用已安装的技能。 / Run the installed skill.');
  const cx=env.CODEX_THREAD_ID,cc=env.CLAUDECODE==='1'||env.CLAUDE_SESSION_ID;
  if(env.CREW_CHILD==='1'||(cx&&id!=='codex')||(cc&&id!=='claude'))
    return untrusted('入口冲突或嵌套调用，请从主应用直接打开。 / Conflicting host or nested call. Open the skill in your host app.');
  if(id==='codex'&&!uuid(cx))return untrusted('未确认 Codex 对话。在 Antigravity 中请安装 agy 入口。 / Codex chat unverified. For Antigravity, install the agy entry.');
  const thirdParty=id==='claude'&&['ANTHROPIC_BASE_URL','CLAUDE_CODE_USE_BEDROCK','CLAUDE_CODE_USE_VERTEX','CLAUDE_CODE_USE_FOUNDRY'].some(k=>env[k]);
  return {id,label:labels[id],verified:true,family:id==='codex'?'gpt':id==='claude'&&!thirdParty?'claude':null};
}
function resolve(base,family,channel='agy'){
  if(family!==undefined&&!Object.values(families).includes(family))refuse('请确认当前模型系列。 / Confirm the active model family.');
  if(base.family&&family&&base.family!==family)refuse('模型与入口冲突，未派工。 / Model and host disagree. No requests sent.');
  const model=base.family||family||null,excluded={};
  for(const id of Object.keys(channels)){
    if(!base.verified)excluded[id]=base.reason;
    else if((id==='claude'&&channel==='claude-code'?'claude':channels[id])===base.id)excluded[id]='当前主平台 / Current host';
    else if(!model)excluded[id]='当前模型待确认 / Confirm the active model';
    else if(families[id]===model||base.id==='claude'&&id==='claude')excluded[id]='同一模型系列 / Same model family';
  }
  return Object.freeze({...base,family:model,excluded:Object.freeze(excluded)});
}
let ctx=resolve(detect()),session,configured=false;
function init(argv){
  if(configured)refuse('本进程已绑定会话。 / This process already has a session.');
  const args=argv.slice(1),options=new Map();
  while(args.length){
    const k=args.shift(),v=args.shift();
    if(!['--family','--session'].includes(k)||options.has(k)||!v||v.startsWith('-'))refuse('会话参数无效。 / Invalid session options.');
    options.set(k,v);
  }
  ctx=resolve(detect(),options.get('--family'));
  const supplied=options.get('--session');
  if(ctx.id==='codex'&&supplied)refuse('Codex 使用当前对话。 / Codex uses the current chat only.');
  const native=ctx.id==='codex'?process.env.CODEX_THREAD_ID:ctx.id==='claude'?process.env.CLAUDE_SESSION_ID:undefined;
  if(supplied&&(!uuid(supplied)||native&&native!==supplied))refuse('会话编号无效或不一致。 / Invalid or mismatched session ID.');
  session=native||supplied;
  configured=true;
}
function thread(){
  if(!configured||!ctx.verified||!uuid(session))refuse('缺少会话编号，请从主应用打开技能。 / Missing session ID. Open the skill in your host app.');
  const s=createHash('sha256').update('crew/host/v1/'+ctx.id+'/'+session.toLowerCase()).digest('hex');
  return [s.slice(0,8),s.slice(8,12),s.slice(12,16),s.slice(16,20),s.slice(20,32)].join('-');
}
function guard(id,channel){
  thread();
  if(!Object.hasOwn(channels,id)||resolve(ctx,ctx.family||undefined,channel).excluded[id])refuse('已跳过主持人、同系列模型或未确认的顾问。 / Crew skips the host, its model family and unverified advisors.');
}
function begin(){
  if(!ctx.verified||ctx.id!=='agy')refuse('只有 Antigravity 需要生成会话编号。 / Only Antigravity needs a generated session ID.');
  return {session:randomUUID()};
}
function summary(channel){
  const {excluded}=resolve(ctx,ctx.family||undefined,channel);
  return {host:ctx.id,platform:ctx.label,family:ctx.family,verified:ctx.verified,excluded,...(ctx.reason?{reason:ctx.reason}:{})};
}
module.exports={detect,resolve,init,thread,guard,begin,summary,places};
