'use strict';
const test=require('node:test');
const {sandbox,assert,fs,path}=require('./fixtures.cjs');
const {check}=require('../skills/crew/scripts/batch-check.cjs');
const request={action:'checkBatch',expected:['A1','A2','B1'],ordered:true};
const rows=[{id:'A1'},{id:'A2'},{id:'B1'}];
const withRows=(rows,opts={})=>check({...request,rows,...opts});
test('checkBatch uses the host manifest, requires no project, database, model or login',t=>{
  const f=sandbox(t);f.install('install','codex');
  const root=path.join(f.home,'.crew-quota','state');
  assert.ok(!fs.existsSync(root));
  const result=f.enter('codex','--local',{...request,rows});
  assert.equal(result.passesChecks,true);
  assert.equal(result.next,'spot-check');assert.deepEqual(result.samples,[1,2,3]);
  assert.deepEqual(result,withRows(rows));assert.deepEqual(f.log(),[]);
  assert.ok(!fs.existsSync(root));assert.deepEqual(fs.readdirSync(f.cwd),[]);
});
test('duplicate, missing, unexpected, out of order, flagged and malformed rows stay visible',()=>{
  const r=withRows([{id:'B1',flag:true},{id:'A2'},{id:'A2'},{id:'FOREIGN'},{id:'A1',text:'SHOULD_NOT_PRINT'}]);
  assert.deepEqual(r.counts,{invalid:1,missing:1,unexpected:1,duplicate:1,misplaced:3,flagged:1});
  assert.deepEqual(r.positions,{invalid:[5],missing:[1],unexpected:[4],duplicate:[3],misplaced:[1,3,4],flagged:[1]});
  assert.equal(r.passesChecks,false);assert.equal(r.next,'inspect-exceptions');
  assert.doesNotMatch(JSON.stringify(r),/FOREIGN|SHOULD_NOT_PRINT|A1/);
});
test('order is checked only on request. Flagged rows need inspection',()=>{
  assert.equal(withRows([...rows].reverse()).passesChecks,false);
  assert.equal(withRows([...rows].reverse(),{ordered:false}).passesChecks,true);
  assert.equal(withRows(rows.map(r=>({...r,flag:true}))).passesChecks,false);
});
test('integer minor units preserve credits, exact differences and totals above JS safe range',()=>{
  const amounts=(a,b,c,total)=>withRows(rows.map((r,i)=>({...r,amount:[a,b,c][i]})),{expectedTotal:total});
  assert.equal(amounts(134,90,-9,215).passesChecks,true);
  const mismatch=amounts(134,90,-9,216);
  assert.equal(mismatch.passesChecks,false);
  assert.deepEqual(mismatch.amounts,{complete:true,total:'215',difference:'-1'});
  const max=Number.MAX_SAFE_INTEGER;
  const large=amounts(max,max,1,max);
  assert.equal(large.amounts.total,String(2n*BigInt(max)+1n));
  assert.equal(large.amounts.difference,String(BigInt(max)+1n));
});
test('never treat a missing or invalid amount as zero or total duplicate/missing records',()=>{
  const a=rows.map(r=>({...r,amount:0}));
  for(const items of [[],rows,[...a,a[0]],a.slice(1),[...a,{id:'B2',amount:0}],...[
    null,'0',1.5,NaN,Number.MAX_SAFE_INTEGER+1].map(amount=>[{id:'A1',amount},...a.slice(1)])]){
    const r=withRows(items,{expectedTotal:0});
    assert.equal(r.passesChecks,false);assert.deepEqual(r.amounts,{complete:false,total:null,difference:null});
  }
  assert.equal(withRows(a).passesChecks,false);
});
test('reject ambiguous manifests or unexpected commands without reading data',()=>{
  for(const expected of [[],['1','1'],[1],[''],['a/b'],['x'.repeat(41)],['a b']])assert.throws(()=>withRows([],{expected}));
  for(const extra of [{expectedTotal:'10'},{ordered:1},{action:'begin'},{allowPaid:true},{rows:null}])assert.throws(()=>withRows(rows,extra));
});
test('large exception report is bounded and samples refer to returned row positions',()=>{
  const expected=Array.from({length:301},(_,i)=>'A'+i);
  const r=withRows(expected.map(id=>({id,flag:true})),{expected});
  assert.equal(r.counts.flagged,301);assert.equal(r.positions.flagged.length,12);
  assert.deepEqual(r.samples,[1,151,301]);
  assert.deepEqual(withRows([]).samples,[]);assert.deepEqual(withRows([{id:'A1'}]).samples,[1]);
});
