'use strict';
const {randomUUID}=require('node:crypto');
const {digest,need,shape,line,ticket,confirm}=require('./local-data.cjs');
const hosts=['codex','claude','agy'];
const actions=new Set(['previewHandoff','offerHandoff','handoffs','previewTake','acceptHandoff','cancelHandoff']);
const day=86400000;
function who(){
  const h=require('./host.cjs');
  const host=h.summary().host;
  need(hosts.includes(host));
  return {host,thread:require('./steps.cjs').caller()};
}
function owner(){return {...who(),nonce:randomUUID()};}
function mine(r){
  const legacy=r.work?.thread||r.sequence?.thread;
  if(!r.owner&&!legacy)return true;
  const w=who();
  return (!r.owner||r.owner.host===w.host&&r.owner.thread===w.thread)&&(!legacy||legacy===w.thread);
}
function checkOwner(r){
  need(mine(r),'这项任务由另一个对话负责。请从原对话交接。 / Another chat owns this task. Request a handoff from its owner.');
}
function info(db,r){
  const item=db.prepare("SELECT target,expires,json_extract(record,'$.id') AS id FROM handoffs WHERE run=? AND expires>?").get(r.run,Date.now());
  const own=mine(r);
  return {mine:own,host:r.owner?.host,...(item?{pending:item.target,expires:item.expires,...(own?{offerId:item.id}:{})}:{}),
    ...(r.lastTransfer?{last:r.lastTransfer}:{})};
}
function check(db,r){
  checkOwner(r);
  need(!db.prepare('SELECT 1 FROM handoffs WHERE run=? AND expires>?').get(r.run,Date.now()),
    '正在等待接手。要继续原任务，请先撤回交接。 / Handoff pending. Cancel it before continuing here.');
  return r;
}
function cleanCard(d){
  shape(d,['goal','done','next','limits']);
  return {goal:line(d.goal),done:line(d.done,240),next:line(d.next),...(d.limits===undefined?{}:{limits:line(d.limits)})};
}
function stamp(r,ctx){
  const s=r.sequence,w=r.work;
  need(r.owner||w?.thread||s?.thread,'旧任务没有可核实的原对话，请在原应用继续。 / Unbound older task. Continue in the original app.');
  need(!r.busy&&r.failures<3&&
    (['new','working','editing','advised','needs-check','repair'].includes(r.stage)||
     r.stage==='interrupted'&&s?.hold==='paused-by-user')&&
    !s?.pending&&!w?.intent&&!(w?.published?.length)&&
    !['drafting','incomplete','applying'].includes(w?.phase)&&
    !Object.values(r.advisors||{}).some(x=>['pending','unknown'].includes(x))&&
    !['pending','unknown','planned'].includes(r.dispatch?.dsh?.reviewStatus),
    '请先核对任务。执行中、结果不明、三次失败或已结束的任务不能交接。 / Resolve outstanding work first. Busy, uncertain, locked or finished tasks cannot transfer.');
  const receipts=ctx.db.prepare('SELECT a.agent,c.status,c.started,c.ended FROM advisor_reservations a FULL OUTER JOIN advisor_counts c '+
    'USING(run,agent,started) WHERE run=? ORDER BY a.agent').all(r.run);
  const agents=new Set(receipts.map(x=>x.agent));
  const d=r.dispatch?.dsh;
  const list=Object.keys(r.advisors||{}).filter(x=>['dsh','agy','gpt','claude'].includes(x));
  need(receipts.every(x=>x.agent&&x.ended&&['ok','failed','unavailable','truncated','cancelled'].includes(x.status))&&
    list.every(x=>agents.has(x))&&
    (!d||Number.isSafeInteger(d.completed)&&d.completed>=0&&d.completed<=agents.size&&
      receipts.filter(x=>/^dsh(?:\.\d+)?$/.test(x.agent)&&x.status==='ok').length===d.completed)&&
    (!d?.reviewStatus||['ready','skipped'].includes(d.reviewStatus)||agents.has('dsh.review')),
    '有请求尚未核实，未交接。 / A request is unresolved. No handoff.');
  const steps=require('./steps.cjs');
  const fp=ctx.fingerprint(r);
  need(fp===(r.lastHash??null)&&(!w||steps.unchanged(ctx.root,w.plan))&&(!s||steps.unchanged(ctx.root,s.plan)),
    '文件或测试已变化。请由原对话核对后再交接。 / Files or checks changed. Review in the original chat first.');
  const rows=steps.assertedRows(r,ctx);
  const links=require('./receipt-links.cjs').list(ctx.db,r.run);
  return digest(['transfer-1',ctx.key,r,fp,rows.map(x=>x.final.hash),receipts,...(links.length?[links]:[])]);
}
function compact(r){
  return {stage:r.stage,failures:r.failures,files:r.work?.items?.length,passed:r.sequence?.done.length,
    checks:r.sequence?.plan.total??r.work?.plan.total,unusedReviewExpires:r.dispatch?.dsh?.reviewStatus==='ready'};
}
function setup(db){
  db.exec('CREATE TABLE IF NOT EXISTS handoffs(run TEXT PRIMARY KEY,target TEXT NOT NULL,expires INTEGER NOT NULL,record TEXT NOT NULL);');
  db.prepare('DELETE FROM handoffs WHERE expires<=?').run(Date.now());
}
function execute(d,ctx){
  const {db,key}=ctx,w=who();
  if(d.action==='handoffs'){
    shape(d,['action','offset']);
    const start=d.offset??0;
    need(Number.isSafeInteger(start)&&start>=0);
    const items=db.prepare('SELECT run,record,expires FROM handoffs WHERE target=? AND expires>? ORDER BY rowid DESC LIMIT 17 OFFSET ?').all(w.host,Date.now(),start);
    return {project:key.slice(0,12),items:items.slice(0,16).map(x=>{
      const {from}=JSON.parse(x.record);
      return {run:x.run,from,expires:x.expires};
    }),...(items.length>16?{more:start+16}:{})};
  }
  const r=ctx.read(d.run);
  const common=['action','run'],approval=['preview','confirmed'];
  const row=db.prepare('SELECT * FROM handoffs WHERE run=? AND expires>?').get(r.run,Date.now());
  if(d.action==='cancelHandoff'){
    shape(d,[...common,'confirmed','offerId']);
    checkOwner(r);
    need(row&&d.confirmed===true&&typeof d.offerId==='string'&&JSON.parse(row.record).id===d.offerId,
      '请核对并确认撤回本次交接。 / Check the current offer and confirm its cancellation.');
    db.prepare('DELETE FROM handoffs WHERE run=?').run(r.run);
    r.owner.nonce=randomUUID();
    return {run:r.run,cancelled:true,state:ctx.summary(ctx.save(r))};
  }
  if(d.action==='previewHandoff'||d.action==='offerHandoff'){
    const preview=d.action==='previewHandoff';
    shape(d,[...common,'to','card',...(preview?[]:approval)]);
    checkOwner(r);
    need(!row&&hosts.includes(d.to)&&d.to!==w.host,'请选另一个应用，已有交接需先撤回。 / Choose a different app and cancel any outstanding offer first.');
    const data={run:r.run,from:w.host,to:d.to,card:cleanCard(d.card),progress:compact(r)};
    const signature=stamp(r,ctx),values=['offer',w,signature,data];
    if(preview)return {...data,localOnly:true,expiresInHours:24,...ticket(values)};
    confirm(d,values);
    const expires=Date.now()+day;
    // Old staged tasks already carry the original session digest. Only a verified
    // owner can upgrade that binding. A plain, unbound legacy run is ineligible.
    let finalStamp=signature;
    if(!r.owner){r.owner=owner();ctx.save(r);finalStamp=stamp(r,ctx);}
    const record={...data,stamp:finalStamp,id:randomUUID(),expires};
    db.prepare('INSERT OR REPLACE INTO handoffs(run,target,expires,record) VALUES(?,?,?,?)').run(r.run,d.to,expires,JSON.stringify(record));
    return {run:r.run,to:d.to,expires,pending:true,offerId:record.id};
  }
  const preview=d.action==='previewTake';
  shape(d,[...common,...(preview?[]:approval)]);
  need(row&&row.target===w.host,'此处没有待接手的任务，可能已撤回或过期。 / No active handoff for this app and project.');
  const saved=JSON.parse(row.record);
  need(saved.run===r.run&&saved.to===w.host&&saved.from===r.owner?.host&&saved.expires===row.expires&&
    saved.expires-Date.now()<=day&&saved.stamp===stamp(r,ctx)&&Date.now()<row.expires,
    '交接内容有变或已过期，请重新发起。 / The handoff changed or expired. Request another one.');
  const data={run:r.run,from:saved.from,to:saved.to,card:cleanCard(saved.card),progress:compact(r),expires:row.expires};
  const values=['take',w,saved.id,saved.stamp,data];
  if(preview)return {...data,...ticket(values)};
  confirm(d,values);
  // One SQLite transaction changes ownership. No automatic mode, tool, payment or retry.
  const next=owner();
  r.owner=next;
  if(r.work)r.work.thread=next.thread;
  if(r.sequence)r.sequence.thread=next.thread;
  if(r.stage==='new')r.stage='working';
  delete r.reviewBinding;
  if(r.dispatch?.dsh?.reviewStatus==='ready')r.dispatch.dsh.reviewStatus='skipped';
  r.lastTransfer={from:saved.from,to:w.host,at:Date.now()};
  need(db.prepare('DELETE FROM handoffs WHERE run=? AND target=? AND expires>?').run(r.run,w.host,Date.now()).changes===1);
  ctx.save(r);
  return {...data,accepted:true,stage:r.stage,needsFreshApproval:true};
}
module.exports={actions,owner,info,check,setup,execute};
