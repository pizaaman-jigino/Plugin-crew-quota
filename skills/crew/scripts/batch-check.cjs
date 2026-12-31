'use strict';
// A purely local reconciliation. There is no CLI, model, journal or file IO
// here. The original checklist is supplied by the host, never by an advisor.
const {requireValue:need}=require('./routing.cjs');
const tag=id=>typeof id==='string'&&/^(?:[A-Za-z][A-Za-z0-9_-]{0,39}|\d{1,9})$/.test(id);
const own=(o,k)=>Object.hasOwn(o,k);
const shape=(obj,keys)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).every(k=>keys.includes(k));
const hint='请提供唯一短编号和逐行核对清单，金额按分传整数。 / Supply unique row IDs and integer minor units.';
function check(data){
  need(shape(data,['action','expected','rows','expectedTotal','ordered'])&&data.action==='checkBatch',hint);
  const {expected,rows,ordered=false}=data;
  const money=own(data,'expectedTotal');
  need(Array.isArray(expected)&&expected.length>0&&expected.every(tag)&&new Set(expected).size===expected.length&&
    Array.isArray(rows)&&typeof ordered==='boolean'&&(!money||Number.isSafeInteger(data.expectedTotal)),hint);
  const wanted=new Set(expected),seen=new Map(),issues={invalid:[],missing:[],unexpected:[],duplicate:[],misplaced:[],flagged:[]};
  let sum=0n,amountsValid=true;
  // Position arrays are one-based. Unknown row text is never reflected.
  for(const [index,row] of rows.entries()){
    const at=index+1;
    const wellFormed=shape(row,['id','amount','flag'])&&tag(row.id)&&(!own(row,'flag')||typeof row.flag==='boolean')&&
      (money?Number.isSafeInteger(row.amount):!own(row,'amount'));
    if(!wellFormed){issues.invalid.push(at);amountsValid=false;continue;}
    const id=row.id;
    if(!wanted.has(id))issues.unexpected.push(at);
    if(seen.has(id))issues.duplicate.push(at);
    else seen.set(id,at);
    if(row.flag===true)issues.flagged.push(at);
    if(ordered&&expected[index]!==id)issues.misplaced.push(at);
    if(money)sum+=BigInt(row.amount);
  }
  for(const [k,id] of expected.entries())if(!seen.has(id))issues.missing.push(k+1);
  const counts=Object.fromEntries(Object.entries(issues).map(([k,v])=>[k,v.length]));
  const problems=Object.values(counts).some(Boolean);
  const complete=amountsValid&&!counts.missing&&!counts.unexpected&&!counts.duplicate;
  const actual=money&&complete?sum:null;
  const difference=actual===null?null:actual-BigInt(data.expectedTotal);
  const ok=!problems&&(!money||difference===0n);
  // Give the host bounded positions to spot-check, not another copy of the data.
  const first=Object.fromEntries(Object.entries(issues).map(([k,v])=>[k,v.slice(0,12)]));
  const samples=[...new Set([1,Math.ceil(rows.length/2),rows.length])].filter(x=>x>0&&x<=rows.length);
  return {scope:'local-checklist',passesChecks:ok,expected:expected.length,received:rows.length,
    counts,positions:first,samples,ordered,
    ...(money?{amounts:{complete,total:actual===null?null:String(actual),difference:difference===null?null:String(difference)}}:{}),
    next:ok?'spot-check':'inspect-exceptions'};
}
module.exports={check};
