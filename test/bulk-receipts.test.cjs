'use strict';
const test=require('node:test');
const {assert,paid,sandbox,linkedProject}=require('./fixtures.cjs');
function bundle(t,count){
  const s=linkedProject(t),start=Date.now()-120000;
  s.exec(db=>{
    const insert=db.prepare('INSERT INTO advisor_counts VALUES(?,?,?,?,?,?,?,?,?)');
    db.exec('BEGIN');
    for(let i=1;i<=count+1;i++){
      const agent=i===count+1?'dsh.review':i===1?'dsh':'dsh.'+i;
      insert.run(s.child,agent,start+i,start+i+1,'ok',1000,500,600,'deepseek-flash');
    }
    db.exec('COMMIT');
  });
  return s;
}
for(const count of [31,100,501])test('one receipt per slot, including review, after '+count+' batches',t=>{
  const {link,usage,exec,child}=bundle(t,count);
  assert.equal(link().records,count+1);
  assert.equal(link().existing,true);
  const u=usage();assert.equal(u.last.linkedSteps,1);
  assert.equal(u.last.members.dsh.records,count+1);
  assert.equal(u.last.members.dsh.tokens,1500*(count+1));
  assert.equal(u.last.members.dsh.estimatedCny.min,((count+1)*0.002412).toFixed(8));
  exec(db=>db.prepare('DELETE FROM advisor_counts WHERE run=? AND agent=?').run(child,'dsh.'+count));
  const partial=usage();
  assert.equal(partial.last.missingLinked,1);assert.equal(partial.last.partial,true);
  assert.equal(partial.last.members.dsh.records,count);
  assert.equal(partial.last.members.dsh.estimatedCny.partial,true);
});
test('malformed slot names and unfinished reservations still prevent linking',t=>{
  const {link,exec,child}=bundle(t,38);
  for(const bad of ['dsh.1','dsh.02','dsh.-2','dsh.20extra','dsh.90071992547409999']){
    exec(db=>db.prepare("UPDATE advisor_counts SET agent=? WHERE agent='dsh.2'").run(bad));
    link({},{fail:true});
    exec(db=>db.prepare("UPDATE advisor_counts SET agent='dsh.2' WHERE agent=?").run(bad));
  }
  exec(db=>{
    db.exec('CREATE TABLE advisor_reservations (run TEXT,agent TEXT,started INTEGER)');
    db.prepare('INSERT INTO advisor_reservations VALUES(?,?,?)').run(child,'dsh.39',Date.now()-1000);
  });
  link({},{fail:true});
});
const data={task:'批量核对跨表冲突 SHARED_DESIGN',members:['dsh'],allowPaid:true,dshBatches:['BATCH_PRIVATEA','BATCH_PRIVATEB']};
function mock(t,mode='bulk-private'){
  const f=sandbox(t);f.install('install','all');
  const call=(flag,d,extra={})=>f.enter('codex',flag,d,{env:{...paid,TEST_SIM:mode},...extra});
  call('on');
  const {run}=call('--local',{action:'begin',label:'汇总'});
  const p=call('--plan',data);
  return {f,call,run,p};
}
test('two requests are charged as two until a separate, fresh review on a summary only',t=>{
  const {f,call,run,p}=mock(t);
  assert.equal(p.calls.paidMax,3);
  const result=call('--active',{run,...data,preview:p.preview});
  assert.equal(result.replies[0].parts.length,2);
  const check=()=>f.quota('codex','--usage','--project',run).last.members.dsh;
  assert.equal(check().records,2);assert.equal(check().tokens,3000);
  const again={run,task:data.task,draft:'REVIEW_DRAFT，发现两项冲突。',allowPaid:true};
  for(const opts of [{task:'different'},{allowPaid:false},{dshMaterial:'A'},{draft:data.task}])call('--review',{...again,...opts},{fail:true});
  assert.deepEqual(f.log(),['dsh','batch-A','dsh','batch-B']);
  assert.equal(call('--review',again).replies[0].status,'ok');
  call('--review',again,{fail:true});
  assert.deepEqual(f.log(),['dsh','batch-A','dsh','batch-B','dsh','summary-only']);
  assert.equal(check().records,3);assert.equal(check().tokens,4500);
  assert.equal(check().estimatedCny.min,'0.00723600');
});
test('truncation stops the next batch and blocks review without charging unused slots',t=>{
  const {f,call,run,p}=mock(t,'short');
  const first=call('--active',{run,...data,preview:p.preview});
  assert.notEqual(first.replies[0].status,'ok');assert.equal(first.replies[0].retry,false);
  call('--review',{run,task:data.task,draft:'draft',allowPaid:true},{fail:true});
  assert.deepEqual(f.log(),['dsh']);
  const u=f.quota('codex','--usage','--project',run);
  assert.equal(u.last.members.dsh.records,1);assert.equal(u.last.members.dsh.tokens,1500);
});
