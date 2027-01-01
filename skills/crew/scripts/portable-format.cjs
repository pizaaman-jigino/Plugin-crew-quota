'use strict';
// One project, one connected immutable revision graph, one current tip.
// A detached copy discloses no ancestor IDs or history.
const {randomUUID}=require('node:crypto');
const {need}=require('./local-data.cjs');
const fmt=require('./relay-format.cjs');
const LIMIT=1024*1024,COUNT=128;
const bad='接力文件格式不符或内容有变化，未导入。请重新选择原件。';
const bounds='单个接力包最多包含 128 版，且不能超过 1 MiB。可以只导出选定的一版。';
const broken='这个包缺少旧版本或同时有多个最新版本。请在原设备核对后重新导出。';
const order=(a,b)=>a.id<b.id?-1:a.id>b.id?1:0;
function check(records){
  need(Array.isArray(records)&&records.length>=1&&records.length<=COUNT,bounds);
  const clean=records.map(r=>fmt.parse(JSON.stringify(r))).sort(order);
  need(new Set(clean.map(r=>r.id)).size===clean.length,bad);
  const graph=fmt.graph(clean);need(graph.state==='ready',broken);
  const tip=graph.byId.get(graph.heads[0]);
  return {records:clean,graph,tip};
}
function encode(records){
  const result=check(records);
  const body={format:'crew-portable',version:1,records:result.records};
  const raw=JSON.stringify({...body,checksum:fmt.sha(JSON.stringify(body))});
  need(Buffer.byteLength(raw)<=LIMIT,bounds);
  return {...result,raw};
}
function decode(raw,{legacy=false}={}){
  need(typeof raw==='string'&&raw.length<=LIMIT&&Buffer.byteLength(raw)<=LIMIT,bounds);
  let x;try{x=JSON.parse(raw);}catch{need(false,bad);}
  if(legacy){
    const rec=fmt.parse(raw);
    need(!rec.parents.length,broken);
    return {...check([rec]),raw};
  }
  fmt.exact(x,['format','version','records','checksum']);
  need(x.format==='crew-portable'&&x.version===1,bad);
  const result=encode(x.records);
  // Canonical byte equality catches duplicate keys as well as altered values.
  need(raw===result.raw,bad);
  return result;
}
function root(name,card){return fmt.make({project:randomUUID(),name,card,parents:[]});}
function selected(records,revision,history){
  const record=records.find(r=>r.id===revision);
  need(record,'找不到指定版本。请核对项目和版本。');
  if(!history)return [record];
  const map=new Map(records.map(r=>[r.id,r])),ids=new Set([record.id]);
  for(const id of ids){
    const row=map.get(id);
    need(row,broken);
    for(const p of row.parents)ids.add(p);
    need(ids.size<=COUNT,bounds);
  }
  return [...ids].map(id=>map.get(id)).sort(order);
}
function summary(rec){return {id:rec.id,at:rec.at,parents:rec.parents};}
function inspect(snapshot,revision){
  const {graph,tip,records}=snapshot;
  const item=revision===undefined?tip:graph.byId.get(fmt.checkId(revision));
  need(item,bad);
  return {state:'reference',access:'reference',authorization:false,historical:true,
    project:item.project,name:item.name,card:item.card,latest:item.id===tip.id,versions:records.length,
    ...summary(item),history:graph.ordered.map(id=>summary(graph.byId.get(id)))};
}
module.exports={LIMIT,COUNT,bad,bounds,broken,encode,decode,check,root,selected,summary,inspect};
