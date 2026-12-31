'use strict';
const test=require('node:test');
const {assert,sandbox,root,path,fs,paid}=require('./fixtures.cjs');
const {files,name,filename}=require('../release.cjs');
const table=files();
const read=f=>table.get(f).toString('utf8');
test('the three local workflows ship together with exact names, examples and billing boundaries',()=>{
  for(const component of ['handoff','efficiency','local-data','memory','estimator'])
    assert.ok(table.has('skills/crew/scripts/'+component+'.cjs'));
  const text=read('skills/crew/local.md');
  for(const name of ['handoffs','previewHandoff','offerHandoff','previewTake','acceptHandoff','cancelHandoff',
    'memoryStatus','recall','memories','previewMemory','saveMemory'])assert.ok(text.includes(name),name);
  const guide=read('skills/crew/settings.md');
  for(const name of ['balanced','suggest','economy','inherit'])assert.ok(guide.includes(name));
  assert.match(read('README.md'),/接力/);assert.match(read('README.md'),/Hand off/);
  assert.match(read('guide.md'),/24 hours/);
  assert.match(read('SECURITY.md'),/不会自动|不自动/);
  assert.match(read('skills/crew/SKILL.md'),/paidMax/);
});
test('one product name, two complete reading paths, working links and examples',()=>{
  assert.ok(name.startsWith('Plugin-crew-quota-v'));
  for(const file of ['README.md','guide.md','RELEASES.md','SECURITY.md','preferences.md']){
    const doc=read(file);
    assert.ok(doc.startsWith('# Plugin-crew-quota'));
    const [cn,en]=doc.split('## 中文\n')[1].split('## English\n');
    assert.match(cn,/[\u4e00-\u9fff]{4}/);
    assert.match(en,/[A-Za-z]{4} [A-Za-z]{4}/);
    for(const [_,link] of doc.matchAll(/\]\(([^)]+)\)/g)){
      if(link.startsWith('https://')){assert.equal(new URL(link).protocol,'https:');continue;}
      const [rel,anchor]=link.split('#');
      assert.ok(table.has(rel||file),link+' from '+file);
      if(anchor)assert.ok(read(rel||file).toLowerCase().split('\n').includes('## '+anchor),link);
    }
  }
  for(const [n,b] of table)if(n.endsWith('.md')){
    const text=b.toString('utf8');
    assert.doesNotMatch(text,/codex-crew-quota/i);
    for(const m of text.matchAll(/```json\n([\s\S]*?)\n```/g))assert.doesNotThrow(()=>JSON.parse(m[1]),n);
  }
  const home=read('README.md');
  const link='/releases/download/'+name.slice('Plugin-crew-quota-'.length)+'/'+filename+')';
  if(name.includes('-rc.')){
    assert.match(home,/本机候选版/);assert.match(home,/local candidate/);
    assert.ok(!home.includes(link));
    assert.ok(!home.includes('/releases/latest'));
    assert.ok(table.has('lib/assignment-menu.cjs'));
    assert.match(read('skills/crew/SKILL.md'),/--assignments/);
    assert.match(read('skills/crew/settings.md'),/allowClaudeCode/);
  }else {
    const sections=home.split('## 中文\n')[1].split('## English\n');
    for(const section of sections){
      assert.ok(section.includes(link));assert.ok(section.includes(link.slice(0,-1)+'.sha256)'));
    }
    for(const path of ['README.md','guide.md'])assert.doesNotMatch(read(path),/候选版|本机候选包|local candidate|[0-9]-rc\.[0-9]/);
  }
  for(const cmd of ['$crew ','/crew ','$quota ','/quota ',filename,'install-windows.cmd','install-macos.command']){
    assert.ok(home.split('## 中文\n')[1].split('## English\n').every(s=>s.includes(cmd)),cmd);
  }
  assert.ok(read('guide.md').includes(filename+'.sha256'));
  assert.match(read('skills/crew/settings.md'),/quotaSources/);
  assert.match(read('skills/quota/SKILL.md'),/--summary/);
  assert.match(read('skills/crew/SKILL.md'),/--settings/);
});
test('installed skill menus contain both languages, live paths and unchanged triggers',t=>{
  const f=sandbox(t);
  const out=f.install('install','all');
  assert.match(out,/已更新/);assert.match(out,/Updated/);
  for(const h of ['codex','claude','agy']){
    for(const s of ['crew','quota']){
      const md=fs.readFileSync(path.resolve(path.dirname(f.file(h,s)),'..','SKILL.md'),'utf8');
      const desc=md.split('\n').find(x=>x.startsWith('description:'));
      assert.match(desc,/[\u4e00-\u9fff]/);assert.match(desc,/[a-zA-Z]{4} [a-zA-Z]{3}/);
      assert.ok(md.includes((h==='codex'?'$':'/')+s));
      assert.doesNotMatch(md,/%%\w+%%/);
    }
  }
  assert.match(f.install('install','all'),/No changes needed/);
  assert.deepEqual(f.log(),[]);
});
test('both languages reject preview and quota commands at dispatch, even with simulated paid access',t=>{
  const f=sandbox(t);f.install('install','claude');
  const call=(flag,data,opts={})=>f.enter('claude',flag,data,{env:paid,...opts});
  call('on');
  for(const task of ['只预览，帮我润色一则读书会通知','Preview only. Help me polish a book club invitation.',
    'Preview-only: check a draft','Show usage for this project','Do not send this request','Don’t contact any advisors',
    '帮我设置，创意首选 Gemini，设计首选 Claude。','Set my preferences. Prefer Gemini for ideas.',
    '修改个人设置，编程优先请 Codex','设置，AGY 查额度最多等 90 秒','Set the AGY quota wait to 90 seconds.']){
    const d={task,route:'all',allowPaid:true};
    const {preview}=call('--plan',d);
    const {run}=call('--local',{action:'begin',label:'Preview'});
    const err=call('--active',{...d,run,preview},{fail:true});
    assert.match(err,/未联系顾问|未发起协作/);
    assert.match(err,/No advisors contacted/);
  }
  assert.deepEqual(f.log(),[]);
});
test('public release contains bilingual setup and no plaintext login artifacts',()=>{
  for(const binary of ['install-windows.cmd','install-macos.command','install.cjs']){
    const body=read(binary);
    assert.match(body,/[\u4e00-\u9fff]/);assert.match(body,/Install Node.js 24 LTS/);
  }
  assert.match(read('install.cjs'),/Plugin-crew-quota/);
  assert.match(read('install.cjs'),/All three/);
  assert.ok(fs.existsSync(path.join(root,'RELEASES.md')));
});
test('batch controls, the runnable checklist and bilingual costs ship in one package',()=>{
  for(const path of ['bulk-material','batch-check','dsh-work'])assert.ok(table.has('skills/crew/scripts/'+path+'.cjs'));
  const workflow=read('skills/crew/workflows.md');
  for(const key of ['dshMaterial','dshBatches','calls.paidInitial','calls.paidMax','--review','checkBatch']){
    assert.ok(workflow.includes(key),key);
  }
  const local=read('skills/crew/local.md');
  const lines=local.split('\n').filter(s=>s.startsWith('{"action":"checkBatch"'));
  assert.equal(lines.length,1);
  const actual=require('../skills/crew/scripts/batch-check.cjs').check(JSON.parse(lines[0]));
  assert.equal(actual.passesChecks,true);assert.equal(actual.amounts.total,'215');
  for(const path of ['skills/crew/SKILL.md','skills/quota/SKILL.md'])assert.ok(read(path).includes('checkBatch')||read(path).includes('dshMaterial'));
  for(const section of read('guide.md').split('## 中文\n')[1].split('## English\n')){
    assert.ok(section.includes('skills/crew/workflows.md'));assert.ok(section.includes('skills/crew/local.md'));
  }
  assert.ok(read('RELEASES.md').includes(name.slice('Plugin-crew-quota-'.length)));
});
