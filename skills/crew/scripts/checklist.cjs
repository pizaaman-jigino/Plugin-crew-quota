'use strict';
// The reviewer writes data, never executable tests, paths, selectors, or regexes.
const {isDeepStrictEqual}=require('node:util');
const {requireValue:need}=require('./routing.cjs');
const unsafe=/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202A-\u202E\u2066-\u2069]|\b(?:https?|file):\/\/|(?:^|[\s"'])[a-z]:[\\/]|[\w.+-]+@[\w.-]+\.[a-z]{2,}/iu;
const clean=(x,max=320)=>typeof x==='string'&&x.length>0&&x.length<=max&&x.isWellFormed()&&!unsafe.test(x);
const literal=x=>typeof x==='boolean'||x===null||Number.isSafeInteger(x)||clean(x);
const isObject=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
function keys(value,expected){
  need(isObject(value)&&Object.keys(value).length===expected.length&&expected.every(k=>Object.hasOwn(value,k)),
    '交付项与分工不一致。');
}
// JSON.parse alone accepts duplicate object keys. Detect both literal and
// escaped duplicates, including those nested inside the generated JSON files.
function json(text){
  const result=JSON.parse(text),stack=[];
  for(const m of text.matchAll(/"(?:[^"\\]|\\.)*"\s*:?|[[\]{}]/gu)){
    const x=m[0];
    if(x==='['||x==='{'){stack.push(new Set());need(stack.length<=64);}
    else if(x===']'||x==='}')stack.pop();
    else if(x.endsWith(':')){
      const k=JSON.parse(x.slice(0,-1)),seen=stack.at(-1);
      need(seen&&!seen.has(k),'交付内容含重复键。');seen.add(k);
    }
  }
  return result;
}
function validate(rules){
  need(Array.isArray(rules)&&rules.length>=1&&rules.length<=12,'每项须提供 1 至 12 条明确的核对条件。');
  const seen=new Set();
  let positive=false;
  for(const rule of rules){
    need(Array.isArray(rule));
    const [op,a,b]=rule,identity=JSON.stringify(rule);
    need(!seen.has(identity),'核对条件不可重复。');seen.add(identity);
    if(op==='json'){
      need(rule.length===3&&clean(a,90)&&/^[\p{L}\d_-]+(?:\.[\p{L}\d_-]+)*$/u.test(a)&&
        !a.split('.').some(k=>['__proto__','constructor','prototype'].includes(k))&&literal(b));
    }else{
      need(rule.length===2&&['has','lacks','equals','lines'].includes(op));
      if(op==='lines')need(Number.isSafeInteger(a)&&a>0&&a<=10000);
      else need(clean(a,op==='equals'?1024:320)&&a.trim().length>0);
    }
    if(op==='json'||op==='equals'||(op==='has'&&/[\p{L}\p{N}]/u.test(a)))positive=true;
  }
  need(positive,'验收须至少包含一条正向内容核对。');
  return rules;
}
function judge(text,rules){
  const failed=[];
  let value,parsed=false;
  validate(rules).forEach(([op,a,b],i)=>{
    let ok;
    if(op==='has')ok=text.includes(a);
    if(op==='lacks')ok=!text.includes(a);
    if(op==='equals')ok=text===a;
    if(op==='lines')ok=text.trimEnd().split(/\r?\n/).length===a;
    if(op==='json'){
      try{
        if(!parsed){value=json(text);parsed=true;}
        let cur=value;
        for(const k of a.split('.')){
          if(cur===null||typeof cur!=='object'||!Object.hasOwn(cur,k))throw Error();
          cur=cur[k];
        }
        ok=isDeepStrictEqual(cur,b);
      }catch{ok=false;}
    }
    if(!ok)failed.push(i+1);
  });
  return {count:rules.length,passed:!failed.length,failed};
}
module.exports={validate,judge,clean,keys,json};
