'use strict';
const test=require('node:test');
const {sandbox,root,places,assert,fs,path}=require('./fixtures.cjs');
const {candidates,environment}=require('../skills/crew/scripts/availability.cjs');
test('macOS and Windows CLI paths never use project shims or inherit provider secrets',()=>{
  for(const p of ['win32','darwin']){
    const env={PATH:'.',['CREW_DEEPSEEK_API_KEY']:'not-real',NODE_OPTIONS:'not-real',HOME:'/Users/test',CODEX_THREAD_ID:'sample'};
    const e=environment(p,env);
    assert.equal(e.CREW_DEEPSEEK_API_KEY,undefined);assert.equal(e.NODE_OPTIONS,undefined);assert.equal(e.CODEX_THREAD_ID,undefined);
    for(const t of ['codex','agy']){
      const paths=candidates(t,p,p==='win32'?'C:\\Test':'/Users/test',env);
      assert.ok(paths.length>0);
      for(const file of paths)assert.ok((p==='win32'?path.win32:path.posix).isAbsolute(file));
      if(p==='darwin')assert.ok(paths.includes(t==='agy'?'/Users/test/.local/bin/agy':'/Applications/Codex.app/Contents/Resources/codex'));
    }
  }
});
test('installer is repeatable and archives only owned files, restore does not touch project data',t=>{
  const f=sandbox(t);
  const inspect=()=>JSON.parse(f.install('doctor')).installations;
  assert.ok(inspect().every(r=>r.status==='absent'));
  f.install('install','all');assert.ok(inspect().every(r=>r.status==='current'));
  assert.match(f.install('install','all'),/无需更改/);
  f.enter('agy','on');
  const out=f.install('uninstall','agy'),id=out.match(/restore ([a-f0-9-]+)/)[1];
  assert.deepEqual(inspect().filter(r=>r.status==='absent').map(r=>r.host),['agy','agy']);
  f.install('restore',id);
  assert.ok(inspect().every(r=>r.status==='current'));
  assert.equal(f.enter('agy','status').active,true);
  assert.deepEqual(f.log(),[]);
});
test('original and manually changed skills are protected before any other host is changed',t=>{
  const f=sandbox(t),dir=path.join(f.home,places.agy,'quota');
  fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(path.join(dir,'SKILL.md'),'keep me');
  const cmd=path.join(root,'install.cjs');
  f.invoke([cmd,'install','all'],null,{fail:true});
  assert.ok(!fs.existsSync(f.file('codex')));
  assert.equal(fs.readFileSync(path.join(dir,'SKILL.md'),'utf8'),'keep me');
  f.install('install','claude');
  fs.appendFileSync(f.file('claude'),'//user');
  f.invoke([cmd,'uninstall','claude'],null,{fail:true});
  assert.ok(fs.existsSync(f.file('claude')));
  assert.ok(fs.existsSync(f.file('claude','quota','quota.cjs')));
  f.invoke([cmd,'restore','../different'],null,{fail:true});
});
test('linked install roots stay untouched',t=>{
  const f=sandbox(t);
  fs.symlinkSync(f.cwd,path.join(f.home,'.claude'),process.platform==='win32'?'junction':'dir');
  f.invoke([path.join(root,'install.cjs'),'install','claude'],null,{fail:true});
  assert.deepEqual(fs.readdirSync(f.cwd),[]);
});
