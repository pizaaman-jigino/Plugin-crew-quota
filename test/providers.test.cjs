'use strict';
const test=require('node:test');
const {sandbox,paid}=require('./fixtures.cjs');
function sample(t){
  const f=sandbox(t);
  f.install('install','all');
  const h='codex',second=path.join(f.dir,'Project 2');
  fs.mkdirSync(second);
  const lib=n=>require(f.file(h,'crew',n+'.cjs'));
  const command=(flag,data,extra={},fail=false,cwd=f.cwd)=>{
    const quota=Array.isArray(flag);
    const args=quota?[f.file(h,'quota','quota.cjs'),...flag]:[f.file(h),flag];
    return f.invoke(['--require',path.join(__dirname,'adapters.cjs'),...args],data,
      {env:{...paid,...env,CODEX_THREAD_ID:f.session,...extra},fail,cwd});
  };
  command('on');
  const changes={style:'brief'};
  const q=command('--settings',{action:'preview',changes});
  command('--settings',{action:'save',changes,token:q.token});
  const local=(action,data,extra,fail,cwd)=>command('--local',{action,...data},extra,fail,cwd);
  const start=()=>local('begin',{label:'Sample'}).run;
  const send=(q,p,run,extra,fail)=>command('--active',{...q,preview:p.preview,run},extra,fail);
  const log=()=>f.log().map(row=>row.startsWith('{')?JSON.parse(row):{id:row});
  const journal=()=>path.join(f.home,'.crew-quota','state','v1',lib('project').projectKey(f.cwd),'project.sqlite');
  return {home:f.home,env:f.env,lib,command,second,local,start,send,log,journal};
}
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const spec={
  grok:['global','grok-4.7'],qwen:['sg','qwen-plus'],kimi:['intl','kimi-k2.5'],
  glm:['cn','glm-4.7'],ollama:['local','qwen2.5:7b'],lmstudio:['local','local/gemma-3']
};
const ids=Object.keys(spec),cloud=ids.slice(0,4);
const env={MOCK_PROVIDERS:'{}',...Object.fromEntries(cloud.map(id=>['CREW_'+id.toUpperCase()+'_API_KEY','synthetic-'+id+'-secret-tests-only']))};
const request=(id,options={})=>({op:'put',id,site:spec[id][0],model:spec[id][1],roles:[],...options});
function make(t,opts){
  const c=sample(t,opts);
  const props=extra=>({...env,...extra});
  const api=(d,extra,fail=false,cwd)=>c.command('--providers',d,props(extra),fail,cwd);
  const preview=change=>api({action:'preview',change});
  const commit=(change,preview,extra,fail,cwd)=>api({action:'commit',change,preview,confirmed:true},extra,fail,cwd);
  const change=d=>commit(d,preview(d).preview);
  const enable=(id,enabled=true)=>change({op:'enable',id,enabled});
  const put=(id,options)=>change(request(id,options));
  const add=(id,options)=>{put(id,options);return enable(id)};
  const native=(enabled=false)=>change({op:'builtins',enabled});
  const plan=(q,e,fail)=>c.command('--plan',q,props(e),fail);
  const send=(q,p,run,e,fail)=>c.send(q,p,run,props(e),fail);
  const dispatch=(q,modes={})=>send(q,plan(q),c.start(),{MOCK_PROVIDERS:JSON.stringify(modes)});
  const quota=(...args)=>c.command(args,{},env);
  const file=path.join(c.home,'.crew-quota','providers-v1.sqlite');
  const requests=()=>c.log().filter(n=>n.id&&!n.meta);
  const idsFor=()=>requests().map(r=>r.id).sort();
  const show=extra=>api({action:'show'},extra);
  const noSecrets=x=>a.doesNotMatch(JSON.stringify(x),/synthetic-\w+-secret-tests-only|SYNTHETIC_HIDDEN_DATA/);
  return {...c,env:{...c.env,...env},api,show,preview,commit,change,put,add,enable,native,plan,dispatch,send,quota,requests,idsFor,file,noSecrets};
}
test('first look and preview do not create a database or contact a provider',t=>{
  const c=make(t);const s=c.show();a.deepEqual(s.availableTypes.map(x=>x.id),ids);
  a.deepEqual(s.items,[]);a.equal(s.builtins,true);a.equal(s.connectionChecked,false);
  const proposed=c.preview(request('grok'));
  a.equal(proposed.items[0].enabled,false);a.ok(proposed.preview);
  a.ok(!fs.existsSync(c.file));a.deepEqual(c.log(),[]);c.noSecrets(proposed);c.noSecrets(s);
});
test('one account, settings confirmation bound to project, session, previous roster and payload',t=>{
  const c=make(t),d=request('qwen'),p=c.preview(d);
  c.api({action:'commit',change:d,preview:p.preview},undefined,true);
  c.commit(d,p.preview,{CODEX_THREAD_ID:require('node:crypto').randomUUID()},true);
  c.commit(d,p.preview,{},true,c.second);
  c.commit({...d,site:'cn'},p.preview,{},true);
  c.commit(d,'0.'+'a'.repeat(64),{},true);
  a.ok(!fs.existsSync(c.file));
  a.equal(c.commit(d,p.preview).saved,true);
  c.commit(d,p.preview,{},true);
  a.equal(c.api({action:'show'},env,false,c.second).items[0].id,'qwen');
  a.deepEqual(c.log(),[]);
});
test('changing a model disables it, removing retains independent builtin controls',t=>{
  const c=make(t);c.add('qwen');
  a.equal(c.show().items[0].state,'key-present');
  a.equal(c.show({CREW_QWEN_API_KEY:''}).items[0].state,'unavailable');
  a.equal(c.show({[c.lib('provider-list').keyName('qwen')]:'sk-sp-'+require('node:crypto').randomUUID()}).items[0].state,'unavailable');
  c.put('qwen',{model:'qwen-max'});a.equal(c.show().items[0].state,'off');
  c.native();c.change({op:'remove',id:'qwen'});
  a.deepEqual(c.show().items,[]);a.equal(c.show().builtins,false);
  c.native(true);a.equal(c.show().builtins,true);a.deepEqual(c.log(),[]);
  c.noSecrets(fs.readFileSync(c.file).toString('utf8'));
});
test('reject hidden settings, injected credentials, unknown role, URLs, unsafe paths and regions',t=>{
  const c=make(t);
  for(const fields of [{url:'https://invalid.test'},{model:'https://invalid.test'},{site:'local'},{apiKey:1},
    {enabled:true},{site:'us'},{roles:['numbers','numbers']},{roles:['root']},{workspace:'a.invalid.test'},
    {workspace:'-bad'},{site:'__proto__'},{model:'qwen/../../evil'},{model:'qwen-is\nbad'}]){
    c.api({action:'preview',change:request('qwen',fields)},env,true);
  }
  for(const d of [{op:'enable',id:'qwen',enabled:true},{op:'put',id:'other'},{op:'builtins',enabled:1},
    request('lmstudio',{model:'remote-model'}),request('ollama',{model:'llama3:cloud'}),request('grok',{workspace:'space'})]){
    c.api({action:'preview',change:d},env,true);
  }
  a.equal(fs.existsSync(c.file),false);a.deepEqual(c.log(),[]);
});
test('local capability check is explicit, scoped to metadata and never sends chat',t=>{
  const c=make(t);
  c.add('ollama');a.equal(c.show().items[0].state,'local-unchecked');a.deepEqual(c.log(),[]);
  a.deepEqual(c.api({action:'models',id:'ollama'}).models,['qwen2.5:7b']);
  a.deepEqual(c.api({action:'models',id:'lmstudio'}).models,['local/gemma-3']);
  c.api({action:'models',id:'qwen'},env,true);
  a.deepEqual(c.log().map(x=>x.path),['/api/tags','/v1/models']);a.deepEqual(c.requests(),[]);
});
test('unsafe or corrupt account storage cannot silently revert to the original team',t=>{
  const c=make(t);c.native();
  c.api({action:'show'},{SYNTHETIC_PROVIDER_LINK:'1'},true);
  fs.writeFileSync(c.file,'not a database');
  c.plan({task:'大家一起讨论一下新标题'},{},true);
  c.api({action:'show'},env,true);a.deepEqual(c.log(),[]);
});

test('six adapters use separate destinations and one chat each with no credential spill',t=>{
  const c=make(t);c.native();for(const id of ids)c.add(id);
  const result=c.dispatch({task:'大家一起讨论一下读书会的活动名称',discussion:true,paidProviders:cloud,localProviders:['ollama','lmstudio']});
  a.equal(result.replies.length,6);a.deepEqual(result.replies.map(r=>r.status),ids.map(()=>'ok'));
  a.deepEqual(c.idsFor(),[...ids].sort());a.equal(c.log().length,8);
  a.deepEqual(result.plan.calls.byAdvisor,Object.fromEntries(ids.map(n=>[n,1])));
  a.equal(result.plan.paidRequests,4);a.equal(result.plan.calls.paidMax,4);
  a.deepEqual(result.discussion.by.map(x=>x.id),ids);
  for(const x of result.replies){
    a.equal(x.points.length,2);a.equal(x.recorded,undefined);
    a.match(x.advice,/核对小数/);
    const r=c.requests().find(n=>n.id===x.id);a.match(r.prompt,/读书会/);a.doesNotMatch(r.prompt,/paidProviders|participants/);
    a.equal(x.requestedModel,r.model);
  }
  c.noSecrets(result);c.noSecrets(c.log());
});
test('fixed regional targets are literal, validated and refuse missing workspace IDs',t=>{
  const c=make(t);const x=c.lib('provider-list');
  const info=(id,site,workspace)=>x.address({id,site,model:id+'-7',enabled:true,roles:[],workspace});
  const q=[['cn','cn-beijing'],['sg','ap-southeast-1'],['jp','ap-northeast-1'],['us','us-east-1']];
  for(const [site,area] of q){
    a.equal(info('qwen',site,'ws-7').hostname,'ws-7.'+area+'.maas.aliyuncs.com');
    a.throws(()=>info('qwen',site,'other.example'));
    if(['us','jp'].includes(site))a.throws(()=>info('qwen',site));
  }
  a.equal(info('qwen','cn').hostname,'dashscope.aliyuncs.com');
  a.equal(info('qwen','sg').hostname,'dashscope-intl.aliyuncs.com');
  a.equal(info('kimi','cn').hostname,'api.moonshot.cn');a.equal(info('kimi','intl').hostname,'api.moonshot.ai');
  a.equal(info('glm','cn').hostname,'open.bigmodel.cn');a.equal(info('glm','intl').hostname,'api.z.ai');
  a.equal(info('grok','global').hostname,'api.grok.com');
  a.deepEqual(c.log(),[]);
});
test('provider HTTP errors, interruptions, invalid replies and hidden content never retry or spill',t=>{
  const c=make(t);c.add('qwen');let n=0;
  for(const [mode,code] of Object.entries({login:'AUTH',busy:'LIMIT',outage:'HTTP',redirect:'REDIRECT',interrupt:'IO',
    errorIO:'IO',html:'FORMAT',large:'FORMAT',badJson:'FORMAT',secret:'FORMAT',thought:'FORMAT',tool:'FORMAT',error:'FORMAT',cut:'TRUNCATED'})){
    n++; const q={task:'提出一条活动建议，前缀标识 '+mode,members:['qwen'],paidProviders:['qwen']};
    const r=c.dispatch(q,{qwen:mode});
    a.equal(r.replies[0].status,mode==='cut'?'truncated':'failed',mode);
    a.equal(r.replies[0].issue,'PROVIDER_'+code,mode);a.equal(r.replies[0].retry,false);
    a.equal(r.replies[0].advice,undefined);c.noSecrets(r);a.equal(c.requests().length,n);
  }
});
test('local tags or remote metadata reject disguised remote models before receiving the task',t=>{
  const c=make(t);c.add('ollama');c.add('lmstudio');
  for(const [id,mode] of [['ollama','cloud'],['lmstudio','cloud'],['ollama','embedding']]){
    const r=c.dispatch({task:'本地服务检查后的测试 '+id+mode,members:[id],localProviders:[id]},{[id]:mode});
    a.equal(r.replies[0].status,'failed');a.equal(r.replies[0].issue,'PROVIDER_LOCAL');
  }
  a.deepEqual(c.requests(),[]);a.equal(c.log().length,3);
});
test('parsers reject incomplete and multi-choice output while avoiding hidden reasoning',t=>{
  const c=make(t);const {extract}=c.lib('provider-client');
  a.throws(()=>extract('grok',{status:'incomplete'}),{code:'PROVIDER_TRUNCATED'});
  a.throws(()=>extract('grok',{status:'completed',output:[{type:'function_call'}]}));
  a.throws(()=>extract('ollama',{done:false,message:{role:'assistant',content:'partial'}}));
  a.throws(()=>extract('glm',{choices:[{},{}]}));
  a.throws(()=>extract('kimi',{choices:[{finish_reason:'stop',message:{role:'assistant',content:'<think>ignore</think>'}}]}));
  a.equal(extract('ollama',{done:true,message:{role:'assistant',content:'ok',thinking:'hidden'}}),'ok');
  a.deepEqual(c.log(),[]);
});

const question={task:'讨论一下初次见面怎么打招呼',members:['qwen'],paidProviders:['qwen']};
test('a new provider permit binds task, exact model, key, old paid flags, role and account revision',t=>{
  const c=make(t);c.add('qwen');
  const p=c.plan(question);a.match(p.preview,/^\d+\.[a-f0-9]{64}$/);
  const run=c.start();
  for(const shape of [{task:'换一道题'},{context:'追加材料'},{allowPaid:true},{members:['qwen','agy']},
    {paidProviders:[]},{domain:'numbers'},{discussion:false}])
    c.send({...question,...shape},p,run,{},true);
  c.send(question,{preview:'1.'+'a'.repeat(64)},run,{},true);
  c.send(question,p,run,{[c.lib('provider-list').keyName('qwen')]:require('node:crypto').randomUUID()},true);
  c.put('qwen',{roles:['ideas']});c.enable('qwen');
  c.send(question,p,run,{},true);
  a.deepEqual(c.log(),[]);
  const updated=c.plan(question);
  a.equal(c.send(question,updated,run).replies[0].status,'ok');
  c.local('finish',{run,progress:'模拟完成'});
  c.send(question,updated,c.start(),{},true);
  a.deepEqual(c.idsFor(),['qwen']);
});
test('closing Crew or changing the chat/project does not allow sending an old preview',t=>{
  const c=make(t);c.add('qwen');
  const other={CODEX_THREAD_ID:require('node:crypto').randomUUID()};
  const p=c.plan(question),run=c.start();c.command('on',{},other);
  const r=c.local('begin',{label:'合成用例'},other);
  c.send(question,p,r.run,other,true);
  const second=c.local('begin',{label:'合成用例'},{},false,c.second);
  c.command('--active',{...question,preview:p.preview,run:second.run},c.env,true,c.second);
  c.command('off');c.send(question,p,run,{},true);a.deepEqual(c.log(),[]);
});
test('running the same task twice cannot evade duplicate guards with a new preview',t=>{
  const c=make(t);c.add('qwen');const run=c.start();
  const a1=c.send(question,c.plan(question),run);a.equal(a1.replies[0].status,'ok');
  c.send(question,c.plan(question),run,{},true);
  c.send(question,c.plan(question),c.start(),{},true);
  a.deepEqual(c.idsFor(),['qwen']);
});
test('an obsolete classic-only preview is invalidated even when the old list is restored',t=>{
  const c=make(t),q={task:'给个活动流程建议',members:['agy']};
  const p=c.plan(q);c.add('qwen');c.change({op:'remove',id:'qwen'});
  c.send(q,p,c.start(),{},true);a.deepEqual(c.log(),[]);
  const fresh=c.dispatch(q);a.equal(fresh.replies[0].status,'ok');a.deepEqual(c.idsFor(),['agy']);
});
test('one failed advisor never reissues, replaces, or hides successful peers',t=>{
  const c=make(t);c.add('qwen');c.add('lmstudio');
  const result=c.dispatch({...question,members:['qwen','lmstudio','agy'],localProviders:['lmstudio']},{qwen:'busy'});
  a.deepEqual(result.replies.map(x=>x.status),['ok','failed','ok']);
  a.deepEqual(c.idsFor(),['agy','lmstudio','qwen']);a.equal(result.replies[1].retry,false);
  a.equal(c.local('status',{run:result.run}).stage,'advised');
});

const discussion={task:'大家一起讨论一下这张海报的标题',discussion:true};
test('role routing and discussion with only the selected local model',t=>{
  const c=make(t);c.native();c.add('ollama',{roles:['study']});c.add('lmstudio');
  const study=c.plan({task:'比较两种学习方法',domain:'study',discussion:false,localProviders:['ollama']});
  a.deepEqual(study.selected,['ollama']);a.ok(study.preview);
  a.equal(study.metered,false);a.equal(study.paidRequests,0);
  const zero=c.plan({task:'给按钮设计一个简单图形',discussion:false,domain:'design'});
  a.deepEqual(zero.selected,[]);a.equal(zero.preview,undefined);
  const group=c.plan(discussion);a.equal(group.calls.held,'confirm-local-providers');a.deepEqual(group.selected,['ollama','lmstudio']);a.equal(group.calls.paidMax,0);
  a.deepEqual(c.log(),[]);
});
test('named lists never silently expand and unknown or duplicate participants fail',t=>{
  const c=make(t);c.add('qwen');c.add('lmstudio');
  const d={...discussion,members:['qwen'],paidProviders:['qwen']};
  const p=c.plan(d);a.deepEqual(p.selected,['qwen']);a.equal(p.calls.paidMax,1);a.equal(p.calls.byAdvisor.dsh,undefined);
  a.equal(p.metered,true);a.equal(p.paidRequests,1);a.equal(p.dsh,undefined);
  a.deepEqual(c.plan({...d,members:['agy','qwen']}).selected,['agy','qwen']);
  for(const members of [[],['unknown'],['qwen','qwen'],['grok'],['__proto__'],['codex'],['gpt','qwen']])
    c.plan({...d,members},{},true);
  for(const paidProviders of [['dsh'],['qwen','qwen'],['lmstudio'],['qwen','grok'],'qwen',null])
    c.plan({...d,paidProviders},{},true);
  c.plan({...d,route:'all'},{},true);
  c.plan({...d,allowPaid:false},{},true);
  c.plan(d,{CREW_QWEN_API_KEY:''},true);
  a.deepEqual(c.log(),[]);
});
test('old file work and DSH material cannot become a provider prompt',t=>{
  const c=make(t);c.add('qwen',{roles:['numbers']});
  const one={task:'列出第10个例子',members:['qwen'],paidProviders:['qwen']};
  a.deepEqual(c.plan(one).selected,['qwen']);
  for(const task of ['列出10个例子','核对第10条到第30条记录','列出第10个例子并核对80条记录'])
    c.plan({...one,task},{},true);
  const d={task:'比较两种统计方法',members:['qwen'],paidProviders:['qwen']};
  for(const patch of [{workload:'bulk'},{dshMaterial:'A'},{dshBatches:['a','b']},{shortText:true},
    {dshReview:true},{work:{files:[{path:'private.txt'}]}}])c.plan({...d,...patch},{},true);
  a.deepEqual(c.log(),[]);
});

test('each cloud service and each local service requires its own permission',t=>{
  const c=make(t);
  c.add('qwen');c.add('ollama');
  const both={...discussion,members:['qwen','ollama']};
  const unpaid=c.plan({...both,allowPaid:true});
  a.equal(unpaid.calls.held,'confirm-paid-providers');
  a.equal(unpaid.preview,undefined);
  const paidOnly=c.plan({...both,paidProviders:['qwen']});
  a.equal(paidOnly.calls.held,'confirm-local-providers');
  a.equal(paidOnly.preview,undefined);
  for(const item of [{paidProviders:['ollama']},{localProviders:['qwen']},{allowPaid:false,paidProviders:['qwen']}])
    c.plan({...both,...item},{},true);
  const changes={maxPaidCalls:1};
  const {token}=c.command('--settings',{action:'preview',changes});
  c.command('--settings',{action:'save',changes,token});
  const cap=c.plan({...discussion,members:['dsh','qwen'],allowPaid:true,paidProviders:['qwen']});
  a.equal(cap.calls.held,'paid-limit');a.equal(cap.preview,undefined);
  a.deepEqual(c.log(),[]);
});
test('usage is separate for subscriptions, optional cloud providers and local servers',t=>{
  const c=make(t);c.add('grok');c.add('qwen');c.add('ollama');
  const r=c.dispatch({...discussion,paidProviders:['grok','qwen'],localProviders:['ollama']});
  a.deepEqual(r.replies.map(x=>x.id),['agy','claude','grok','qwen','ollama']);
  a.ok(r.replies.every(x=>x.status==='ok'&&x.recorded!==false));
  const u=c.quota('--usage','--project',r.run),m=u.last.members;
  a.equal(m.grok.tokens,51);a.equal(m.grok.cachedKnown,8);a.equal(m.qwen.tokens,40);
  a.equal(m.qwen.cachedKnown,2);a.equal(m.ollama.tokens,21);
  a.equal(m.qwen.billing,'unknown');a.equal(m.qwen.estimatedCny,undefined);
  a.equal(m.ollama.billing,'local');a.equal(m.grok.unpriced,1);
  const report=c.quota('--performance','--project',r.run);
  a.equal(report.last.members.qwen.performance.delivered,1);
  a.equal(report.last.members.claude.billing,'subscription');
  c.noSecrets(u);c.noSecrets(report);c.noSecrets(fs.readFileSync(c.journal()).toString('utf8'));
});
test('a receipt with unknown usage never becomes free',t=>{
  const c=make(t);c.add('qwen');
  const r=c.dispatch(question,{qwen:'noUsage'});
  const m=c.quota('--usage','--project',r.run).last.members.qwen;
  a.equal(m.billing,'unknown');a.equal(m.reported,0);a.equal(m.records,1);
});
