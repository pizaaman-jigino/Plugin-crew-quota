'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {inspect} = require('../.github/scripts/desktop-retry.cjs');

const repo = 'demo/project';
const wait = {annotation_level: 'notice', path: '.github', message: 'Due to capacity constraints, jobs may experience longer queue times.'};
const missing = {annotation_level: 'failure', path: '.github',
  message: 'The job was not acquired by Runner of type hosted even after multiple attempts'};

function example() {
  const run = {
    id: 52, status: 'completed', conclusion: 'failure', event: 'workflow_dispatch',
    path: '.github/workflows/verify.yml', head_sha: 'a'.repeat(40), run_attempt: 1,
    repository: {full_name: repo}, head_repository: {full_name: repo}
  };
  const jobs = ['windows-2025','macos-15-intel','macos-15'].map((os,i) => ({
    id: 100+i, run_id: run.id, run_attempt: 1, head_sha: run.head_sha,
    name: 'Verify on '+os, status: 'completed', conclusion: 'success',
    runner_id: 23, runner_name: 'GitHub Actions 23', steps: [{conclusion:'success'}],
    check_run_url: 'https://api.github.com/repos/'+repo+'/check-runs/'+(200+i)
  }));
  const replies = new Map([
    ['actions/runs/52',run],
    ['actions/runs/52/attempts/1/jobs',{total_count:3,jobs}]
  ]);
  function block(i, annotations=[missing,wait]){
    Object.assign(jobs[i],{runner_id:0,runner_name:'',steps:[],conclusion:'cancelled'});
    replies.set('check-runs/'+(200+i)+'/annotations?per_page=100',annotations);
  }
  block(2);
  const reads=[];
  const plan = (id='52') => inspect(repo,id,async path => {
    reads.push(path);
    if(!replies.has(path)) throw Error('Unexpected read '+path);
    return replies.get(path);
  });
  return {plan,run,jobs,block,replies,reads};
}

test('a runner that never accepted the job retries only the affected Mac', async () => {
  const f=example();
  const result=await f.plan();
  assert.equal(result.target,'102');
  assert.deepEqual(result.names,['Verify on macos-15']);
  assert.deepEqual(f.reads,['actions/runs/52','actions/runs/52/attempts/1/jobs','check-runs/202/annotations?per_page=100']);
});

test('an actual test failure does not ride along with a single queue retry',async()=>{
  const f=example();
  f.jobs[0].conclusion='failure';
  assert.equal((await f.plan()).target,'102');
  f.block(1);
  assert.equal((await f.plan()).target,'');
});

test('only use retry-failed if every unsuccessful platform missed its runner',async()=>{
  const f=example();f.block(0);
  f.jobs[0].conclusion='timed_out';
  const result=await f.plan();
  assert.equal(result.target,'failed');
  assert.deepEqual(result.names,['Verify on windows-2025','Verify on macos-15']);
  f.block(1);
  assert.equal((await f.plan()).names.length,3);
});

test('success, manual cancellation, another workflow, fork, and later attempts stop at the run',async()=>{
  for (const change of [{conclusion:'success'},{conclusion:'cancelled'},{run_attempt:2},{status:'in_progress'},
    {path:'.github/workflows/other.yml'},{event:'push'},{event:'pull_request'},
    {id:53},{repository:{full_name:'other/repo'}},{head_repository:{full_name:'fork/name'}}]){
    const f=example();Object.assign(f.run,change);
    assert.equal((await f.plan()).target,'');
    assert.equal(f.reads.length,1);
  }
});

test('no retry for execution timeouts, started jobs or changes to the desktop matrix',async()=>{
  for(const change of [{steps:[{name:'Set up job'}],conclusion:'timed_out'},{steps:null},
    {runner_id:123},{runner_name:'runner'},{conclusion:'skipped'},{conclusion:'success'},
    {head_sha:'b'.repeat(40)},{run_attempt:2},{run_id:99},{id:100},{name:'Other job'},
    {status:'queued'},{check_run_url:'https://example.org/elsewhere'}]){
    const f=example();Object.assign(f.jobs[2],change);
    assert.equal((await f.plan()).target,'');
    assert.equal(f.reads.length,2);
  }
  const f=example();f.jobs.pop();
  assert.equal((await f.plan()).target,'');
});

test('a notice, error in a file, unknown error, or conflicting diagnostics are insufficient',async()=>{
  for(const notes of [[],[wait],[{...missing,path:'test/example.cjs'}],
    [{...missing,message:'The operation was canceled.'}],
    [missing,{...missing,message:'The job exceeded the maximum execution time.'}],
    [missing,...Array(99).fill(wait)]]){
    const f=example();f.block(2,notes);
    assert.equal((await f.plan()).target,'');
  }
  const f=example();f.replies.delete('check-runs/202/annotations?per_page=100');
  await assert.rejects(f.plan(),/Unexpected read/);
});

test('invalid run IDs never reach the API',async()=>{
  const f=example();
  for(const id of ['','0','52/../other','1\nfoo=2','-1','9123456789012345678']){
    await assert.rejects(f.plan(id),/Invalid run ID/);
  }
  assert.deepEqual(f.reads,[]);
});

test('the write job is automatic-only, rechecks the attempt and never checks out repository code',()=>{
  const workflow=name=>readFileSync(join(__dirname,'..','.github','workflows',name+'.yml'),'utf8');
  const verify=workflow('verify');
  const [read,write]=workflow('retry-desktop').split(/\n  retry:\r?\n/);
  assert.ok(read.includes(verify.split(/\r?\n/)[0].slice(6)));
  assert.doesNotMatch(verify,/^\s*needs:/m);
  assert.match(read,/ref: \$\{\{ github\.sha \}\}/);
  assert.doesNotMatch(read,/:\s*write|head_sha/);
  assert.match(write,/github\.event_name == 'workflow_run'/);
  assert.match(write,/github\.run_attempt == 1/);
  assert.match(write,/github\.event\.workflow_run\.run_attempt == 1/);
  assert.match(write,/\.run_attempt == 1 and \.status == "completed"/);
  assert.doesNotMatch(write,/uses:|checkout@|actions\/runs\/[^/\n]+\/rerun\b(?!-failed-jobs)/);
  assert.equal(write.match(/--method POST/g).length,1);
});
