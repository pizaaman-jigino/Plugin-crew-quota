'use strict';
// Only explicit feedback on individual, finalized suggestions. This ledger
// never changes task order, receipts, legacy ratings, usage or future routing.
const {randomUUID}=require('node:crypto');
const {need,shape,digest,ticket,confirm}=require('./local-data.cjs');
const outcomes=['effective','ineffective','mixed'];
const members=['agy','claude','dsh','codex',...require('./provider-list.cjs').ids];
const table='crew_point_feedback';
const idPattern=/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/;
const pointPattern=new RegExp('^(?:'+members.join('|')+')\\.(?:[1-9]|1[012])$');
const byPoint=(a,b)=>a.point.localeCompare(b.point,'en',{numeric:true});
function validate(items,allowed,edit=false){
  need(Array.isArray(items)&&items.length<=members.length*12);
  const seen=new Set();
  return items.map(item=>{
    shape(item,edit?['point','state','adopted','outcome','keyFix']:['point','adopted','outcome','keyFix']);
    const {point,state}=item;
    need(typeof point==='string'&&pointPattern.test(point)&&(!allowed||allowed.has(point))&&!seen.has(point),
      '只能标记原讨论中实际收到的条目，同一条只填一次。');
    seen.add(point);
    if(state==='remove'&&edit){shape(item,['point','state']);return {point,state};}
    const patch={point};
    // Shorthand is only for a complete statement ("used and tried"). When
    // the user reports one dimension only, leave every other field alone.
    if(Object.hasOwn(item,'state')){
      shape(item,['point','state','keyFix']);
      need(['adopted','declined',...outcomes].includes(state));
      patch.adopted=state!=='declined';
      patch.outcome=outcomes.includes(state)?state:null;
    }
    for(const key of ['adopted','outcome','keyFix']){
      if(!Object.hasOwn(item,key))continue;
      const value=item[key];
      need(value===null||(key==='outcome'?outcomes.includes(value):typeof value==='boolean'));
      patch[key]=value;
    }
    need(Object.keys(patch).length>1);
    if(!edit){
      need(Object.keys(patch).length===4&&[patch.adopted,patch.outcome,patch.keyFix].some(x=>x!==null));
      need(patch.adopted!==false||patch.outcome===null,'未采用和已实际试过的判断冲突，请先核对。');
    }
    return patch;
  }).sort(byPoint);
}
function previous(db,run){
  const meta=db.prepare('SELECT type FROM sqlite_master WHERE name=?').get(table);
  if(!meta)return {revision:'empty',items:[]};
  need(meta.type==='table');
  const row=db.prepare('SELECT basis,binding,revision,items FROM crew_point_feedback WHERE run=?').get(run);
  if(!row)return {revision:'empty',items:[]};
  need(typeof row.revision==='string'&&idPattern.test(row.revision)&&
    typeof row.basis==='string'&&/^[0-9a-f]{20}$/.test(row.basis)&&
    typeof row.items==='string'&&row.items.length<=20480);
  return {...row,items:validate(JSON.parse(row.items))};
}
function snapshot(r,db){
  need(r&&idPattern.test(r.run)&&['done','verified'].includes(r.stage)&&!r.busy&&r.comparison,
    '请先完成这一轮讨论和核对，再记录建议效果。旧版整轮评价可单独查看。');
  const {index,basis}=require('./decisions.cjs').action({action:'compare',run:r.run},r,db);
  const allowed=new Set(),receipts=[];
  for(const [id,points] of Object.entries(index)){
    need(members.includes(id));
    if(!points.length)continue;
    if(id!=='codex'){
      const row=db.prepare("SELECT a.started,c.ended FROM advisor_reservations a JOIN advisor_counts c "+
        "USING(run,agent,started) WHERE a.run=? AND a.agent=? AND c.status='ok'").get(r.run,id);
      need(row&&Number.isSafeInteger(row.started)&&row.started>0&&Number.isSafeInteger(row.ended)&&
        row.ended>=row.started&&row.ended<=Date.now(),'无法核实原建议的回执和时间，暂不归因。');
      receipts.push([id,row.started,row.ended]);
    }
    points.forEach((_,i)=>allowed.add(id+'.'+(i+1)));
  }
  // Bind saved outcomes as well as in-flight previews to the receipts.
  // The public point map deliberately contains no timestamps or prose.
  const binding=digest(['crew-receipts-v1',basis,receipts]);
  const old=previous(db,r.run);
  need(!old.basis||old.basis===basis&&old.binding===binding,'原讨论的条目或回执已变化，未覆盖旧反馈。');
  validate(old.items,allowed);
  return {basis,binding,allowed,receipts,old};
}
function execute(d,{db,r,current,key}){
  const run=r.run;
  const read=d.action==='effects',preview=d.action==='previewEffects';
  need(read||preview||d.action==='saveEffects');
  shape(d,['action','run',...(read?[]:['basis','items','clear',...(preview?[]:['preview','confirmed'])])]);
  const {basis,binding,allowed,receipts,old}=snapshot(r,db);
  const verified=!r.backup||current()==='verified';
  if(read)return {run,basis,items:old.items,available:[...allowed],current:verified};
  need(d.basis===basis,'请核对原轮次的建议编号。');
  const reset=Object.hasOwn(d,'clear');
  if(reset)need(d.clear===true&&!Object.hasOwn(d,'items'));
  const changes=reset?old.items.map(x=>({point:x.point,state:'remove'})):validate(d.items,allowed,true);
  if(!reset)need(changes.length,'请指明要评价的建议。');
  need(verified||changes.every(x=>x.state==='remove'),'验收后的文件已变化。当前只能撤销旧评价。');
  const map=new Map(old.items.map(x=>[x.point,x])),diff=[];
  for(const item of changes){
    const before=map.get(item.point)||null;
    let after=null;
    if(item.state!=='remove'){
      const next={point:item.point,adopted:null,outcome:null,keyFix:null,...before,...item};
      if([next.adopted,next.outcome,next.keyFix].some(x=>x!==null))after=validate([next],allowed)[0];
    }
    if(digest(before)===digest(after))continue;
    diff.push({point:item.point,before,after});
    if(after)map.set(item.point,after);else map.delete(item.point);
  }
  if(!diff.length){
    need(preview,'反馈已保存或已变化，不重复记账。');
    return {run,basis,ready:false,reason:'unchanged',changed:0};
  }
  const items=[...map.values()].sort(byPoint);
  const values=['point-feedback-v1',key,require('./host.cjs').thread(),run,r.owner.nonce,
    basis,receipts,verified,old,reset,changes];
  if(preview)return {run,basis,ready:true,changed:diff.length,diff,...ticket(values)};
  confirm(d,values);
  db.exec('CREATE TABLE IF NOT EXISTS crew_point_feedback('+
    'run TEXT PRIMARY KEY,basis TEXT NOT NULL,binding TEXT NOT NULL,revision TEXT NOT NULL,items TEXT NOT NULL)');
  // A revision survives removal of the last rating. It invalidates old
  // previews without retaining a previous score, any text or a prompt.
  db.prepare('INSERT INTO crew_point_feedback(run,basis,binding,revision,items) VALUES(?,?,?,?,?) '+
    'ON CONFLICT(run) DO UPDATE SET basis=excluded.basis,binding=excluded.binding,revision=excluded.revision,items=excluded.items')
    .run(run,basis,binding,randomUUID(),JSON.stringify(items));
  return {saved:true,run,basis,changed:diff.length,items};
}
module.exports={execute,snapshot,members,idPattern};
