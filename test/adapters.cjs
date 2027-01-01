'use strict';
// Preload after fixtures.cjs. Everything below is synthetic, including headers.
// No network transport, local service, CLI or keychain is reachable.
const fs=require('node:fs'),path=require('node:path'),a=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const home=fs.realpathSync.native(require('node:os').homedir());
a.equal(home,process.env.TEST_HOME);
a.match(path.basename(path.dirname(home)),/^cq-suite-[A-Za-z0-9]{6}$/);
const record=d=>fs.appendFileSync(path.join(home,'calls'),JSON.stringify(d)+'\n');
const key=id=>'synthetic-'+id+'-secret-tests-only';
const opts=JSON.parse(process.env.MOCK_PROVIDERS);
function proper(spec,secure,buffer){
  const host=spec.hostname;
  const id={'api.grok.com':'grok','api.moonshot.cn':'kimi','api.moonshot.ai':'kimi',
    'api.z.ai':'glm','open.bigmodel.cn':'glm','dashscope.aliyuncs.com':'qwen',
    'dashscope-intl.aliyuncs.com':'qwen'}[host]||
    (/^[a-z0-9-]+\.(?:cn-beijing|ap-southeast-1|us-east-1|ap-northeast-1)\.maas\.aliyuncs\.com$/.test(host)?'qwen':
    host==='127.0.0.1'?({11434:'ollama',1234:'lmstudio'})[spec.port]:undefined);
  a.ok(id);
  a.equal(secure,host!=='127.0.0.1');a.equal(spec.agent,false);
  a.ok(!spec.auth&&!spec.proxy&&!spec.socketPath&&!spec.createConnection);
  const raw=buffer?.toString('utf8')||'',body=raw?JSON.parse(raw):{};
  a.doesNotMatch(raw,/synthetic-\w+-secret-tests-only|CREW_\w+_API_KEY|CODEX_THREAD_ID/);
  if(secure){
    a.equal(spec.headers.Authorization,'Bearer '+key(id));
    a.equal(spec.port,443);a.equal(spec.servername,host);a.equal(spec.rejectUnauthorized,true);
  }else{
    a.ok(!spec.headers.Authorization);a.equal(spec.family,4);
    a.doesNotMatch(JSON.stringify(spec.headers),/secret|auth|api[-_]?key/i);
  }
  if(buffer)a.equal(buffer.length,spec.headers['Content-Length']);
  const meta=['/api/tags','/v1/models','/api/show'].includes(spec.path);
  const expected={grok:'/v1/responses',glm:'/api/paas/v4/chat/completions',qwen:'/compatible-mode/v1/chat/completions',
    kimi:'/v1/chat/completions',ollama:'/api/chat',lmstudio:'/v1/chat/completions'};
  if(meta){
    a.ok(!secure);
    if(spec.path==='/api/show'){a.equal(spec.method,'POST');a.deepEqual(Object.keys(body),['model']);}
    else {a.equal(spec.method,'GET');a.equal(raw,'');}
  }else{
    a.equal(spec.path,expected[id]);a.equal(spec.method,'POST');
    a.equal(typeof body.model,'string');
    if(id==='grok'){
      a.deepEqual(Object.keys(body).sort(),['input','model','store']);a.equal(body.store,false);
      a.equal(typeof body.input,'string');
    }else{
      a.deepEqual(Object.keys(body).sort(),['messages','model','stream']);a.equal(body.stream,false);
      a.equal(body.messages.length,1);a.equal(body.messages[0].role,'user');
    }
  }
  const prompt=body.input||body.messages?.[0].content;
  record({id,meta,host,path:spec.path,model:body.model,...(prompt?{prompt}:{})});
  return {id,meta};
}
function fakeResponse(id,pathName){
  const text='【建议】使用清晰按钮。\n【提醒】核对小数。';
  const signal=opts[id],reasoning='SYNTHETIC_HIDDEN_DATA';
  if(pathName==='/api/tags')return {models:[{name:'qwen2.5:7b'},{name:'qwen2.5:7b'},{name:'llama3:cloud'},
    {name:'remote:13b',remote_host:'https://invalid.example'},{name:'../../x'},{name:'llama3',cloud:true}]};
  if(pathName==='/api/show')return {details:{format:'gguf'},capabilities:['completion'],
    ...(signal==='cloud'?{remote_host:'remote'}:signal==='embedding'?{capabilities:['embedding']}: {})};
  if(pathName==='/v1/models')return {data:[{id:'local/gemma-3',remote:signal==='cloud'},
    {id:'gemma-3:cloud'},{id:'example',remote_model:'model'}]};
  const msg={role:'assistant',content:text,reasoning_content:reasoning};
  const r={usage:{prompt_tokens:25,completion_tokens:15,total_tokens:40,prompt_tokens_details:{cached_tokens:2}},
    choices:[{finish_reason:'stop',message:msg}]};
  if(signal==='noUsage')delete r.usage;
  if(signal==='badUsage')r.usage.total_tokens=1;
  if(signal==='secret')msg.content=key(id);
  if(signal==='thought')msg.content='<think>'+reasoning+'</think>word';
  if(signal==='tool')msg.tool_calls=[{name:'fake'}];
  if(signal==='cut')r.choices[0].finish_reason='length';
  if(signal==='error')r.error=key(id);
  if(id==='ollama')return {done:true,done_reason:'stop',message:{...msg,thinking:reasoning},prompt_eval_count:12,eval_count:9};
  if(id==='grok')return {status:'completed',output:[{type:'reasoning',content:reasoning},
    {type:'message',role:'assistant',status:'completed',content:[{type:'output_text',text}]}],
    usage:{input_tokens:32,output_tokens:19,total_tokens:51,input_tokens_details:{cached_tokens:8}}};
  return r;
}
for(const secure of [true,false]){
  const transport=require(secure?'node:https':'node:http');
  const earlier=transport.request;
  transport.request=(spec,got)=>{
    if(secure&&spec.hostname==='api.deepseek.com')return earlier(spec,got);
    const req=new EventEmitter();
    req.destroy=()=>{};
    req.end=buffer=>{
      let id,meta;
      try{({id,meta}=proper(spec,secure,buffer));}catch(e){record({blocked:true});throw e;}
      queueMicrotask(()=>{
        const mode=opts[id];
        if(mode==='errorIO'){req.emit('error',Error(key(id)));return;}
        if(mode==='cancel'){req.emit('error',new Error('AbortError'));return;}
        const res=new EventEmitter();
        res.headers={'content-type':mode==='html'?'text/html':'application/json; charset=utf-8'};
        if(mode==='redirect')res.headers.location='https://invalid.example/';
        res.statusCode={redirect:307,login:401,busy:429,outage:502}[mode]||200;
        res.destroy=()=>{res.destroyed=true;};res.complete=mode!=='interrupt';
        got(res);if(res.destroyed)return;
        const result=fakeResponse(id,spec.path);
        const buf=Buffer.from(mode==='badJson'?'{':mode==='large'?' '.repeat(5*1024*1024):JSON.stringify(result));
        res.emit('data',buf.subarray(0,15));res.emit('data',buf.subarray(15));res.emit('end');res.emit('close');
      });
    };
    return req;
  };
}
if(process.env.SYNTHETIC_PROVIDER_LINK==='1'){
  const orig=fs.lstatSync;
  fs.lstatSync=(p,...rest)=>{
    const v=orig(p,...rest);
    if(v&&p===path.join(home,'.crew-quota','providers-v1.sqlite'))v.nlink=2;
    return v;
  };
}
