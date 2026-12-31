'use strict';
// Replay the answers locally. No draft on disk, no inference from prose, no provider calls.
const {domains,ids}=require('./preferences.cjs');
const {need}=require('./assignment-store.cjs');
const names=Object.keys(ids),channels=['agy','claude-code'];
const title={
  ideas:'创意与构思 / Ideas',study:'学习讲解 / Learning',research:'调研 / Research',
  design:'设计与表达 / Design and writing',code:'编程 / Code',numbers:'核算 / Numbers',
  review:'审查与查漏 / Auditing',general:'综合事务 / General tasks'
};
function valid(ok){need(ok,'请核对助手、职责和选项。 / Check the advisors, duties and choices.');}
const plain=x=>x!==null&&typeof x==='object'&&Object.getPrototypeOf(x)===Object.prototype;
function shape(obj,keys){valid(plain(obj)&&Object.keys(obj).every(k=>keys.includes(k)));}
function list(values,allowed){
  valid(Array.isArray(values)&&values.every(x=>allowed.includes(x))&&new Set(values).size===values.length);
  return values.slice();
}
function subject(x){
  valid(typeof x==='string'&&x.length<=32&&x.trim()===x&&x.normalize('NFKC')===x&&
    /^[\p{L}]+(?: [\p{L}]+)*$/u.test(x)&&!Object.hasOwn(Object.prototype,x)&&
    !/(?:apikey|token|credential|private key|password|密码|口令|密钥)/i.test(x));
  const low=x.toLowerCase();
  valid(!Object.hasOwn(Object.prototype,low));
  return low;
}
function areas(arr){
  valid(Array.isArray(arr)&&arr.length<=24);
  const values=arr.map(subject);
  valid(new Set(values).size===arr.length);
  return values;
}
function parseRule(x){
  shape(x,['lead','review','never']);
  const lead=list(x.lead||[],[...names,'host']),review=list(x.review||[],names),never=list(x.never||[],names);
  valid(['lead','review','never'].every(k=>!Object.hasOwn(x,k)||Array.isArray(x[k])));
  valid(new Set([...lead,...review,...never]).size===lead.length+review.length+never.length);
  valid(!lead.includes('host')||lead.length===1&&!review.length);
  return {lead,review,never};
}
function ruleset(value){
  valid(plain(value)&&Object.keys(value).length<=32);
  const rules={};
  for(const [key,rule] of Object.entries(value)){
    valid(subject(key)===key);
    rules[key]=parseRule(rule);
  }
  return rules;
}
function step(answers,available,scope,current){
  valid(Array.isArray(answers)&&answers.length<=48);
  let i=0;
  const next=(kind,extra={})=>({ready:false,question:{kind,...extra},position:i+1});
  if(!answers.length)return next('members',{choices:available,previous:current?.pool||[]});
  const pool=list(answers[i++],available);
  valid(pool.length>0);
  let channel;
  const rules={};
  for(const member of pool){
    if(member==='claude'&&scope==='personal'){
      if(i===answers.length)return next('channel',{member,choices:channels,current:current?.channel||'agy'});
      channel=answers[i++];valid(channels.includes(channel));
    }
    const previous=kind=>Object.entries(current?.rules||{}).filter(([,rule])=>rule[kind].includes(member)).map(([area])=>area);
    if(i===answers.length)return next('lead',{member,choices:domains,previous:previous('lead'),optional:['review','never']});
    const answer=answers[i++];
    shape(answer,['lead','advanced']);
    valid(answer.advanced===undefined||typeof answer.advanced==='boolean');
    const seen=new Set();
    for(const kind of answer.advanced?['lead','review','never']:['lead']){
      if(kind!=='lead'&&i===answers.length)return next(kind,{member,choices:domains.filter(k=>!seen.has(k)),previous:previous(kind)});
      const selection=areas(kind==='lead'?answer.lead:answers[i++]);
      for(const key of selection){
        valid(!seen.has(key));seen.add(key);
        (rules[key]??={lead:[],review:[],never:[]})[kind].push(member);
      }
    }
  }
  valid(Object.keys(rules).length<=32);
  for(const [area,rule] of Object.entries(rules)){
    if(rule.lead.length<2)continue;
    if(i===answers.length)return next('priority',{area,choices:rule.lead});
    const order=list(answers[i++],rule.lead);
    valid(order.length===rule.lead.length);
    rule.lead=order;
  }
  valid(i===answers.length);
  return {ready:true,pool,rules,...(channel?{channel}:{})};
}
module.exports={names,channels,title,valid,shape,list,subject,parseRule,ruleset,step};
