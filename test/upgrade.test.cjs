'use strict';
const test=require('node:test'),cp=require('node:child_process');
const {root,sandbox,assert,fs,path,sim}=require('./fixtures.cjs');
const {sha}=require('../lib/manifest.cjs');
const {files}=require('../release.cjs');
const releases=[
  ['v1.3.1','c74bec9601b6a651f9e43cf086bdb9c70a2a710e','987f316601a455881fcd968dcf6334beef9984e324a70b59f47e317adad7b7d9'],
  ['v1.3.0','3a83591f2ae11f12b66cf2d951a76729b79e230c','e32021a0368cd0821929eb44a3e854e5264ce0c807fc06299bff53cdd2c92389'],
  ['v1.1.0','61084ba63e44f0ee826316a6313d79a4c7bdabf3','6bca162bf5bcde6f9e99080a63b5cb85cdc7c3dbbc7fe6547b332a6a27e6d02c'],
  ['v1.0.0','8b76b70c5deea83df759fcbb0289dfc06a45addc','ee074b86818d9b2acadb7b651177564c250177a2afc10a1c5293681658031ad6'],
  ['v1.0.1','7d235ba50900f40f777071059860edb42b6a0e15','196c2e482251506dbfc6fd6be2b857ef11b71b96e467599c71b0acaacf67222f']
];
function before(f,[version,base,original]){
  const dir=path.join(f.dir,'previous');
  function write(rel,data){
    assert.match(rel,/^[a-zA-Z0-9._/-]+$/);
    assert.ok(!rel.includes('..')&&!rel.startsWith('/'));
    const p=path.join(dir,rel);
    fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,data,{flag:'wx'});
  }
  // Full checkouts reproduce original release ZIPs offline.
  if(fs.existsSync(path.join(root,'.git'))||process.env.CQ_RELEASE_CHECK==='1'){
    const get=rel=>cp.execFileSync('git',['-C',root,'cat-file','blob',base+':'+rel],
      {windowsHide:true,env:{...process.env,GIT_NO_LAZY_FETCH:'1',GIT_TERMINAL_PROMPT:'0'}});
    const manifest=get('manifest.json');
    for(const p of ['release.cjs','README.md','SECURITY.md','guide.md','LICENSE','install.cjs',
      'install-macos.command','install-windows.cmd','lib/manifest.cjs',...Object.keys(JSON.parse(manifest))])write(p,get(p));
    write('manifest.json',manifest);
    if(version!=='v1.0.0')write('RELEASES.md',get('RELEASES.md'));
    if(['v1.1.0','v1.3.0','v1.3.1'].includes(version))for(const n of ['preferences.md','lib/settings-menu.cjs'])write(n,get(n));
    if(['v1.3.0','v1.3.1'].includes(version))write('lib/assignment-menu.cjs',get('lib/assignment-menu.cjs'));
    assert.equal(sha(require(path.join(dir,'release.cjs')).archive()),original);
  }else{
    // Source ZIPs have no Git history. Use a previous managed skill layout for this local test.
    const data=files(),manifest=JSON.parse(data.get('manifest.json'));
    for(const n of ['skills/crew/SKILL.md','skills/quota/SKILL.md']){
      const buf=Buffer.concat([data.get(n),Buffer.from('\nEarlier edition\n')]);
      data.set(n,buf);manifest[n]=sha(buf);
    }
    data.set('manifest.json',Buffer.from(JSON.stringify(manifest)));
    for(const [n,bytes] of data)write(n,bytes);
  }
  return path.join(dir,'install.cjs');
}
for(const release of releases)test(release[0]+' upgrade and undo preserve six entries, preferences and a usage record',t=>{
  const f=sandbox(t),prior=before(f,release);
  const old=(...args)=>f.invoke([prior,...args],null,{raw:true});
  old('install','all');
  const oldReport=()=>JSON.parse(old('doctor')).installations;
  assert.equal(oldReport().length,6);
  assert.ok(oldReport().every(r=>r.status==='current'));
  const call=(flag,obj)=>f.enter('codex',flag,obj,{env:sim});
  call('on');
  const input={task:'想一个聚会标题',members:['agy']};
  const {preview}=call('--plan',input);
  const {run}=call('--local',{action:'begin',label:'Sample'});
  assert.equal(call('--active',{...input,run,preview}).replies[0].status,'ok');
  call('--local',{action:'finish',run,progress:'Done'});
  function readRecord(){
    const item=f.quota('agy','--usage','--project',run).last;
    assert.equal(item.run,run);assert.equal(item.members.agy.tokens,30);
    assert.equal(item.members.agy.records,1);
    assert.equal(call('status').active,true);
  }
  readRecord();
  const undo=f.install('install','all').match(/restore ([a-f0-9-]+)/)[1];
  assert.ok(JSON.parse(f.install('doctor')).installations.every(x=>x.status==='current'));
  const changes={agySeconds:85,roles:{code:'claude'}};
  const {token}=call('--settings',{action:'preview',changes});
  call('--settings',{action:'save',changes,token});
  readRecord();
  f.install('restore',undo);
  assert.ok(oldReport().every(r=>r.status==='current'));
  readRecord();
  f.install('install','all');
  const latest=call('--settings',{action:'show'});
  assert.equal(latest.settings.agySeconds,85);
  assert.deepEqual(latest.settings.roles,{code:'claude'});
  readRecord();
  assert.deepEqual(f.log(),['agy']);
});
