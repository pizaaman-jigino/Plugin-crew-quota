'use strict';
const test=require('node:test');
const {assert,sandbox,paid}=require('./fixtures.cjs');
const {classify,select}=require('../skills/crew/scripts/routing.cjs');
const {merge,defaults}=require('../skills/crew/scripts/preferences.cjs');
const scenarios=[
 ['design','请润色这封邀请信','请把这封邀请信写得自然一点'],
 ['design','Please rewrite this invitation so it sounds natural.','Please polish this invitation so it sounds natural.'],
 ['design','请帮我翻译这段中文','请把这段中文改成英文'],
 ['design','请校对这份手册','请帮我把手册里的错别字改掉'],
 ['study','请解释一下为什么天是蓝的','为什么天是蓝的？'],
 ['study','帮我出几道英语练习题','帮我出题考考我的英语'],
 ['ideas','帮我给社团起个名字','帮我给社团想几个名字'],
 ['ideas','想几个新门店的宣传创意','帮新开的店想几种宣传点子'],
 ['code','请帮我调试这个程序','程序跑不起来，帮我看看'],
 ['code','Please debug this Python program.','Find the bug in this Python program.'],
 ['research','查一下最新版本的发布说明','Find the release notes for the latest version.'],
 ['numbers','这几笔开支合计是多少？','这几笔开支加起来是多少钱？']
];
test('twelve Chinese and English paraphrase pairs use the same chosen duty. Uncertain questions remain unassigned',()=>{
  const providers=[{id:'codex',host:true},{id:'agy'},{id:'claude'}];
  for(const [domain,a,b] of scenarios){
    const settings=merge(defaults(),{roles:{[domain]:'host'}});
    for(const task of [a,b]){
      assert.equal(classify(task).domain,domain,task);
      const p=select({task},providers,'standard',{count:0,required:false},{settings});
      assert.equal(p.reason,'host-only',task);assert.deepEqual(p.selected,[]);
    }
  }
  for(const item of ['把这些看看','Please handle this one','你有什么想法'])assert.equal(classify(item).domain,'general');
});
test('checking balances or preferences without roles still leaves a first collaboration offer',t=>{
  const f=sandbox(t);f.install('install','all');
  const changes={agySeconds:90,language:'en'};
  const {token}=f.enter('claude','--settings',{action:'preview',changes});
  f.enter('claude','--settings',{action:'save',changes,token});
  assert.equal(f.enter('agy','--check',null,{env:paid,family:'gemini'}).offerGuide,true);
  assert.deepEqual(f.log(),[]);
});
test('role decisions cover every nonempty or empty set of willing advisors and every host family',()=>{
  const {resolve}=require('../skills/crew/scripts/host.cjs');
  const {step,names}=require('../skills/crew/scripts/assignment-guide.cjs');
  const {ids}=require('../skills/crew/scripts/preferences.cjs');
  for(const channel of ['agy','claude-code'])for(const [host,family] of [
    ['codex','gpt'],['claude','claude'],['agy','gemini'],['agy','claude'],['agy','gpt'],['agy','deepseek']]){
    const summary=resolve({id:host,verified:true,family},family,channel);
    for(let mask=0;mask<16;mask++){
      const chosen=names.filter((n,i)=>(mask&(1<<i))!==0);
      const eligible=chosen.map(n=>ids[n]).filter(id=>!summary.excluded[id]);
      if(family==='claude')assert.ok(!eligible.includes('claude'));
      if(family==='gemini')assert.ok(!eligible.includes('agy'));
      if(family==='gpt')assert.ok(!eligible.includes('gpt'));
      if(family==='deepseek')assert.ok(!eligible.includes('dsh'));
      if(host==='agy'&&channel==='agy')assert.ok(!eligible.includes('claude'));
      if(!chosen.length)continue;
      const answers=[chosen];
      for(const id of chosen){
        if(id==='claude')answers.push(channel);
        answers.push({lead:['code']});
      }
      if(chosen.length>1)answers.push([...chosen].reverse());
      const setup=step(answers,names,'personal');
      assert.deepEqual(setup.rules.code.lead,[...chosen].reverse());
      assert.deepEqual(setup.pool,chosen);
    }
  }
});
