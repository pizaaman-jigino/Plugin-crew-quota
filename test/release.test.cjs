'use strict';
const test=require('node:test');
const cp=require('node:child_process'),vm=require('node:vm');
const {sandbox,root,assert,fs,path}=require('./fixtures.cjs'),{sha,load,tree}=require('../lib/manifest.cjs');
const {archive,files,build,name,filename}=require('../release.cjs');
test('no private bridge, database, credential, executable, absolute owner path or debug payload',()=>{
  const data=files();
  assert.ok(data.size>30);
  for(const [rel,buf] of data){
    assert.match(rel,/^[a-z0-9./_-]+$/i);
    assert.doesNotMatch(rel,/\.sqlite|\.db|\.exe|\.log|\.env|\.pem|\.dpapi|(?:^|\/)(?:machine|auth|credentials)\.json|\/bridge\/|\.git/);
    assert.doesNotMatch(buf.toString('utf8'),/-----BEGIN [A-Z ]*PRIVATE KEY-----|(?:\bsk-|github_pat_|gh[pousr]_)[\w-]{12,}|[A-Z]:[\\/]+Users[\\/]|\.dpapi\b/i);
    if(rel.endsWith('.cjs'))new vm.Script(buf.toString('utf8'),{filename:rel});
  }
  const hashes=JSON.parse(fs.readFileSync(path.join(root,'manifest.json'),'utf8'));
  for(const [rel,hash] of Object.entries(hashes))assert.equal(sha(data.get(rel)),hash);
  assert.ok(archive().equals(archive()));
});
test('system unzip, verify, install all entry points and reject a damaged payload',t=>{
  const f=sandbox(t);
  const folder=path.join(f.dir,'Release Files'),out=path.join(f.dir,'Extracted');
  const meta=build(folder),zip=path.join(folder,filename);
  assert.equal(meta.sha256,sha(fs.readFileSync(zip)));
  assert.equal(fs.readFileSync(zip+'.sha256','utf8'),meta.sha256+'  '+filename+'\n');
  assert.deepEqual(build(folder),meta);
  if(process.platform==='win32'){
    const powershell=path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe');
    cp.execFileSync(powershell,['-NoLogo','-NonInteractive','-NoProfile','-Command',
      "$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.IO.Compression.FileSystem; [IO.Compression.ZipFile]::ExtractToDirectory($env:CQ_ZIP,$env:CQ_OUT)"],
      {windowsHide:true,env:{...process.env,CQ_ZIP:zip,CQ_OUT:out},timeout:60000});
  }else cp.execFileSync('/usr/bin/unzip',['-q',zip,'-d',out]);
  const base=path.join(out,name),expected=files();
  const extracted=tree(base);
  assert.deepEqual(Object.keys(extracted).sort(),[...expected.keys()].sort());
  for(const [rel,buf] of expected)assert.ok(buf.equals(extracted[rel]),rel);
  if(process.platform==='darwin'){
    const launcher=path.join(base,'install-macos.command');
    fs.accessSync(launcher,fs.constants.X_OK);cp.execFileSync('/bin/sh',['-n',launcher]);
  }
  const cli=path.join(base,'install.cjs');
  f.invoke([cli,'install','all'],null,{raw:true});
  assert.ok(f.invoke([cli,'doctor']).installations.every(x=>x.status==='current'));
  assert.equal(f.enter('agy','--check',undefined,{family:'gemini',env:{TEST_SIM:'none'}}).host,'agy');
  const ask=(...lines)=>f.invoke([cli,'roles'],null,{raw:true,stdin:lines.join('\n')+'\n'});
  assert.match(ask('1','2 3','2','2','5','y'),/Saved for the next preview/);
  const choices=f.enter('claude','--assignments',{action:'show'});
  assert.equal(choices.channel,'claude-code');
  assert.deepEqual(choices.personal.rules.code.lead,['claude']);
  const env={TEST_SIM:'mock'};
  const view=f.enter('codex','--plan',{task:'请审阅这段代码',domain:'code'},{env});
  assert.equal(view.claudeCode,true);assert.deepEqual(view.selected,['claude']);
  const self=f.enter('claude','--plan',{task:'请审阅这段代码',domain:'code'},{env});
  assert.equal(self.reason,'host-only');
  assert.match(ask('2','1','y'),/Saved for the next preview/);
  const changed=f.enter('agy','--assignments',{action:'show'});
  assert.equal(changed.channel,'agy');
  assert.deepEqual(changed.personal.rules,choices.personal.rules);
  const entry=path.join(base,'skills/crew/scripts/entry.cjs');
  fs.appendFileSync(entry,'// modified');
  assert.throws(()=>load(base));f.invoke([cli,'install','all'],null,{fail:true});
  assert.deepEqual(f.log(),[]);
});
