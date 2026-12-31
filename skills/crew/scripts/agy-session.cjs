'use strict';
// Optional local control-plane check, explicitly initiated. One fresh, empty
// session. Never prompt, resume, connect to a previous chat or enable tools.
const cp=require('node:child_process'),os=require('node:os'),fs=require('node:fs'),path=require('node:path');
const {installed,environment}=require('./availability.cjs');
const {select,read,split}=require('./agy-model.cjs');
const fail=()=>Object.assign(Error('AGY configuration unavailable'),{publicMessage:'未能同时确认 AGY 型号和档位。没有发送任务。 / AGY model and effort unconfirmed. No prompt sent.'});
const keys=['initialize','session/new','session/set_config_option'];
async function open(){
  const exe=installed('agy');
  if(!exe||process.env.CREW_CHILD==='1')throw fail();
  const temp=fs.realpathSync.native(os.tmpdir());
  if(!path.isAbsolute(temp)||temp.startsWith('\\\\'))throw fail();
  const cwd=fs.mkdtempSync(path.join(temp,'crew-selection-'));
  const agent=cp.spawn(exe,['acp','--stdio','--sandbox','--include-default-customizations=false','--disable-telemetry'],
    {cwd,env:environment(),windowsHide:true,shell:false,stdio:['pipe','pipe','ignore']});
  let closed=false,pending,sequence=0,tail='',session,current,options,selecting=false,observed;
  const exit=()=>{try{if(agent.exitCode==null)agent.kill()}catch{}};
  const done=new Promise(resolve=>{
    agent.once('close',()=>{
      closed=true;stop();process.off('exit',exit);
      try{fs.rmdirSync(cwd)}catch{}
      resolve();
    });
  });
  process.once('exit',exit);
  function stop(){
    if(pending){clearTimeout(pending.timer);pending.reject(fail());pending=null;}
    if(closed)return;
    closed=true;current=null;
    try{agent.stdin.end()}catch{}
    setTimeout(exit,2500).unref();
  }
  function send(message){
    if(!closed)agent.stdin.write(JSON.stringify({jsonrpc:'2.0',...message})+'\n');
  }
  function rpc(method,params){
    if(closed||pending||!keys.includes(method))throw fail();
    const id=++sequence;
    return new Promise((resolve,reject)=>{
      pending={id,resolve,reject,timer:setTimeout(stop,45000)};
      send({id,method,params});
    });
  }
  function receive(m){
    if(m.method){
      if(m.id!=null)send({id:m.id,error:{code:-32601,message:'Not supported'}});
      const u=m.params?.update;
      if(m.method==='session/update'&&session&&m.params?.sessionId===session.sessionId&&u?.sessionUpdate==='config_option_update'){
        if(!Array.isArray(u.configOptions)){stop();return;}
        // A notification can trail the preceding selection. Only the matching
        // RPC response confirms a switch. A later notification may revoke it.
        if(selecting&&pending)return;
        observed=u.configOptions;
        if(!selecting&&current&&read(current.model,observed).state!=='verified')current=null;
      }
      return;
    }
    if(!pending||pending.id!==m.id||m.error||!m.result)return stop();
    const p=pending;pending=null;clearTimeout(p.timer);p.resolve(m.result);
  }
  for(const s of [agent,agent.stdin,agent.stdout])s.on('error',stop);
  agent.stdout.setEncoding('utf8').on('data',s=>{
    if(closed)return;
    tail+=s;if(tail.length>1024*1024)return stop();
    const rows=tail.split('\n');tail=rows.pop();
    try{for(const line of rows)if(line.trim())receive(JSON.parse(line))}catch{stop()}
  });
  try{
    const h=await rpc('initialize',{protocolVersion:1,clientCapabilities:{fs:{readTextFile:false,writeTextFile:false},terminal:false},clientInfo:{name:'crew-session-check',version:'1.0'}});
    if(h.protocolVersion!==1)throw fail();
    session=await rpc('session/new',{cwd,mcpServers:[]});
    if(typeof session?.sessionId!=='string'||!session.sessionId||!Array.isArray(session?.configOptions))throw fail();
    options=session.configOptions;
    return {
      async choose(model){
        if(closed||selecting||!split(model)?.level)throw fail();
        selecting=true;current=null;observed=null;
        try{
          const settled=await select(async(method,p)=>{
            const reply=await rpc(method,p);options=reply.configOptions;return reply;
          },{...session,configOptions:options},model);
          if(closed||observed&&read(model,observed).state!=='verified')throw fail();
          current=Object.freeze(settled);return current;
        }catch{throw fail()}finally{selecting=false}
      },
      current:()=>closed?null:current,alive:()=>!closed,
      async close(){stop();await done}
    };
  }catch{stop();await done;throw fail()}
}
async function verify(){
  const host=require('./host.cjs');host.thread();
  if(host.summary().host==='agy')throw fail();
  let s='';process.stdin.setEncoding('utf8');
  for await(const chunk of process.stdin){s+=chunk;if(s.length>700)throw fail()}
  const v=JSON.parse(s.replace(/^\uFEFF/,''));
  if(v?.confirmed!==true||Object.keys(v).some(k=>!['confirmed','models'].includes(k))||
    !Array.isArray(v.models)||v.models.length<1||v.models.length>4||!v.models.every(x=>split(x)?.level))throw fail();
  const app=await open(),results=[];
  try{
    for(const name of v.models)results.push(await app.choose(name));
    return {confirmed:results,prompts:0,scope:'temporary-session'};
  }finally{await app.close()}
}
module.exports={open,verify};
