'use strict';
const test=require('node:test');
const {sandbox,assert,randomUUID,path}=require('./fixtures.cjs');
const {DatabaseSync}=require('node:sqlite');
const {projectKey}=require('../skills/crew/scripts/project.cjs');
const note={op:'put',topic:'排版格式',kind:'decision',body:'标题字号用二号。'};
function demo(t){
  let db;
  t.after(()=>db?.close());
  const f=sandbox(t);f.install('install','all');
  const local=(action,data={},opts)=>f.enter('codex','--local',{action,...data},opts);
  local('memoryStatus');
  db=new DatabaseSync(path.join(f.home,'.crew-quota','state','v1',projectKey(f.cwd),'project.sqlite'));
  const save=change=>{
    const {preview}=local('previewMemory',{change});
    return local('saveMemory',{preview,confirmed:true,change});
  };
  return {f,db,local,save};
}
test('unsafe, oversized or masquerading memory stays out of previews and storage',t=>{
  const {f,local}=demo(t);
  for(const patch of [{topic:'短'},{topic:'a'.repeat(49)},{body:'x'.repeat(241)},{body:'after\nand before'},
    {body:'someone@example.org'},{body:'http://example.org/'},{body:'Ｄ：＼资料'},{body:'x\u2067y'},
    {body:'见 /Users/demo/list'},{body:'1'.repeat(11).replace(/^11/,'18')},{kind:'permission'},
    {body:'ＡＰＩ　ｋｅｙ：'+'fake'},{body:'A'.repeat(60)},{allowPaid:true},{action:'begin'}]){
    local('previewMemory',{change:{...note,...patch}},{fail:true});
  }
  local('remember',{note:'A decision',confirmed:true},{fail:true});
  local('forget',{id:randomUUID(),confirmed:true},{fail:true});
  local('recall',{query:''},{fail:true});
  local('recall',{query:'x@example.org'},{fail:true});
  assert.equal(local('memoryStatus').count,0);assert.deepEqual(f.log(),[]);
});
test('legacy decisions remain editable by ID. New notes stay out of the former overview table',t=>{
  const {f,db,local,save}=demo(t);
  const id=randomUUID(),hidden=randomUUID();
  const old=db.prepare('INSERT INTO facts(id,body,created) VALUES(?,?,?)');
  const created=new Date(2026,0,1).toISOString();
  old.run(id,'每周三开会。',created);old.run(hidden,'发给 user@example.org',created);
  const legacy=f.enter('claude','--local',{action:'memories'});
  assert.equal(legacy.items.find(item=>item.id===id).legacy,true);
  assert.equal(legacy.items.find(item=>item.id===hidden).hidden,true);
  assert.doesNotMatch(JSON.stringify(legacy),/example\.org/);
  save({op:'remove',id:hidden});
  assert.equal(save({...note,id}).id,id);
  const item=local('memories').items[0];
  assert.equal(item.created,created);assert.equal(item.body,note.body);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM facts').get().n,0);
  const extra=save({...note,topic:'默认颜色',body:'标题使用石墨灰。'});
  assert.equal(extra.count,2);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM facts').get().n,0);
  save({op:'clear'});
  assert.equal(db.prepare('SELECT COUNT(*) n FROM memory_entries').get().n,0);
  assert.deepEqual(f.log(),[]);
});
test('pagination is bounded and precise, the 65th decision never evicts an old one',t=>{
  const {db,local,save}=demo(t);
  const old=db.prepare('INSERT INTO facts(id,body,created) VALUES(?,?,?)');
  for(let i=0;i<63;i++)old.run(randomUUID(),'公园活动安排 第'+i+'项',new Date().toISOString());
  assert.equal(save({...note,topic:'公园活动'}).count,64);
  assert.equal(local('memories').items.length,8);
  const p=local('recall',{query:'公园活动'});
  assert.equal(p.matched,64);assert.equal(p.items[0].topic,'公园活动');assert.equal(p.more,3);
  const q=local('recall',{query:'公园活动',offset:p.more});
  assert.ok(!q.items.some(y=>p.items.some(x=>x.id===y.id)));
  local('previewMemory',{change:{...note,body:'另一条规则'}},{fail:true});
  assert.equal(local('memoryStatus').count,64);
  assert.equal(save({op:'clear'}).count,0);
});
