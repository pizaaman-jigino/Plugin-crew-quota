'use strict';
// Fixed, local calculations only. No expression strings, executable input,
// paths, callbacks, external tools, permissions or agreement scores.
const {need,shape}=require('./local-data.cjs');
const integer=n=>Number.isSafeInteger(n)&&n>=0;
function budget(d){
  shape(d,['kind','limit','lines']);
  need(integer(d.limit)&&Array.isArray(d.lines)&&d.lines.length>0&&d.lines.length<=500,
    '请用相同的最小单位提供整数预算和开销。');
  let sum=0n;
  for(const row of d.lines){
    shape(row,['qty','unit']);
    need(integer(row.qty)&&row.qty>0&&integer(row.unit),'数量要用正整数，单价要用非负整数。');
    sum+=BigInt(row.qty)*BigInt(row.unit);
  }
  const balance=BigInt(d.limit)-sum;
  return {scope:'given-amounts',lines:d.lines.length,total:String(sum),limit:String(d.limit),
    remaining:String(balance),overBy:String(balance<0n?-balance:0n),within:balance>=0n};
}

// Edges encode changes between complete states. A reachable cycle in this
// graph does not prove a loop in the game. A counter or exit may be missing.
function cycle(d){
  shape(d,['kind','start','edges']);
  const valid=x=>Number.isSafeInteger(x)&&x>=0&&x<=1e6;
  need(valid(d.start)&&Array.isArray(d.edges)&&d.edges.length<=500,
    '请给完整状态编号，并提供可走的路径。');
  const map=new Map();
  for(const [i,pair] of d.edges.entries()){
    need(Array.isArray(pair)&&pair.length===2&&pair.every(valid));
    const [from,to]=pair;
    if(!map.has(from))map.set(from,[]);
    map.get(from).push({to,line:i+1});
  }
  // Only a back edge to an ancestor closes a path. Two branches converging
  // on a visited node is not a cycle. Return input positions as witnesses.
  const active=new Map(),visited=new Set(),path=[];
  function walk(node){
    if(active.has(node)){
      const i=active.get(node);
      return {entry:path.slice(0,i),repeat:path.slice(i)};
    }
    if(visited.has(node))return;
    active.set(node,path.length);visited.add(node);
    for(const edge of map.get(node)||[]){
      path.push(edge.line);
      const found=walk(edge.to);
      if(found)return found;
      path.pop();
    }
    active.delete(node);
  }
  const witness=walk(d.start);
  return {scope:'given-transitions',reachableCycle:!!witness,...(witness||{})};
}
// Inspect an already accepted test in the same project and original chat.
// The caller supplies only a run and ordinal. Never execute a stored command,
// replay a test, or print arguments. A stale test cannot support a new claim.
function prior(d,lookup){
  shape(d,['kind','run','item']);
  need(typeof lookup==='function'&&typeof d.run==='string'&&Number.isSafeInteger(d.item)&&d.item>0&&d.item<=8);
  const r=lookup(d.run),result={scope:'recorded-test',item:d.item,rerun:false};
  if(r.stage==='outdated'||r.backup?.changedSinceCheckpoint||r.backup?.conflicts?.length)
    return {...result,state:'changed'};
  const last=r.checks?.at(-1),one=last?.results?.[d.item-1];
  if(r.stage!=='verified'||!r.backup?.sealed||!last?.passed||last.changedDuringCheck||
    !one?.ok||one.exitCode!==0||one.reason!=='passed'||!Array.isArray(one.command))
    return {...result,state:'unverified'};
  const [cmd,...args]=one.command;
  let tests=[];
  if((cmd==='node'||cmd==='node.exe'||cmd===process.execPath)&&args[0]==='--test')
    tests=args.slice(1);
  else if(/^python3?(?:\.exe)?$/.test(cmd)&&args[0]==='-m'&&['pytest','unittest'].includes(args[1]))
    tests=args.slice(2).filter(p=>p!=='-q');
  const name=s=>s.replaceAll('\\','/').replace(/^\.\//,'');
  const tracked=new Set(r.backup.files.map(name));
  if(!tests.length||tests.some(p=>typeof p!=='string'||!tracked.has(name(p))))
    return {...result,state:'not-covered'};
  return {...result,state:'current',time:last.time,tracked:tracked.size};
}
function check(d,lookup){
  if(d?.kind==='test')return prior(d,lookup);
  if(d?.kind==='budget')return budget(d);
  if(d?.kind==='cycle')return cycle(d);
  if(d?.kind==='list'){
    shape(d,['kind','expected','rows','expectedTotal','ordered']);
    const {kind,...list}=d;
    return require('./batch-check.cjs').check({action:'checkBatch',...list});
  }
  need(false,'本机可检查预算、状态循环或清单，其他疑点请核对原资料。');
}
module.exports={check};
