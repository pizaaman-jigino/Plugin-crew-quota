'use strict';
const test=require('node:test');
const {sandbox,assert,path,fs,paid,linkedProject,randomUUID,places}=require('./fixtures.cjs');
const {detect}=require('../skills/crew/scripts/host.cjs');
const config={models:['claude-sonnet-5-5-medium','gemini-4-neon-low'],confirmed:true};
test('explicit verification asks for one isolated session and no generations',t=>{
  const f=sandbox(t);f.install('install','all');
  for(const q of [{...config,confirmed:false},{...config,task:'do not send'},{...config,models:['unknown']}])
    f.enter('codex','--verify-agy',q,{env:paid,fail:true});
  f.enter('agy','--verify-agy',config,{env:paid,fail:true});
  assert.deepEqual(f.log(),[]);
  const out=f.enter('codex','--verify-agy',config,{env:paid});
  assert.equal(out.prompts,0);assert.deepEqual(out.confirmed.map(x=>x.model),config.models);
  assert.doesNotMatch(JSON.stringify(out),/ephemeral-fixture|friends|simulated-value/);
  assert.deepEqual(f.log(),['initialize','session/new','session/set_config_option','session/set_config_option']);
});
test('no hidden fallback after an incorrect ACP response',t=>{
  const f=sandbox(t);f.install('install','codex');
  f.enter('codex','--verify-agy',config,{env:{...paid,TEST_SIM:'stale-control'},fail:true});
  assert.deepEqual(f.log(),['initialize','session/new','session/set_config_option']);
});
test('a preview installation requires its fixed path, explicit opt-in, native host and marker',t=>{
  const f=sandbox(t);f.install('install','codex');
  const here=path.join(f.home,'.crew-quota','preview',places.codex,'crew');
  fs.mkdirSync(path.dirname(here),{recursive:true});
  fs.cpSync(path.dirname(path.dirname(f.file('codex'))),here,{recursive:true});
  const env={CREW_LOCAL_PREVIEW:'1',CODEX_THREAD_ID:randomUUID()};
  const check=extra=>detect(path.join(here,'scripts'),{...env,...extra},f.home).verified;
  assert.ok(check({}));assert.ok(!check({CREW_LOCAL_PREVIEW:''}));
  assert.ok(!check({CODEX_THREAD_ID:''}));assert.ok(!check({CREW_CHILD:'1'}));
  fs.writeFileSync(path.join(here,'.crew-quota-install.json'),'{}');assert.ok(!check({}));
});
test('full text, secret fixtures, unrelated receipts, and alternate profile locations never enter a usage report',t=>{
  const {exec,link,usage,add,f}=linkedProject(t);
  add();add(randomUUID());exec(d=>d.exec("CREATE TABLE secrets(body TEXT); INSERT INTO secrets VALUES('secret-unrelated-text');"));
  link();
  const u=usage();assert.doesNotMatch(JSON.stringify(u),/secret-unrelated|朋友 A|模拟|project\.sqlite|crew-state/);
  assert.equal(u.last.members.dsh.tokens,1500);assert.equal(u.today.dsh.records,1);
  assert.deepEqual(f.log(),[]);
});
