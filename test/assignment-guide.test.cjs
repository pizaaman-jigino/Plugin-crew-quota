'use strict';
const test=require('node:test');
const {sandbox,assert,fs,path,sim}=require('./fixtures.cjs');
const {step,names,subject}=require('../skills/crew/scripts/assignment-guide.cjs');
const guide=answers=>step(answers,names,'personal');
test('one unanswered question at a time, no optional or priority prompts without need',()=>{
  const steps=[],answers=[];
  for(const a of [['gemini','claude','deepseek'],{lead:['ideas','创作校样']},'claude-code',{lead:['code']},{lead:[]}]){
    const s=guide(answers);assert.equal(s.ready,false);assert.equal(s.position,answers.length+1);
    steps.push([s.question.member,s.question.kind]);answers.push(a);
  }
  assert.deepEqual(steps,[[undefined,'members'],['gemini','lead'],['claude','channel'],['claude','lead'],['deepseek','lead']]);
  const done=guide(answers);assert.equal(done.ready,true);
  assert.equal(done.channel,'claude-code');assert.deepEqual(done.rules['创作校样'].lead,['gemini']);
  assert.deepEqual(done.rules.code,{lead:['claude'],review:[],never:[]});
});
test('opt-in review, exclusions, overlapping lead order and multiple independent conflicts',()=>{
  const entries=[['claude','gemini','deepseek'],'agy',{lead:['code','design'],advanced:true},['study'],['review'],
    {lead:['design','code'],advanced:true},['review'],['numbers'],{lead:['code']}];
  assert.equal(guide(entries).question.area,'code');
  for(const rank of [['gemini'],['claude','claude','gemini'],['codex','gemini','claude']])assert.throws(()=>guide([...entries,rank]));
  entries.push(['deepseek','claude','gemini']);assert.equal(guide(entries).question.area,'design');
  const result=guide([...entries,['gemini','claude']]);
  assert.deepEqual(result.rules.code.lead,['deepseek','claude','gemini']);
  assert.deepEqual(result.rules.review,{lead:[],review:['gemini'],never:['claude']});
  assert.throws(()=>guide([['codex'],{lead:['code'],advanced:true},['code'],[]]));
  assert.throws(()=>guide([['gemini'],{lead:['study']},'extra']));
  assert.throws(()=>guide([['claude'],'api',{lead:[]}]));
});
test('custom label is a short inert local name, not a path, credential, flag or prototype',()=>{
  assert.equal(subject('Game Lore'),'game lore');
  for(const label of ['__proto__','Constructor','toString','x\\y','/env','--force','x@example.test','密码',
    'a'.repeat(33),'a\nb','a  b','name:tool','token',null,[],3])assert.throws(()=>subject(label));
});
test('guided previews and cancellation create no settings, no journal, no model calls',t=>{
  const f=sandbox(t);f.install('install','all');
  const dir=path.join(f.home,'.crew-quota'),prior=fs.existsSync(dir)?fs.readdirSync(dir):[];
  const action=answers=>f.enter('codex','--assignments',{action:'preview',changes:{type:'guide',answers}},{env:sim});
  assert.equal(action([]).question.kind,'members');
  assert.equal(action([['claude']]).question.kind,'channel');
  assert.equal(action([['claude'],'agy']).question.kind,'lead');
  assert.equal(action([['claude'],'agy',{lead:['design']}]).ready,true);
  assert.deepEqual(fs.existsSync(dir)?fs.readdirSync(dir):[],prior);
  assert.deepEqual(f.log(),[]);
});
test('terminal passes through each user decision and only commits a confirmed preview',t=>{
  const f=sandbox(t);
  const wizard=(lines,project=false)=>f.invoke([path.join(f.root,'install.cjs'),'roles',...(project?['--project']:[])],
    undefined,{raw:true,stdin:lines.join('\n')+'\n'});
  const answers=['1','2 3','5, Story editing +','2','6','2','5 4','3 2'];
  assert.match(wizard([...answers,'n']),/Assignments unchanged/);
  const file=path.join(f.home,'.crew-quota','assignments.json');
  assert.equal(fs.existsSync(file),false);
  const out=wizard([...answers,'y']);assert.match(out,/Rank every lead/);
  assert.match(out,/Claude → Gemini/);assert.match(out,/Saved for the next preview/);
  const s=JSON.parse(fs.readFileSync(file)).data;
  assert.deepEqual(s.pool,['gemini','claude']);
  assert.equal(s.channel,'claude-code');assert.deepEqual(s.rules.code.lead,['claude','gemini']);
  assert.deepEqual(s.rules.study.review,['gemini']);assert.deepEqual(s.rules.numbers.never,['gemini']);
  assert.deepEqual(s.rules['story editing'].lead,['gemini']);
  assert.match(wizard(['2','1','y']),/Saved/);
  assert.deepEqual(JSON.parse(fs.readFileSync(file)).data,{...s,channel:'agy'});
  const local=wizard(['1','3','1','y'],true);
  assert.match(local,/This project only/);assert.doesNotMatch(local,/Which channel/);
  assert.deepEqual(f.log(),[]);
});
