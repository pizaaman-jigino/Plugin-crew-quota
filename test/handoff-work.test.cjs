'use strict';
const test=require('node:test');
const {sandbox,assert,fs,path,paid}=require('./fixtures.cjs');
const card={goal:'社团活动',done:'两份独立结果已收齐',next:'先检查再验收'};
function offer(f,run){
  const data={action:'previewHandoff',run,card,to:'codex'};
  const {preview}=f.enter('claude','--local',data);
  f.enter('claude','--local',{...data,action:'offerHandoff',preview,confirmed:true});
}
function take(f,run){
  const {preview}=f.enter('codex','--local',{action:'previewTake',run});
  return f.enter('codex','--local',{action:'acceptHandoff',run,preview,confirmed:true});
}
test('handed off work must be reviewed again before a real acceptance check on an isolated copy',t=>{
  const f=sandbox(t);f.install('install','all');
  const call=(h,flag,data,fail=false)=>f.enter(h,flag,data,{env:{TEST_SIM:'work'},fail});
  const file=path.join(f.cwd,'checks.test.cjs'),target=path.join(f.cwd,'title.txt');
  const code="require('node:test')('title',()=>require('node:assert').strictEqual(require('node:fs').readFileSync('title.txt','utf8'),'春游日记'));";
  fs.writeFileSync(file,code);
  const tests=[['node','--test','checks.test.cjs']];
  const input={task:'撰写春游标题',members:['gpt','agy'],work:{files:[{id:'title',path:'title.txt',goal:'撰写春游标题',owner:'gpt',reviewer:'agy',expect:[['has','春游']]}],tests}};
  const {run}=call('claude','--local',{action:'begin',label:'标题'});
  call('claude','on');
  const p=call('claude','--plan',input);
  call('claude','--active',{...input,run,preview:p.preview,approval:p.work.approval});
  const plan={action:'planSteps',run,tests};
  const old=call('claude','--local',plan);
  const step={...plan,action:'advance',approval:old.approval};
  offer(f,run);
  call('claude','--local',step,true);
  fs.appendFileSync(file,'// Changed');
  call('codex','--local',{action:'previewTake',run},true);
  fs.writeFileSync(file,code);
  const accepted=take(f,run);
  assert.equal(accepted.accepted,true);assert.equal(accepted.progress.files,1);
  call('claude','--local',plan,true);
  call('codex','--local',plan,true);
  call('codex','on');
  call('codex','--local',step,true);
  assert.ok(!fs.existsSync(target));
  const fresh=call('codex','--local',plan);
  assert.notEqual(fresh.approval,old.approval);
  const done=call('codex','--local',{...step,approval:fresh.approval});
  assert.equal(done.stage,'verified');
  assert.equal(fs.readFileSync(target,'utf8'),'春游日记');
  assert.deepEqual(f.log().sort(),['agy','gpt']);
});
test('an optional paid review expires when the new host takes over, without another debit',t=>{
  const f=sandbox(t);f.install('install','all');
  const call=(h,flag,data,fail=false)=>f.enter(h,flag,data,{env:paid,fail});
  call('claude','on');
  const input={task:'核算本次清单',members:['dsh'],allowPaid:true,dshReview:true};
  const {preview}=call('claude','--plan',input);
  const {run}=call('claude','--local',{action:'begin',label:'清单'});
  const consult={...input,run,preview};
  call('claude','--active',consult);
  assert.equal(call('claude','--local',{action:'status',run}).dispatch.dsh.reviewStatus,'ready');
  const review={task:input.task,draft:'检查合计六件物品',run,allowPaid:true};
  offer(f,run);
  call('claude','--review',review,true);
  assert.equal(take(f,run).progress.unusedReviewExpires,true);
  call('codex','on');
  assert.equal(call('codex','--local',{action:'status',run}).dispatch.dsh.reviewStatus,'skipped');
  call('codex','--review',review,true);
  call('claude','--review',review,true);
  call('claude','--active',consult,true);
  assert.equal(f.quota('agy','--usage','--project',run).last.members.dsh.records,1);
  assert.deepEqual(f.log(),['dsh']);
});
function pendingCLI(f,h,d,session=f.session){
  const args=h==='claude'?['--session',session]:[];
  const env={...f.env,TEST_SIM:'steps',...(h==='claude'?{CLAUDECODE:'1'}:{CODEX_THREAD_ID:session})};
  const result=new Promise((resolve,reject)=>{
    const child=require('node:child_process').spawn(process.execPath,
      ['--require',require.resolve('./fixtures.cjs'),f.file(h),'--local',...args],
      {cwd:f.cwd,env,windowsHide:true,shell:false,timeout:25000});
    let out='',err='';
    child.stdout.setEncoding('utf8').on('data',chunk=>out+=chunk);
    child.stderr.setEncoding('utf8').on('data',chunk=>err+=chunk);
    child.once('error',reject);child.once('close',code=>resolve({out,err,code,session}));
    child.stdin.end(JSON.stringify(d));
  });
  return result;
}
test('one transaction wins when two real CLI processes accept simultaneously',async t=>{
  const f=sandbox(t);f.install('install','all');
  const local=d=>f.enter('codex','--local',d);
  const {run}=local({action:'begin',label:'First'});
  const offer={run,to:'claude',card};
  const p=local({...offer,action:'previewHandoff'});
  local({...offer,action:'offerHandoff',preview:p.preview,confirmed:true});
  const jobs=[f.session,require('node:crypto').randomUUID()].map(session=>{
    const {preview}=f.enter('claude','--local',{run,action:'previewTake'},{session});
    return {session,d:{run,action:'acceptHandoff',preview,confirmed:true}};
  });
  const results=await Promise.all(jobs.map(x=>pendingCLI(f,'claude',x.d,x.session)));
  assert.deepEqual(results.map(x=>x.code).sort(),[0,1]);
  const won=results.find(x=>x.code===0),lost=results.find(x=>x.code===1);
  assert.equal(JSON.parse(won.out).accepted,true);
  assert.match(lost.err,/No active handoff/);
  const finish={run,action:'finish',progress:'Done'};
  f.enter('claude','--local',finish,{session:lost.session,fail:true});
  assert.equal(f.enter('claude','--local',finish,{session:won.session}).stage,'done');
  assert.deepEqual(f.log(),[]);
});
test('pause a running two-step suite and transfer only its remaining work',async t=>{
  const f=sandbox(t);f.install('install','all');
  const file=x=>path.join(f.cwd,x);
  const local=(h,d,fail=false)=>f.enter(h,'--local',d,{env:{TEST_SIM:'steps'},fail});
  const {run}=local('claude',{action:'begin',label:'Two steps'});
  f.enter('claude','on');
  fs.writeFileSync(file('first.test.cjs'),[
    "const fs=require('node:fs');require('node:test')('first',()=>{",
    "fs.appendFileSync('proof.txt','1');",
    "const end=Date.now()+12000;",
    "while(!fs.existsSync('resume.txt')&&Date.now()<end)Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,15);",
    "require('node:assert').ok(fs.existsSync('resume.txt'));});"
  ].join('\n'));
  fs.writeFileSync(file('last.test.cjs'),"require('node:test')('last',()=>require('node:fs').appendFileSync('proof.txt','2'));");
  local('claude',{action:'backup',run,files:['title.txt']});
  const plan={action:'planSteps',run,tests:[['node','--test','first.test.cjs'],['node','--test','last.test.cjs']]};
  const {approval}=local('claude',plan);
  const active=pendingCLI(f,'claude',{...plan,action:'advance',approval});
  try{
    const end=Date.now()+9000;
    while(!fs.existsSync(file('proof.txt'))&&Date.now()<end)await new Promise(r=>setTimeout(r,25));
    assert.ok(fs.existsSync(file('proof.txt')));
    local('claude',{action:'previewHandoff',run,to:'codex',card},true);
    assert.equal(local('claude',{run,action:'pauseSteps'}).sequence.stopping,true);
  }finally{
    fs.writeFileSync(file('resume.txt'),'yes');
    await active;
  }
  const result=await active;
  assert.equal(result.code,0,result.err);
  assert.equal(JSON.parse(result.out).sequence.passed,1);
  offer(f,run);const taken=take(f,run);
  assert.equal(taken.progress.passed,1);assert.equal(taken.progress.checks,2);
  f.enter('codex','on');
  const next=local('codex',plan);
  assert.equal(next.passed,1);
  assert.equal(local('codex',{...plan,action:'advance',approval:next.approval}).stage,'verified');
  assert.equal(fs.readFileSync(file('proof.txt'),'utf8'),'12');
  assert.deepEqual(f.log(),[]);
});
test('transferring a repair does not grant three more attempts or rerun an unchanged failure',t=>{
  const f=sandbox(t);f.install('install','all');
  const local=(h,d,fail=false)=>f.enter(h,'--local',d,{env:{TEST_SIM:'steps'},fail});
  const {run}=local('claude',{action:'begin',label:'Repair'});
  fs.writeFileSync(path.join(f.cwd,'first.test.cjs'),"require('node:test')('fix',()=>require('node:assert').equal(require('node:fs').readFileSync('title.txt','utf8'),'expected'));");
  local('claude',{action:'backup',run,files:['title.txt']});
  const check={run,action:'check',tests:[['node','--test','first.test.cjs']]};
  for(const n of [1,2]){
    fs.writeFileSync(path.join(f.cwd,'title.txt'),'candidate '+n);
    assert.equal(local('claude',check).failures,n);
  }
  offer(f,run);
  assert.equal(take(f,run).progress.failures,2);
  local('codex',check,true);
  fs.writeFileSync(path.join(f.cwd,'title.txt'),'another attempt');
  const third=local('codex',check);
  assert.equal(third.stage,'paused');assert.equal(third.failures,3);
  local('codex',{action:'previewHandoff',run,card,to:'agy'},true);
  local('codex',check,true);
  assert.deepEqual(f.log(),[]);
});
