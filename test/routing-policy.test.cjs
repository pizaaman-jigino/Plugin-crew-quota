'use strict';
const test=require('node:test');
const {sandbox,assert:a,paid,randomUUID}=require('./fixtures.cjs');
const quota=require('../skills/quota/scripts/capacity.cjs');
const {decide}=require('../skills/crew/scripts/routing-policy.cjs');
const {compare}=require('../skills/crew/scripts/outcome-history.cjs');
const {policy}=require('../skills/crew/scripts/adaptive.cjs');

test('the tightest usable window wins and the earliest reset ends the observation',()=>{
  const now=Date.now(),at=now-100,reset=now+1000;
  const bucket=(name,remaining)=>({name,remaining});
  const report={asOf:at,windows:[bucket('Gemini',75),{name:'Gemini',reset,remaining:15},
    bucket('Claude / GPT',35),bucket('Claude Code',0)]};
  const data=quota.from('agy',report,now);
  a.deepEqual(data.agy,{level:'low',at,until:reset});a.equal(data.claude.level,'ample');
  for(const asOf of [now-2*quota.TTL,now+1,'broken'])
    a.deepEqual(quota.from('agy',{...report,asOf},now),{});
  a.equal(quota.from('agy',report,reset).agy,undefined);
  a.deepEqual(quota.from('codex',{windows:[bucket('Spark',0),bucket('review',0)]},now),{});
  const meter=quota.from('dsh',{available:true,balances:[{currency:'CNY',amount:'1234.56'}]},now);
  a.deepEqual(meter,{dsh:{level:'available',at:now,until:now+quota.TTL}});
  a.deepEqual(quota.from('dsh',{available:true,balances:[]},now),{});
});

test('额度、实效互相制约。只有余量足够且没有可靠反证才让另一人接手',()=>{
  const choose=decide;
  for(const prior of ['agy','claude']){
    const other=prior==='agy'?'claude':'agy';
    const few={status:'few'},prefer=better=>({status:'clear',better});
    for(const value of ['low','empty']){
      a.equal(choose(prior,value,'ample',few).chosen,other);
      a.equal(choose(prior,value,'ample',prefer(prior)).reason,'protect-quality');
      for(const spare of ['low','normal','empty',undefined]){
        a.equal(choose(prior,value,spare,few).chosen,prior);
        a.equal(choose(prior,value,spare,prefer(other)).chosen,prior);
      }
      a.equal(choose(prior,'ample',value,prefer(other)).chosen,prior);
    }
    for(const enough of ['normal','ample',undefined]){
      a.equal(choose(prior,enough,enough,few).chosen,prior);
      a.equal(choose(prior,enough,enough,prefer(other)).chosen,other);
      a.equal(choose(prior,enough,enough,prefer(prior)).chosen,prior);
    }
  }
});


test('outcomes need enough independent, recent, matching receipts for both assistants',()=>{
  const now=Date.now(),models={agy:'one',claude:'two'},rows=[];
  const sample=(agent,value,more={})=>({agent,value,model:models[agent],started:now-5000,run:randomUUID(),...more});
  for(let i=0;i<5;i++)rows.push(sample('agy',1),sample('claude',0));
  const check=(rows,partial=false)=>compare(()=>({outcomes:{rows,partial}}),'ideas',models,now,policy);
  a.equal(check(rows).better,'agy');
  a.equal(check(rows,true).status,'unavailable');
  const few=rows.slice(0,-1);
  a.equal(check([...few,rows[1],sample('claude',1,{model:'other'}),
    sample('claude',0,{started:now+1}),sample('claude',0,{started:now-181*86400000})]).status,'few');
  a.equal(check(rows.map(r=>({...r,value:0.5}))).status,'close');
});

test('an isolated capacity change cannot expand a roster or silently authorize a paid provider',t=>{
  const f=sandbox(t);f.install('install','codex');
  const invoke=(flag,data,opts={})=>f.enter('codex',flag,data,{env:paid,...opts});
  invoke('on');
  const changes={style:'brief'};
  const token=invoke('--settings',{action:'preview',changes}).token;
  invoke('--settings',{action:'save',changes,token});
  const set=(gemini,claude)=>f.invoke(['-e',`
    const c=require(process.argv[1]),settings={adaptive:true,quotaSources:['agy']};
    const ticket=c.begin(settings);
    const levels=c.from('agy',{windows:[{name:'Gemini',remaining:+process.argv[2]},{name:'Claude / GPT',remaining:+process.argv[3]}]});
    console.log(JSON.stringify(c.finish(ticket,levels,settings)));
  `,f.file('codex','quota','capacity.cjs'),String(gemini),String(claude)]);
  const plan=d=>invoke('--plan',d);
  const q={task:'给书展想三个标题',discussion:false};
  const first=plan(q);a.deepEqual(first.selected,['agy']);
  a.equal(set(15,35),true);
  const next=plan(q);a.deepEqual(next.selected,['claude']);a.equal(next.learning.reason,'capacity');
  a.equal(next.calls.paidMax,0);a.equal(next.calls.initial,1);
  a.deepEqual(plan({...q,adaptive:false}).selected,['agy']);
  a.deepEqual(plan({...q,members:['agy']}).selected,['agy']);
  a.deepEqual(plan({task:'大家一起讨论一下书展的标题'}).selected,['agy','claude']);
  const {run}=invoke('--local',{action:'begin',label:'Sample'});
  invoke('--active',{run,...q,preview:first.preview},{fail:true,env:paid});
  a.deepEqual(f.log(),[]);
  a.equal(set(0,5),true);
  const held=plan(q);
  a.equal(held.preview,undefined);a.equal(held.calls.held,'capacity-empty');
  a.equal(f.quota('codex','--capacity').members.agy.level,'empty');
  const clear=[f.file('codex','quota','quota.cjs'),'--clear-capacity'];
  f.invoke(clear,undefined,{fail:true});
  a.equal(f.invoke(clear,undefined,{env:{CODEX_THREAD_ID:f.session}}).cleared,true);
  a.deepEqual(plan(q).selected,['agy']);a.deepEqual(f.log(),[]);
});
