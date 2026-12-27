'use strict';
// The test subprocess always runs in an isolated account simulation. No real login or network.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),cp=require('node:child_process');
const assert=require('node:assert/strict'),{randomUUID}=require('node:crypto');
const root=path.resolve(__dirname,'..'),{places}=require('../lib/manifest.cjs');
function sandbox(t){
  const base=fs.realpathSync.native(os.tmpdir()),dir=fs.mkdtempSync(path.join(base,'cq-suite-'));
  const home=path.join(dir,'朋友 A'),cwd=path.join(dir,'小项目 B');
  fs.mkdirSync(home);fs.mkdirSync(cwd);
  const session=randomUUID(),env={HOME:home,USERPROFILE:home,TEST_HOME:home,TMP:dir,TEMP:dir,TMPDIR:dir,
    PATH:path.dirname(process.execPath),LANG:'en_US.UTF-8',NODE_NO_WARNINGS:'1',CI:'1'};
  for(const k of ['SystemRoot','windir','SystemDrive','ComSpec','PATHEXT'])if(process.env[k])env[k]=process.env[k];
  t.after(()=>{
    assert.equal(path.dirname(dir),base);assert.match(path.basename(dir),/^cq-suite-[a-zA-Z0-9]+$/);
    assert.equal(fs.realpathSync.native(dir),dir);
    fs.rmSync(dir,{recursive:true,maxRetries:4,retryDelay:50});
  });
  const file=(h,skill='crew',name='entry.cjs')=>path.join(home,places[h],skill,'scripts',name);
  function invoke(args,data,opts={}){
    const out=cp.spawnSync(process.execPath,['--require',__filename,...args],{
      cwd:opts.cwd||cwd,env:{...env,...opts.env},input:opts.stdin??(data===undefined?'':JSON.stringify(data)),encoding:'utf8',
      shell:false,windowsHide:true,timeout:30000,maxBuffer:1024*1024});
    if(out.error)throw out.error;
    if(opts.fail){assert.notEqual(out.status,0,'expected rejection');return out.stderr;}
    assert.equal(out.status,0,'fixture command failed '+out.stderr.slice(-640));
    if(opts.raw)return out.stdout;
    return JSON.parse(out.stdout);
  }
  function install(...args){return invoke([path.join(root,'install.cjs'),...args],undefined,{raw:true});}
  function enter(h,flag,data,opts={}){
    const extra=opts.extra|| (h==='codex'?[]:['--session',opts.session||session]);
    if(opts.family)extra.push('--family',opts.family);
    return invoke([file(h),flag,...extra],data,{...opts,env:{
      ...(h==='codex'?{CODEX_THREAD_ID:opts.session||session}:h==='claude'?{CLAUDECODE:'1'}:{}),...opts.env}});
  }
  function quota(h,...args){return invoke([file(h,'quota','quota.cjs'),...args]);}
  const log=()=>fs.existsSync(path.join(home,'calls'))?fs.readFileSync(path.join(home,'calls'),'utf8').trim().split('\n'):[];
  return {root,dir,home,cwd,env,session,invoke,file,install,enter,quota,log};
}
function intercept(){
  assert.equal(fs.realpathSync.native(os.homedir()),process.env.TEST_HOME);
  const {EventEmitter}=require('node:events'),{PassThrough}=require('node:stream');
  const trace=id=>fs.appendFileSync(path.join(os.homedir(),'calls'),id+'\n');
  const mode=process.env.TEST_SIM;
  const file=process.argv[1]||'';
  const blocked=()=>{trace('unexpected');throw Error('unexpected external access');};
  const https=require('node:https');
  require('node:net').Socket.prototype.connect=blocked;
  https.request=blocked;
  if(!file.endsWith('entry.cjs')&&!file.endsWith('quota.cjs'))return;
  if(!mode){
    cp.spawn=cp.spawnSync=blocked;
    return;
  }
  const scripts=path.dirname(file),dir=file.endsWith('entry.cjs')?scripts:path.resolve(scripts,'../../crew/scripts');
  const cli=require(path.join(dir,'availability.cjs'));
  cli.installed=tool=>mode==='none'||mode==='paid-only'?undefined:path.join(os.homedir(),'stub-'+tool);
  const check=opt=>{
    assert.equal(opt.shell,false);
    for(const k of ['CREW_DEEPSEEK_API_KEY','CODEX_THREAD_ID','CLAUDECODE','NODE_OPTIONS','OPENAI_API_KEY'])assert.equal(opt.env[k],undefined);
    assert.equal(opt.env.CREW_CHILD,'1');
  };
  cp.spawnSync=(exe,args,opts)=>{
    check(opts);assert.equal(path.basename(exe),'stub-codex');assert.deepEqual(args,['login','status']);
    return {status:0,stderr:mode==='api-login'?'Logged in using an API key':'Logged in using ChatGPT'};
  };
  const spawn=cp.spawn;
  cp.spawn=(exe,args,opts)=>{
    if(mode==='work'&&exe===process.execPath){
      assert.deepEqual(args,['--test','--test-reporter=tap','checks.test.cjs']);
      return spawn(exe,args,opts);
    }
    check(opts);const child=new EventEmitter();
    child.stdout=new PassThrough();child.stdin=new PassThrough();child.kill=()=>{};
    if(mode.startsWith('quota')){
      assert.deepEqual(args,['usage','--json']);
      trace('quota-agy');
      child.stderr=new PassThrough();
      setImmediate(()=>{
        if(mode==='quota-ok'){
          const bucket={remainingFraction:0.72,window:'weekly'};
          child.stdout.end(JSON.stringify({groups:[{name:'Gemini',buckets:[bucket]},{name:'Claude / GPT',buckets:[bucket]}]}));
          child.emit('close',0);
        }else{
          child.stderr.end('deadline exceeded with test-private-output');
          child.stdout.end();
          child.emit('close',1);
        }
      });
      return child;
    }
    const gpt=path.basename(exe)==='stub-codex';
    const id=gpt?'gpt':args[args.indexOf('--model')+1].startsWith('claude-')?'claude':'agy';
    if(gpt)for(const flag of ['--no-subagents','--ephemeral','--ignore-user-config','--no-read-memories','shell_tool','read-only'])assert.ok(args.includes(flag));
    else assert.ok(args.includes('--sandbox')&&args.includes('--disable-slash-commands'));
    trace(id);
    let got='';
    child.stdin.on('data',part=>{got+=part;});
    child.stdin.on('finish',()=>setImmediate(()=>{
      assert.ok(got.length>8);
      if(mode==='custom'){
        assert.match(got,/Reply in English/);assert.match(got,/Use a short answer/);
        assert.match(got,/本轮主责设计与表达/);
        assert.doesNotMatch(got,/preferences\.json|quotaSources|agySeconds|settingsVersion|settings\.lock/);
      }
      const content=mode==='work'?JSON.stringify(id==='gpt'?{writes:{title:'春游日记'},checks:{}}:{writes:{},checks:{title:[['has','春游']]}}):'已独立检查';
      const emit=x=>child.stdout.write(JSON.stringify(x)+'\n');
      if(gpt){
        emit({type:'thread.started'});
        if(mode==='tool')emit({type:'item.started',item:{type:'command_execution'}});
        emit({type:'item.completed',item:{type:'agent_message',text:content}});
        emit({type:'turn.completed',usage:{input_tokens:1000,output_tokens:500,cached_input_tokens:600}});
      }else{
        emit({event:'result',result:{status:'SUCCESS',response:content,usage:{input_tokens:21,output_tokens:9}}});
      }
      child.stdout.end();child.emit('close',0);
    }));
    return child;
  };
  https.request=(opts,cb)=>{
    assert.equal(opts.hostname,'api.deepseek.com');assert.equal(opts.path,'/chat/completions');assert.equal(opts.method,'POST');
    assert.ok(opts.rejectUnauthorized);trace('dsh');
    const req=new EventEmitter();
    req.end=body=>setImmediate(()=>{
      const payload=JSON.parse(body);
      assert.equal(payload.model,'deepseek-flash');assert.equal(Object.hasOwn(payload,'max_tokens'),false);
      const res=new PassThrough();res.statusCode=mode==='redirect'?302:200;cb(res);
      if(!res.destroyed)res.end(JSON.stringify({choices:[{finish_reason:mode==='short'?'length':'stop',message:{content:'核对完成'}}],
        usage:{prompt_tokens:1000,prompt_cache_hit_tokens:600,completion_tokens:500,total_tokens:1500,completion_tokens_details:{reasoning_tokens:200}}}));
    });
    return req;
  };
}
if(process.env.TEST_HOME&&require.main!==module&&process.env.CI==='1'&&process.execArgv.includes(__filename))intercept();
const keyName='CREW_DEEPSEEK_API_KEY';
module.exports={sandbox,root,places,assert,randomUUID,fs,path,sim:{TEST_SIM:'mock'},paid:{TEST_SIM:'mock',[keyName]:'simulated-value'.repeat(2)}};
