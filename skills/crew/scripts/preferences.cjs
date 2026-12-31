'use strict';
// A single OS account owns the settings. No settings or scripts are loaded from a project.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {createHash,randomUUID}=require('node:crypto');
const ids=Object.freeze({codex:'gpt',gemini:'agy',claude:'claude',deepseek:'dsh'});
const members=Object.keys(ids);
const domains=['ideas','study','research','design','code','numbers','review','general'];
const sha=x=>createHash('sha256').update(x).digest('hex');
const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.getPrototypeOf(x)===Object.prototype;
function fail(publicMessage){throw Object.assign(Error(),{publicMessage});}
const invalid='设置选项有误。请用设置菜单核对。 / Invalid preference. Check the settings menu.';
const unsafe='无法安全访问个人设置，请检查用户目录和文件权限。 / Check the home folder and permissions.';
const stale='设置已变化，请重新预览。 / Settings changed. Preview again.';
const corrupt='个人设置损坏，已暂停派工。请在设置中恢复默认。 / Invalid settings. Reset them before dispatch.';
function ensure(test,message=invalid){if(!test)fail(message);}
function defaults(){
  return {advisors:[...members],roles:{},adaptive:true,collaboration:'once',language:'auto',
    style:'normal',maxPaidCalls:null,quotaScope:'project',quotaSources:['codex','agy','deepseek'],agySeconds:45};
}
// Patches merge one domain at a time. A null preference clears that domain.
function merge(current,patch){
  ensure(plain(patch)&&Object.keys(patch).every(k=>Object.hasOwn(defaults(),k)));
  const v={...current,...patch};
  ensure(Array.isArray(v.advisors)&&v.advisors.length<=members.length&&
    v.advisors.every(x=>members.includes(x))&&new Set(v.advisors).size===v.advisors.length);
  v.advisors=members.filter(x=>v.advisors.includes(x));
  ensure(plain(v.roles)&&Object.keys(v.roles).every(k=>domains.includes(k)));
  const roles={...current.roles,...v.roles};
  v.roles={};
  for(const k of domains){
    if(!Object.hasOwn(roles,k)||roles[k]===null)continue;
    ensure(members.includes(roles[k])||roles[k]==='host');
    v.roles[k]=roles[k];
  }
  ensure(typeof v.adaptive==='boolean'&&['once','chat'].includes(v.collaboration));
  ensure(['auto','zh','en'].includes(v.language)&&['brief','normal','detailed'].includes(v.style));
  ensure(v.maxPaidCalls===null||Number.isSafeInteger(v.maxPaidCalls)&&v.maxPaidCalls>=0);
  ensure(['project','all'].includes(v.quotaScope));
  const sources=['codex','agy','deepseek'];
  ensure(Array.isArray(v.quotaSources)&&v.quotaSources.every(k=>sources.includes(k))&&
    new Set(v.quotaSources).size===v.quotaSources.length);
  v.quotaSources=sources.filter(k=>v.quotaSources.includes(k));
  ensure(Number.isInteger(v.agySeconds)&&v.agySeconds>=15&&v.agySeconds<=300,
    'AGY 等待时间请填 15 至 300 的整数秒。 / Enter a whole number from 15 to 300 seconds.');
  return v;
}
function guarded(run){
  try{return run();}catch(err){if(err?.publicMessage)throw err;fail(unsafe);}
}
function folder(create=false){
  const home=fs.realpathSync.native(os.homedir());
  ensure(path.isAbsolute(home)&&!home.startsWith('\\\\'),unsafe);
  const dir=path.join(home,'.crew-quota');
  if(create)try{fs.mkdirSync(dir,{mode:0o700});}catch(e){if(e.code!=='EEXIST')throw e;}
  const st=fs.lstatSync(dir,{throwIfNoEntry:false});
  if(!st&&!create)return null;
  ensure(st?.isDirectory()&&!st.isSymbolicLink()&&fs.realpathSync.native(dir)===dir,unsafe);
  return dir;
}
function snapshot(){
  return guarded(()=>{
    const dir=folder(),file=dir&&path.join(dir,'preferences.json');
    const st=file&&fs.lstatSync(file,{throwIfNoEntry:false});
    if(!st)return {settings:defaults(),version:'defaults',saved:false};
    ensure(st.isFile()&&st.nlink===1&&!st.isSymbolicLink()&&st.size<=16384,unsafe);
    const fd=fs.openSync(file,fs.constants.O_RDONLY|(fs.constants.O_NOFOLLOW||0));
    let data;
    try{
      const s=fs.fstatSync(fd);
      ensure(s.isFile()&&s.dev===st.dev&&s.ino===st.ino&&s.nlink===1&&s.size<=16384,unsafe);
      data=fs.readFileSync(fd);
    }finally{fs.closeSync(fd);}
    const version=sha(data);
    try{
      const obj=JSON.parse(data.toString('utf8'));
      if(plain(obj)&&Number.isInteger(obj.schema)&&obj.schema>1)
        return {version,saved:true,error:'请更新到新版再调整设置。 / Update the app to edit newer settings.',newer:true};
      ensure(plain(obj)&&Object.keys(obj).length===3&&obj.schema===1&&
        typeof obj.revision==='string'&&/^[a-f0-9-]{36}$/.test(obj.revision)&&plain(obj.settings));
      ensure(Object.keys(obj.settings).length===Object.keys(defaults()).length);
      return {settings:merge(defaults(),obj.settings),version,saved:true};
    }catch{return {version,saved:true,error:corrupt};}
  });
}
function current(){
  const state=snapshot();
  if(state.error)fail(state.error);
  return state;
}
function propose(state,request){
  if(state.newer||state.error&&!request.reset)fail(state.error);
  const next=request.reset?defaults():merge(state.settings,request.changes);
  const different=Object.keys(next).filter(k=>JSON.stringify(next[k])!==JSON.stringify(state.settings?.[k]));
  const token=sha(JSON.stringify(['crew-settings-1',state.version,!!request.reset,next]));
  return {settings:next,changed:different,token};
}
function commit(request,token){
  return guarded(()=>{
    const dir=folder(true),guard=path.join(dir,'settings.lock');
    const file=path.join(dir,'preferences.json'),tmp=path.join(dir,'.preferences-'+randomUUID()+'.tmp');
    let lock;
    try{lock=fs.openSync(guard,'wx',0o600);}catch{
      fail('设置正在保存或目录不可写，请稍后重试。 / Settings are busy or read-only. Try again later.');
    }
    let created=false;
    try{
      const versioned=snapshot(),p=propose(versioned,request);
      ensure(p.token===token,stale);
      if(!p.changed.length)return {...versioned,changed:[]};
      const data=JSON.stringify({schema:1,revision:randomUUID(),settings:p.settings},null,2)+'\n';
      const fd=fs.openSync(tmp,'wx',0o600);
      created=true;
      try{fs.writeFileSync(fd,data);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
      ensure(snapshot().version===versioned.version&&folder()===dir,stale);
      fs.renameSync(tmp,file);
      created=false;
      return {settings:p.settings,version:sha(data),saved:true,changed:p.changed};
    }finally{
      if(created)try{fs.unlinkSync(tmp);}catch{}
      fs.closeSync(lock);fs.unlinkSync(guard);
    }
  });
}
// Saving always requires a preview of exactly this change and the same prior state.
function command(req,quotaOnly=false){
  ensure(plain(req));
  if(req.action==='show'){ensure(Object.keys(req).length===1);return snapshot();}
  const save=req.action==='save';
  ensure(save||req.action==='preview');
  const reset=req.reset===true;
  ensure(Object.keys(req).every(k=>k==='action'||k===(reset?'reset':'changes')||save&&k==='token'));
  if(!reset)ensure(plain(req.changes)&&Object.keys(req.changes).length>0);
  if(quotaOnly)ensure(!reset&&Object.keys(req.changes).every(k=>['quotaScope','quotaSources','agySeconds'].includes(k)));
  const state=snapshot(),proposal=propose(state,req);
  if(!save)return proposal;
  ensure(typeof req.token==='string'&&proposal.token===req.token,stale);
  return commit(req,req.token);
}
async function cli(quotaOnly=false,handler){
  if(process.stdin.isTTY)return handler?handler({action:'show'}):snapshot();
  process.stdin.setEncoding('utf8');
  let data='';
  for await(const part of process.stdin){data+=part;ensure(data.length<=(handler?16384:4096));}
  let request;
  try{request=data.trim()?JSON.parse(data.replace(/^\uFEFF/,'')):{action:'show'};}catch{fail(invalid);}
  return handler?handler(request):command(request,quotaOnly);
}
function allowed(settings,id){
  return settings.advisors.some(name=>ids[name]===id)&&(id!=='dsh'||settings.maxPaidCalls!==0);
}
function withinBudget(settings,requests){
  if(requests>0&&(!allowed(settings,'dsh')||settings.maxPaidCalls!==null&&requests>settings.maxPaidCalls))
    fail('本次 DeepSeek 调用超过个人设置，未发送。 / The plan exceeds your DeepSeek call limit. Nothing sent.');
}
function replyHints(settings){
  const hints=[];
  if(settings.language==='en')hints.push('Reply in English.');
  if(settings.language==='zh')hints.push('请用中文回答。');
  if(settings.style==='brief')hints.push('Use a short answer. / 简要回答。');
  if(settings.style==='detailed')hints.push('Explain the important choices in detail. / 详细说明关键取舍。');
  return hints.length?'Unless the task specifies otherwise, follow these reply preferences. '+hints.join(' '):'';
}
module.exports={defaults,merge,current,snapshot,command,cli,allowed,withinBudget,replyHints,ids,domains,folder,guarded};
