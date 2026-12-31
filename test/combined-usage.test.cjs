'use strict';
const test=require('node:test');
const {assert,fs,path,linkedProject}=require('./fixtures.cjs');
const {DatabaseSync}=require('node:sqlite');
const {projectKey}=require('../skills/crew/scripts/project.cjs');
const {boundaries}=require('../skills/quota/scripts/usage.cjs');
const writeLocal=(f,row)=>{
  const db=new DatabaseSync(path.join(f.home,'.crew-quota','state','v1',projectKey(f.cwd),'project.sqlite'));
  try{db.prepare('INSERT INTO advisor_counts VALUES(?,?,?,?,?,?,?,?,?)').run(...row)}finally{db.close()}
};
test('matching copies are charged once while different amounts stay unknown',t=>{
  const {f,add,link,usage,child,exec}=linkedProject(t),when=Date.now()-250;
  add(child,when);link();
  writeLocal(f,[child,'dsh',when,when+20,'ok',1000,500,600,'deepseek-flash']);
  const original=usage();assert.equal(original.duplicates,1);
  for(const v of [original.last.members,original.today,original.week]){
    assert.equal(v.dsh.tokens,1500);assert.equal(v.dsh.estimatedCny.min,'0.00241200');
  }
  exec(db=>db.exec('UPDATE advisor_counts SET output=300'));
  const altered=usage();assert.ok(altered.last.partial);assert.equal(altered.conflicts,1);
  for(const v of [altered.last.members,altered.today,altered.week]){
    assert.equal(v.dsh.unknown,1);assert.equal(v.dsh.tokens,undefined);assert.equal(v.dsh.estimatedCny,undefined);
  }
});
test('a previous-week copy cannot conceal a conflict in the linked current week',t=>{
  const {f,child,add,link,usage}=linkedProject(t),when=boundaries(Date.now()).week-5000;
  add();link();writeLocal(f,[child,'dsh',when,when+20,'ok',1000,500,600,'deepseek-flash']);
  const u=usage();assert.equal(u.conflicts,1);assert.ok(u.last.partial);
  assert.equal(u.week.dsh.unknown,1);assert.equal(u.today.dsh.unknown,1);
});
test('per-receipt rollover keeps historical, weekly and daily gap flags separate',t=>{
  const {add,link,usage,child,exec}=linkedProject(t);
  const {week}=boundaries(Date.now());
  add(child,week-10000);add(child,Date.now()-100,'dsh.review');link();
  const u=usage();assert.equal(u.last.members.dsh.tokens,3000);assert.equal(u.today.dsh.tokens,1500);assert.equal(u.week.dsh.tokens,1500);
  exec(db=>db.exec("DELETE FROM advisor_counts WHERE agent='dsh'"));
  const v=usage();assert.equal(v.last.missingLinked,1);assert.ok(v.last.members.dsh.estimatedCny.partial);
  assert.ok(!v.coverage.todayGap&&!v.coverage.weekGap);assert.ok(!v.today.dsh.estimatedCny.partial);
  exec(db=>db.exec('DELETE FROM advisor_counts'));
  const h=usage();assert.equal(h.last.missingLinked,2);assert.ok(h.coverage.weekGap&&h.coverage.todayGap);
});
test('unknown cache split produces an estimate range and unknown model has no price',t=>{
  const {add,link,usage,exec}=linkedProject(t);add();link();
  exec(db=>db.exec('UPDATE advisor_counts SET cached=NULL'));
  const estimated=usage().last.members.dsh.estimatedCny;
  assert.equal(estimated.min,'0.00202000');assert.ok(Number(estimated.max)>=0.003);
  exec(db=>db.exec("UPDATE advisor_counts SET model='something-new'"));
  const u=usage();assert.equal(u.last.members.dsh.estimatedCny,undefined);
  assert.equal(u.last.members.dsh.unpriced,1);assert.ok(u.last.partial);
});
test('malformed or unsettled output makes the surviving amount incomplete',t=>{
  const {add,link,child,usage,exec}=linkedProject(t);add();add(child,Date.now()-80,'dsh.review');link();
  exec(db=>db.exec("UPDATE advisor_counts SET input=NULL WHERE agent='dsh'"));
  const u=usage();assert.equal(u.week.dsh.tokens,1500);assert.equal(u.week.dsh.unknown,1);
  assert.equal(u.last.members.dsh.estimatedCny.partial,true);assert.ok(u.last.partial);
});
