'use strict';
const cp=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {capture}=require('./meter.cjs');
const cli=require('./availability.cjs'),host=require('./host.cjs');
const args=['exec','--json','--ephemeral','--ignore-user-config','--ignore-rules','--sandbox','read-only',
  '--skip-git-repo-check','--web-search','disabled','--no-read-memories','--no-subagents','--disable','shell_tool','-'];
function available(){return !!cli.installed('codex');}
function subscriber(file,options){
  const r=cp.spawnSync(file,['login','status'],{...options,encoding:'utf8',timeout:10000,maxBuffer:16384,stdio:'pipe'});
  return r.status===0&&/^\s*Logged in using ChatGPT(?:\s|$)/im.test((r.stdout||'')+'\n'+(r.stderr||''));
}
function run(file,options,message,signal,onActivity){
  const record=capture('gpt');
  return new Promise((resolve,reject)=>{
    let buf='',final='',ended=false,done=false;
    const proc=cp.spawn(file,args,{...options,stdio:['pipe','pipe','ignore']});
    function stop(){
      if(done)return;
      done=true;
      signal?.removeEventListener('abort',stop);
      try{proc.kill();}catch{}
      reject(Error('Codex 顾问未返回可用结果。'));
    }
    function read(line){
      if(!line.trim())return;
      if(ended)throw Error();
      const e=JSON.parse(line);
      if(e.type==='thread.started'||e.type==='turn.started')return;
      if(e.type==='turn.completed'){record(e.usage);ended=true;return;}
      if(!['item.started','item.updated','item.completed'].includes(e.type))throw Error();
      if(!['agent_message','reasoning','plan','todo_list'].includes(e.item?.type))throw Error();
      if(e.item.type==='agent_message'&&e.type==='item.completed'&&typeof e.item.text==='string')final=e.item.text.trim();
    }
    proc.on('error',stop);
    proc.stdin.on('error',stop);
    proc.stdout.setEncoding('utf8');
    proc.stdout.on('error',stop);
    proc.stdout.on('data',part=>{
      if(done)return;
      try{
        onActivity?.();buf+=part;
        if(buf.length>4*1024*1024)throw Error();
        const lines=buf.split('\n');buf=lines.pop();for(const line of lines)read(line);
      }catch{stop();}
    });
    proc.once('close',code=>{
      if(done)return;
      try{read(buf);}catch{stop();return;}
      if(code!==0||!final||!ended){stop();return;}
      done=true;signal?.removeEventListener('abort',stop);resolve(final);
    });
    signal?.addEventListener('abort',stop,{once:true});
    if(signal?.aborted){stop();return;}
    proc.stdin.end(message+'\n');
  });
}
async function ask(prompt,{signal,onActivity}={}){
  host.guard('gpt');
  if(typeof prompt!=='string'||!prompt.trim())throw Error();
  const file=cli.installed('codex');
  if(!file)throw Error();
  signal?.throwIfAborted();
  const parent=fs.realpathSync.native(os.tmpdir());
  if(!path.isAbsolute(parent)||parent.startsWith('\\\\'))throw Error();
  const cwd=fs.mkdtempSync(path.join(parent,'crew-gpt-'));
  try{
    const options={cwd,env:cli.environment(),shell:false,windowsHide:true};
    if(!subscriber(file,options))throw Error('请使用 ChatGPT 账号登录 Codex。');
    signal?.throwIfAborted();
    return await run(file,options,prompt,signal,onActivity);
  }finally{try{fs.rmdirSync(cwd);}catch{}}
}
module.exports={ask,available};
