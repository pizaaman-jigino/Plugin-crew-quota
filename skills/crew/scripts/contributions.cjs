'use strict';
// Only finalized work can be scored. Never infer that delivery, agreement,
// token count or a passing test means that an advisor was useful.
const ids=['agy','claude','gpt','dsh',...require('./provider-list.cjs').ids];
function requireValue(value,message='请逐人填写是否采纳、是否关键纠错，只接受明确的判断。'){
  if(!value)throw Object.assign(Error(message),{publicMessage:message});
}
function setup(db){
  db.exec('CREATE TABLE IF NOT EXISTS advisor_feedback('+
    'run TEXT NOT NULL, agent TEXT NOT NULL, adopted INTEGER NOT NULL CHECK(adopted IN(0,1)), '+
    'key_fix INTEGER NOT NULL CHECK(key_fix IN(0,1) AND key_fix<=adopted), PRIMARY KEY(run,agent))');
}
function ratings(db,r){
  const items=db.prepare("SELECT f.agent,f.adopted,f.key_fix FROM advisor_feedback f JOIN advisor_counts c "+
    "ON c.run=f.run AND c.agent=f.agent WHERE f.run=? AND c.status='ok' ORDER BY f.agent").all(r.run);
  return Object.fromEntries(items.filter(x=>ids.includes(x.agent)&&r.advisors?.[x.agent]==='ok')
    .map(x=>[x.agent,{adopted:!!x.adopted,keyFix:!!x.key_fix}]));
}
// The caller holds an immediate transaction. Keep scores in their own table
// so that a later correction cannot reorder the replay guard in runs.
function review(db,r,d){
  requireValue(!r.busy&&['done','verified'].includes(r.stage),'先完成交付或通过验收，再登记贡献。');
  requireValue(Object.keys(d).every(k=>['action','run','ratings','replace'].includes(k))&&
    (!Object.hasOwn(d,'replace')||typeof d.replace==='boolean'));
  requireValue(Array.isArray(d.ratings)&&d.ratings.length>=1&&d.ratings.length<=ids.length);
  const seen=new Set();
  const old=ratings(db,r);
  const receipt=db.prepare("SELECT 1 FROM advisor_counts WHERE run=? AND agent=? AND status='ok'");
  const save=db.prepare('INSERT INTO advisor_feedback(run,agent,adopted,key_fix) VALUES(?,?,?,?) '+
    'ON CONFLICT(run,agent) DO UPDATE SET adopted=excluded.adopted,key_fix=excluded.key_fix');
  let changed=0;
  for(const row of d.ratings){
    requireValue(row&&typeof row==='object'&&Object.keys(row).length===3&&ids.includes(row.id)&&
      typeof row.adopted==='boolean'&&typeof row.keyFix==='boolean'&&(!row.keyFix||row.adopted)&&!seen.has(row.id));
    const {id,adopted,keyFix}=row;
    seen.add(id);
    requireValue(r.advisors?.[id]==='ok'&&receipt.get(r.run,id),'只能标记本次实际成功返回的顾问。');
    if(old[id]){
      if(old[id].adopted===adopted&&old[id].keyFix===keyFix)continue;
      requireValue(d.replace===true,'已有不同评价。请核对原记录，明确更正后再写。');
    }
    save.run(r.run,id,+adopted,+keyFix);
    changed++;
  }
  return {run:r.run,stage:r.stage,changed,ratings:ratings(db,r)};
}
function contributionStats(rows){
  const delivered=rows.filter(row=>row.status==='ok');
  const known=delivered.filter(row=>[0,1].includes(row.adopted)&&[0,1].includes(row.keyFix)&&row.keyFix<=row.adopted);
  const adopted=known.filter(row=>row.adopted).length;
  const samples=delivered.filter(row=>!row.invalidDuration&&Number.isSafeInteger(row.ended)&&row.ended>=row.started)
    .map(row=>row.ended-row.started);
  const reviewed=known.length;
  return {
    delivered:delivered.length,reviewed,unreviewed:delivered.length-reviewed,
    adopted:reviewed?adopted:null,keyFix:reviewed?known.filter(row=>row.keyFix).length:null,
    adoptionPercent:reviewed?Math.round(1000*adopted/reviewed)/10:null,
    elapsedMs:{reported:samples.length,unknown:delivered.length-samples.length,
      mean:samples.length?Math.round(samples.reduce((sum,ms)=>sum+ms,0)/samples.length):null},
    feedbackConflicts:delivered.filter(row=>row.feedbackConflict).length
  };
}
module.exports={setup,review,ratings,contributionStats};
