'use strict';
// Saved duties can narrow the normal router. No task text is a setting or a permission.
const {ids}=require('./preferences.cjs');
const {valid,subject}=require('./assignment-guide.cjs');
const {need}=require('./assignment-store.cjs');
const known=Object.values(ids);
const convert=names=>names.map(x=>x==='host'?'host':ids[x]);
function pick({profile,input,available,effort,evidence,workload,domain,topics,eligible,manual,route}){
  const {personal,project,assignment:state}=profile;
  const own=personal.rules,local=project.rules;
  const custom=Object.hasOwn(input,'area');
  const key=custom?subject(input.area):domain;
  if(custom)valid(!Object.hasOwn(input,'domain')&&(Object.hasOwn(local,key)||Object.hasOwn(own,key)));
  const specific=Object.hasOwn(local,key);
  const mode=specific||project.mode==='skip'?project.mode:state.base;
  const rule=local[key]||own[key];
  const explicit=manual||route==='all';
  const allAreas=new Set([key,...topics]);
  const blocked=new Set(),checkOnly=new Set();
  for(const area of allAreas){
    for(const entry of [own[area],local[area]])for(const id of convert(entry?.never||[]))blocked.add(id);
    for(const id of convert((local[area]||own[area])?.review||[]))checkOnly.add(id);
  }
  if(specific)for(const id of known)if(!convert(project.pool).includes(id))blocked.add(id);
  if(mode==='legacy'&&!blocked.size&&!checkOnly.size)return;
  if(mode==='offer'&&!blocked.size&&!checkOnly.size&&!custom&&project.mode==='inherit')return;
  const allowed=eligible.filter(id=>!blocked.has(id));
  const lead=convert(rule?.lead||[]),review=convert(rule?.review||[]);
  const choices=allowed.filter(id=>!checkOnly.has(id));
  const plan=(reason,selected=[],details={})=>({
    domain,effort,evidence,reason,selected,skipped:available.filter(id=>!selected.includes(id)),
    metered:selected.includes('dsh'),...(workload!=='normal'?{workload}:{}),
    duties:{scope:specific?'project':'personal',lead:selected.filter(id=>!checkOnly.has(id)),
      review:selected.filter(id=>checkOnly.has(id)),...details}
  });
  const hold=(reason,extra={})=>plan(reason,[],{needsChoice:true,suggestions:choices,options:['host','once','remember'],...extra});
  if(explicit){
    let selected=allowed;
    if(manual){
      need(Array.isArray(input.members)&&input.members.length>0&&input.members.every(x=>allowed.includes(x))&&
        new Set(input.members).size===input.members.length,
        '点名列表中有不可用、已排除或尚未授权的成员。 / An advisor is unavailable, excluded or not approved.');
      selected=input.members;
    }
    if(input.work&&(!selected.some(id=>!checkOnly.has(id))||selected.length<2))return hold('needs-checker');
    return plan(manual?'manual':'all',selected);
  }
  if(mode==='skip')return plan('host-only');
  if(!custom&&!Object.hasOwn(input,'domain')&&(domain==='general'||topics.length>1))return hold('ambiguous');
  if(!rule||!lead.length)return hold('unassigned');
  const first=lead[0],spares=lead.slice(1);
  if(first==='host')return plan('host-only');
  const host=require('./host.cjs').summary(state.channel);
  const self=host.verified&&(host.host==='claude'&&first==='claude'||
    host.family===({gpt:'gpt',agy:'gemini',claude:'claude',dsh:'deepseek'})[first]);
  if(!self&&!choices.includes(first))return hold('preferred-unavailable',{preferred:first,alternates:spares.filter(id=>choices.includes(id))});
  if(self&&blocked.has(first))return hold('excluded');
  const missing=review.filter(id=>!allowed.includes(id));
  if(missing.length)return hold('reviewer-unavailable',{missing});
  if(self){
    if(input.work)return hold('needs-writer');
    return plan(review.length?'assigned':'host-only',review,{hostLead:true});
  }
  if(input.work&&!review.length)return hold('needs-checker');
  return plan('assigned',[first,...review],{alternates:spares.filter(id=>choices.includes(id))});
}
module.exports={pick};
