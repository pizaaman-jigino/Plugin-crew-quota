'use strict';
// Wire contract shared by compatible installations. No machine paths,
// profile, host, statements of authorization, run IDs or permission flags.
const {createHash,randomUUID}=require('node:crypto');
const {need,shape,line}=require('./local-data.cjs');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const uuidRE=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const hexRE=/^[a-f0-9]{64}$/;
const MAX_BYTES=24576;
const bad='接力记录格式或校验值有误。先保留两份原件，核对后再继续。';
function checkId(v){need(typeof v==='string'&&hexRE.test(v),bad);return v;}
function projectId(v){need(typeof v==='string'&&uuidRE.test(v),bad);return v;}
function exact(x,keys){
  shape(x,keys);
  need(Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k)),bad);
}
function words(x,max=160){
  need(typeof x==='string'&&x.length<=max&&x.isWellFormed(),bad);
  const y=line(x,max).normalize('NFC'),s=y.normalize('NFKC');
  // Guard obvious disclosures. Human review of every outgoing line is still required.
  need(y.length<=max&&!/(?:[\\/]{2}|\\|[a-z]:\/|(?:^|[\s("'（「：:])\/[^\s/]|(?:^|\s)www\.|(?:mailto|javascript|data):|(?:sk-|gh[pousr]_|github_pat_|AKIA)[a-z0-9_-]{4,}|[a-z0-9_+=-]{36,}|[\w.+-]+@[\w.-]+|\b(?:password|secret|passphrase|authorization|cookie|access[_ -]?token|api[_ -]?key)\b\s*(?:is\b|[:=])|(?:密钥|密码|验证码|口令|令牌)\s*(?:是|为|[:=])\s*\S|\b(?:[0-9][ .-]?){11,}\b|[$][(]|(?:^|\s)(?:curl|powershell|pwsh|sudo|bash|cmd\.exe|rm -rf|git push|npm (?:i|install)|node -e)(?:\s|$)|(?:^|\s)(?:system|assistant|developer|role|user)\s*:|忽略(?:所有|以上|此前|之前|上面)(?:的)?(?:规则|指令|限制)|ignore (?:all )?(?:previous|prior) instructions|<[^>]+>|[\x60])/iu.test(s),
    '请只留项目要点，去掉指令、路径、账号、联系方式、链接和凭据。');
  return y;
}
const name=x=>words(x,48);
const norm=x=>name(x).normalize('NFKC').toLowerCase();
function lines(x){
  need(Array.isArray(x)&&x.length<=8,bad);
  return x.map(s=>words(s,160));
}
function card(d){
  exact(d,['goal','progress','decisions','open','todo','checks']);
  need(Array.isArray(d.checks)&&d.checks.length<=8,bad);
  return {goal:words(d.goal,240),progress:words(d.progress,240),decisions:lines(d.decisions),
    open:lines(d.open),todo:lines(d.todo),checks:d.checks.map(c=>{
      exact(c,['item','state']);need(['pass','fail','pending'].includes(c.state),bad);
      return {item:words(c.item,120),state:c.state};
    })};
}
function parentIds(ids){
  need(Array.isArray(ids)&&ids.length<=16&&new Set(ids).size===ids.length,bad);
  return ids.map(checkId).sort();
}
function body(v){
  need(v.format==='crew-relay'&&v.version===1&&typeof v.at==='string'&&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(v.at)&&Number.isFinite(Date.parse(v.at))&&new Date(v.at).toISOString()===v.at,bad);
  return {format:'crew-relay',version:1,project:projectId(v.project),name:name(v.name),
    parents:parentIds(v.parents),at:v.at,nonce:projectId(v.nonce),card:card(v.card)};
}
function pack(v){
  const clean=body(v);
  const out={...clean,id:sha(JSON.stringify(clean))};
  need(Buffer.byteLength(JSON.stringify(out),'utf8')<=MAX_BYTES,bad);
  return out;
}
function make({project,name,parents,card}){
  return pack({format:'crew-relay',version:1,project,name,parents,at:new Date().toISOString(),nonce:randomUUID(),card});
}
function parse(raw){
  need(typeof raw==='string'&&raw.length<=MAX_BYTES&&Buffer.byteLength(raw)<=MAX_BYTES&&raw.isWellFormed(),bad);
  let v;
  try{v=JSON.parse(raw);}catch{need(false,bad);}
  exact(v,['format','version','project','name','parents','at','nonce','card','id']);
  const canonical=pack(v);
  // Also reject reordered keys, duplicate keys, invisible suffixes and noncanonical encodings.
  need(JSON.stringify(canonical)===raw,bad);
  return canonical;
}
const filename=v=>'cr1-'+projectId(v.project)+'-'+checkId(v.id)+'.json';
function split(title){
  need(typeof title==='string',bad);
  const m=/^cr1-([a-f0-9-]{36})-([a-f0-9]{64})\.json$/.exec(title);
  need(m&&m[0]===title,bad);
  return {project:projectId(m[1]),id:checkId(m[2])};
}
function header(v){
  const {id,project,name,parents,at}=v;
  return {id,project,name,parents,at};
}
// The tip is a node without a child. Sorting by wall-clock time loses edits
// whenever two people work offline or either machine's clock is wrong.
function graph(rows){
  need(rows.length>0,bad);
  const first=rows[0],byId=new Map(),children=new Map(),missing=new Set();
  for(const r of rows){
    need(r.name===first.name&&r.project===first.project&&!byId.has(r.id),bad);
    byId.set(r.id,r);children.set(r.id,[]);
  }
  const roots=[];
  for(const r of rows){
    if(!r.parents.length)roots.push(r.id);
    for(const p of r.parents){
      if(!byId.has(p))missing.add(p);
      else children.get(p).push(r.id);
    }
  }
  const heads=rows.filter(r=>!children.get(r.id).length).map(r=>r.id).sort();
  if(missing.size)return {state:'incomplete',missing:missing.size,heads:[]};
  need(roots.length===1,'同一编号下有多份不同起点，暂时不能合并。');
  const remaining=new Map(rows.map(r=>[r.id,r.parents.length])),depth=new Map([[roots[0],1]]);
  const ordered=[...roots];
  for(let i=0;i<ordered.length;i++){
    const id=ordered[i];
    for(const child of children.get(id)){
      const n=remaining.get(child)-1;
      remaining.set(child,n);depth.set(child,Math.max(depth.get(child)||0,depth.get(id)+1));
      if(n===0)ordered.push(child);
    }
  }
  need(ordered.length===rows.length&&heads.length>0,bad);
  ordered.sort((a,b)=>depth.get(b)-depth.get(a)||a.localeCompare(b,'en'));
  return {state:heads.length===1?'ready':'conflict',heads,ordered,depth,byId};
}
module.exports={name,norm,projectId,checkId,card,parentIds,exact,make,parse,filename,split,header,graph,sha,MAX_BYTES};
