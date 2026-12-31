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
  cli.installed=tool=>mode==='none'||mode==='paid-only'||mode==='no-'+tool?undefined:path.join(os.homedir(),'stub-'+tool);
  const check=opt=>{
    assert.equal(opt.shell,false);
    for(const k of ['CREW_DEEPSEEK_API_KEY','CODEX_THREAD_ID','CLAUDECODE','NODE_OPTIONS','OPENAI_API_KEY'])assert.equal(opt.env[k],undefined);
    assert.equal(opt.env.CREW_CHILD,'1');
  };
  cp.spawnSync=(exe,args,opts)=>{
    if(path.basename(exe)==='stub-claude'){
      check(opts);
      assert.deepEqual(args.slice(-2),['auth','status']);
      assert.ok(args.includes('--restricted'));
      assert.equal(opts.env.ANTHROPIC_API_KEY,undefined);
      assert.equal(opts.env.CLAUDE_CODE_OAUTH_TOKEN,undefined);
      assert.equal(opts.env.ANTHROPIC_BASE_URL,undefined);
      assert.equal(path.dirname(opts.cwd),path.dirname(os.homedir()));
      assert.match(path.basename(opts.cwd),/^crew-cc-/);
      assert.deepEqual(fs.readdirSync(opts.cwd),[]);
      trace('cc-check');
      const methods={'cc-api':'api_key','cc-oauth':'oauth_token'};
      const login={loggedIn:mode!=='cc-logged-out',authMethod:methods[mode]||'claude.ai',
        apiProvider:mode==='cc-cloud'?'bedrock':'firstParty',configDirectory:'private-test-location',email:'fake-private-test'};
      return {status:mode==='cc-old'?1:0,stdout:mode==='cc-bad-auth'?'invalid':JSON.stringify(login)};
    }
    check(opts);assert.equal(path.basename(exe),'stub-codex');assert.deepEqual(args,['login','status']);
    return {status:0,stderr:mode==='api-login'?'Logged in using an API key':'Logged in using ChatGPT'};
  };
  const spawn=cp.spawn;
  cp.spawn=(exe,args,opts)=>{
    if(mode==='steps'&&exe===process.execPath){
      assert.equal(args.length,3);
      assert.deepEqual(args.slice(0,2),['--test','--test-reporter=tap']);
      assert.ok(['first.test.cjs','last.test.cjs'].includes(args[2]));
      return spawn(exe,args,opts);
    }
    if(['work','bulk-files','bulk-files-bad'].includes(mode)&&exe===process.execPath){
      assert.deepEqual(args,['--test','--test-reporter=tap','checks.test.cjs']);
      return spawn(exe,args,opts);
    }
    check(opts);const child=new EventEmitter();
    child.stdout=new PassThrough();child.stdin=new PassThrough();child.kill=()=>{};
    if(args[0]==='acp'){
      assert.ok(args.includes('--sandbox'));assert.ok(args.includes('--include-default-customizations=false'));
      const offered=['gemini-4-neon-low','claude-sonnet-5-5-medium'];
      const configOptions=name=>[{id:'model',currentValue:name.slice(0,name.lastIndexOf('-'))},{id:'thought_level',currentValue:name.split('-').at(-1)}];
      child.stdin.on('data',s=>{
        const {id,method,params}=JSON.parse(s);trace(method);
        assert.ok(['initialize','session/new','session/set_config_option'].includes(method));
        if(method==='session/new')assert.deepEqual(params.mcpServers,[]);
        if(method==='session/set_config_option')assert.equal(params.sessionId,'ephemeral-fixture');
        const result=method==='initialize'?{protocolVersion:1}:method==='session/new'?
          {sessionId:'ephemeral-fixture',configOptions:configOptions(offered[0]),models:{availableModels:offered.map(modelId=>({modelId}))}}:
          {configOptions:configOptions(mode==='stale-control'?offered[0]:params.value)};
        setImmediate(()=>child.stdout.write(JSON.stringify({jsonrpc:'2.0',id,result})+'\n'));
      });
      child.stdin.on('finish',()=>setImmediate(()=>{child.stdout.end();child.emit('close',0)}));
      return child;
    }
    if(path.basename(exe)==='stub-claude'){
      assert.equal(opts.env.CLAUDE_CODE_DISABLE_CLAUDE_MDS,'1');
      assert.equal(opts.env.ANTHROPIC_API_KEY,undefined);
      assert.equal(opts.env.CLAUDE_CODE_OAUTH_TOKEN,undefined);
      for(const flag of ['--restricted','-p','--no-session-persistence','--strict-mcp-config','--disable-slash-commands','--no-chrome'])
        assert.ok(args.includes(flag));
      for(const [flag,value] of [['--tools',''],['--setting-sources',''],['--disallowedTools','mcp__*'],['--max-turns','1'],['--output-format','json']])
        assert.equal(args[args.indexOf(flag)+1],value);
      assert.equal(args.includes('--bare'),false);
      assert.doesNotMatch(JSON.stringify(args),/confidential-fixture|测试问题/);
      assert.equal(JSON.parse(args[args.indexOf('--settings')+1]).disableAllHooks,true);
      trace('cc-prompt');
      let got='';
      child.stdin.on('data',chunk=>{got+=chunk;});
      child.stdin.on('finish',()=>setImmediate(()=>{
        assert.match(got,/confidential-fixture|测试问题/);
        if(mode==='bulk-private'){
          assert.match(got,/SHARED_DESIGN/);
          assert.doesNotMatch(got,/DSH_ONLY|BATCH_PRIVATE/);
          assert.match(got,/不得猜测其结果/);
          trace('isolated-cc');
        }
        assert.doesNotMatch(got,/settingsVersion|\.crew-quota|anthropic|fake-private-test|private-test-location/i);
        const u={input_tokens:100,cache_creation_input_tokens:200,cache_read_input_tokens:700,output_tokens:500};
        const out={type:'result',subtype:'success',num_turns:1,result:'原生独立意见',is_error:false,
          stop_reason:'end_turn',permission_denials:[],usage:u,total_cost_usd:0.55};
        if(mode==='cc-tool')out.permission_denials.push({tool_name:'Read'});
        if(mode==='cc-refusal')out.is_error=true;
        if(mode==='cc-unknown')delete out.usage;
        if(mode==='cc-multi')out.num_turns=2;
        if(mode==='cc-truncated')out.stop_reason='max_tokens';
        const line=JSON.stringify(out);
        child.stdout.write(line.slice(0,25));
        child.stdout.end(line.slice(25)+(mode==='cc-two'?line:''));
        child.emit('close',mode==='cc-error'?1:0);
      }));
      return child;
    }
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
    if(id==='agy'&&mode==='idea-handshake-timeout'){
      // Only the 45-second startup timer is shortened in this sandbox.
      const original=globalThis.setTimeout;
      globalThis.setTimeout=(fn,delay,...rest)=>{
        if(delay!==45000)return original(fn,delay,...rest);
        globalThis.setTimeout=original;
        setImmediate(()=>{assert.equal(got,'');fn();});
        return {};
      };
      return child;
    }
    child.stdin.on('finish',()=>setImmediate(()=>{
      assert.ok(got.length>8);
      if(id==='agy'&&mode==='idea-disconnect'){
        child.stdout.write(JSON.stringify({event:'step_update',step_update:{state:'ACTIVE'}})+'\n');
        child.stdout.end();child.emit('close',1);return;
      }
      if(mode==='private-notes')assert.doesNotMatch(got,/内部示例词|LOCALCARD|MEMORYNOTE|memory_entries|efficiencySource|medianTokens/);
      if(mode==='duties'){
        assert.match(got,id==='claude'?/本轮只负责独立复核/:/本轮负责主做/);
        assert.doesNotMatch(got,/作品集|AGY）|settingsVersion|\.crew-quota|内部称谓/);
      }
      if(mode==='idea-split'){
        const arg=args[args.indexOf('--model')+1];
        if(id==='agy'){
          assert.equal(arg,'gemini-4-neon-medium');
          assert.ok(args.includes('--agent'));
          const key=args[args.indexOf('--agent')+1];
          assert.match(key,/^crew-ideas-[a-f0-9]{16}$/);
          assert.match(got,/只负责创意发散/);assert.doesNotMatch(got,/负责独立推理和可行性复核/);
          const profile=fs.readFileSync(path.join(opts.cwd,'.agents','agents',key+'.md'),'utf8');
          assert.match(profile,/excludeDefaultComponents: true/);
          assert.doesNotMatch(profile,/头脑风暴|复杂架构/);
        }else{
          assert.equal(id,'claude');assert.equal(arg,'claude-opus-5-5-high');
          assert.ok(!args.includes('--agent'));
          assert.doesNotMatch(got,/只负责创意发散/);assert.match(got,/负责独立推理和可行性复核/);
        }
      }
      if(mode==='custom'){
        assert.match(got,/Reply in English/);assert.match(got,/Use a short answer/);
        assert.match(got,/本轮主责设计与表达/);
        assert.doesNotMatch(got,/preferences\.json|quotaSources|agySeconds|settingsVersion|settings\.lock/);
      }
      if(!gpt&&mode==='brief') {
      const req=JSON.parse(got).message.content;
      assert.ok(args.includes('--agent'));assert.equal(args[args.indexOf('--model')+1],'gemini-4-neon-low');
      assert.match(req,/只交付正文/);assert.doesNotMatch(req,/偏好秘密|private-material/);
    }
      if(mode==='bulk-private'){
        assert.match(got,/SHARED_DESIGN/);
        assert.doesNotMatch(got,/DSH_ONLY|BATCH_PRIVATE|\.crew-quota/);
        assert.match(got,/不得猜测其结果/);
        trace('isolated-'+id);
      }
      const content=mode.startsWith('bulk-files')?JSON.stringify({writes:{},checks:{first:[['has','红']],second:[['has','蓝']]}}):
        mode==='work'?JSON.stringify(id==='gpt'?{writes:{title:'春游日记'},checks:{}}:{writes:{},checks:{title:[['has','春游']]}}):'已独立检查';
      const emit=x=>child.stdout.write(JSON.stringify(x)+'\n');
      if(gpt){
        emit({type:'thread.started'});
        if(mode==='tool')emit({type:'item.started',item:{type:'command_execution'}});
        emit({type:'item.completed',item:{type:'agent_message',text:content}});
        emit({type:'turn.completed',usage:{input_tokens:1000,output_tokens:500,cached_input_tokens:600}});
      }else{
        emit({event:'result',result:{status:'SUCCESS',response:content,num_turns:1,usage:{input_tokens:21,output_tokens:9,...(mode==='brief'?{thinking_tokens:6}:{})}}});
      }
      child.stdout.end();child.emit('close',0);
    }));
    if(!gpt)setImmediate(()=>{
      const agent=args.includes('--agent')?args[args.indexOf('--agent')+1]:undefined;
      const model=mode==='wrong-model'?'gemini-4-neon-xhigh':args[args.indexOf('--model')+1];
      const init={model,permission_mode:mode==='wrong-policy'?'auto':'strict',agent,tools:[]};
      child.stdout.write(JSON.stringify({event:'init',init})+'\n');
      if(['wrong-model','wrong-policy'].includes(mode))assert.equal(got,'');
    });
    return child;
  };
  https.request=(opts,cb)=>{
    assert.equal(opts.hostname,'api.deepseek.com');assert.equal(opts.path,'/chat/completions');assert.equal(opts.method,'POST');
    assert.ok(opts.rejectUnauthorized);trace('dsh');
    const req=new EventEmitter();
    req.end=body=>setImmediate(()=>{
      const payload=JSON.parse(body);
      if(mode==='private-notes')assert.doesNotMatch(String(body),/内部示例词|LOCALCARD|MEMORYNOTE|memory_entries|efficiencySource|medianTokens/);
      assert.equal(payload.model,'deepseek-flash');assert.equal(Object.hasOwn(payload,'max_tokens'),false);
      const res=new PassThrough();res.statusCode=mode==='redirect'?302:200;cb(res);
      if(mode==='bulk-private'){
        const message=payload.messages.map(m=>m.content).join('\n');
        assert.match(message,/SHARED_DESIGN/);
        assert.match(message,/保留原编号|复核主持人/);
        if(message.includes('REVIEW_DRAFT')){
          assert.doesNotMatch(message,/DSH_ONLY|BATCH_PRIVATE/);
          trace('summary-only');
        }else{
          const keys=message.match(/DSH_ONLY[A-Z]|BATCH_PRIVATE[A-Z]/g)||[];
          assert.equal(keys.length,1);
          trace('batch-'+keys[0].at(-1));
        }
      }
      const content=mode.startsWith('bulk-files')?JSON.stringify({writes:{first:'红',second:mode==='bulk-files'?'蓝':'黄'},checks:{}}):'核对完成';
      if(!res.destroyed)res.end(JSON.stringify({choices:[{finish_reason:mode==='short'?'length':'stop',message:{content}}],
        usage:{prompt_tokens:1000,prompt_cache_hit_tokens:600,completion_tokens:500,total_tokens:1500,completion_tokens_details:{reasoning_tokens:200}}}));
    });
    return req;
  };
}
if(process.env.TEST_HOME&&require.main!==module&&process.env.CI==='1'&&process.execArgv.includes(__filename))intercept();
const keyName='CREW_DEEPSEEK_API_KEY';
module.exports={sandbox,root,places,assert,randomUUID,fs,path,sim:{TEST_SIM:'mock'},paid:{TEST_SIM:'mock',[keyName]:'simulated-value'.repeat(2)}};

const {DatabaseSync}=require('node:sqlite');
const {projectKey}=require('../skills/crew/scripts/project.cjs');
function setup(t){
  const f=sandbox(t);f.install('install','all');f.enter('codex','on');
  const at=(data,opts={})=>f.enter('codex','--local',data,opts);
  const begin=()=>at({action:'begin',label:'example'}).run;
  const run=begin(),child=randomUUID(),origin='personal';
  const dir=path.join(f.home,'.agents','crew-state','v1',projectKey(f.cwd));
  const file=path.join(dir,'project.sqlite');fs.mkdirSync(dir,{recursive:true});
  const exec=fn=>{const db=new DatabaseSync(file);try{return fn(db)}finally{db.close()}};
  exec(db=>db.exec('CREATE TABLE advisor_counts(run TEXT,agent TEXT,started INTEGER,ended INTEGER,status TEXT,input INTEGER,output INTEGER,cached INTEGER,model TEXT,PRIMARY KEY(run,agent))'));
  const add=(r=child,at=Date.now()-500,agent='dsh',status='ok')=>exec(db=>db.prepare('INSERT INTO advisor_counts VALUES(?,?,?,?,?,?,?,?,?)').run(r,agent,at,at+20,status,1000,500,600,'deepseek-flash'));
  const link=(options={},opts={})=>at({action:'linkUsage',run,child,origin,confirmed:true,...options},opts);
  const usage=()=>f.quota('codex','--usage','--project',run);
  return {f,at,add,link,begin,usage,exec,run,child,file};
}

module.exports.linkedProject=setup;
