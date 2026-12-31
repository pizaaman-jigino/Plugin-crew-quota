'use strict';
const prefs=require('./preferences.cjs'),store=require('./assignment-store.cjs');
const {valid,shape,list,subject,parseRule,ruleset,step,channels,names}=require('./assignment-guide.cjs');
const {need,sha,stale}=store;
function layer(scope){
  return {mode:'inherit',pool:[...names],rules:{},...(scope==='personal'?{channel:'agy'}:{})};
}
function validate(data,scope){
  const own=scope==='personal';
  shape(data,[...Object.keys(layer(scope)),'efficiency','geminiMode']);
  if(Object.hasOwn(data,'geminiMode'))valid(require('./gemini-policy.cjs').modes.includes(data.geminiMode));
  if(Object.hasOwn(data,'efficiency'))valid(require('./efficiency.cjs').modes.includes(data.efficiency));
  valid(['inherit','set','skip'].includes(data.mode)&&(!own||channels.includes(data.channel)));
  const pool=list(data.pool,names),rules=ruleset(data.rules);
  valid(data.mode==='set'||Object.keys(rules).length===0);
  valid(data.mode==='set'||pool.length===names.length);
  for(const {lead,review} of Object.values(rules))list([...lead,...review],[...pool,'host']);
  return {mode:data.mode,pool,rules,...(own?{channel:data.channel}:{}),...(data.efficiency?{efficiency:data.efficiency}:{}),
    ...(data.geminiMode?{geminiMode:data.geminiMode}:{})};
}
function combine(state){
  const personal=state.personal||layer('personal'),project=state.project||layer('project');
  const pool=state.settings.advisors.filter(name=>personal.pool.includes(name));
  const legacy=state.saved?'legacy':'offer';
  const base=personal.mode==='inherit'?legacy:personal.mode;
  const setup=project.mode==='inherit'?base:project.mode;
  const channel=personal.channel;
  const offerGuide=setup==='offer'||setup==='legacy'&&!Object.keys(state.settings.roles).length;
  const efficiency=project.efficiency||personal.efficiency||'balanced';
  const efficiencySource=project.efficiency?'project':personal.efficiency?'personal':'default';
  const geminiMode=project.geminiMode||personal.geminiMode||'creative';
  const geminiSource=project.geminiMode?'project':personal.geminiMode?'personal':'default';
  return {...state,personal,project,assignment:{setup,base,channel,pool,offerGuide,efficiency,efficiencySource,geminiMode,geminiSource}};
}
function profile(){return combine(store.readBoth(validate));}
function show(s){
  return {personal:s.personal,project:s.project,setup:s.assignment.setup,offerGuide:s.assignment.offerGuide,channel:s.assignment.channel,
    available:s.settings.advisors,legacyRoles:s.settings.roles,version:s.version,
    efficiency:s.assignment.efficiency,efficiencySource:s.assignment.efficiencySource,
    geminiMode:s.assignment.geminiMode,geminiSource:s.assignment.geminiSource};
}
function proposal(s,req){
  const {action,scope='personal',changes}=req;
  shape(req,['action','changes','scope',...(action==='save'?['token']:[])]);
  valid(['personal','project'].includes(scope));
  const own=scope==='personal',current=s[scope];
  const available=own?s.settings.advisors:s.assignment.pool;
  const type=changes?.type;
  let next={...current,rules:{...current.rules}};
  switch(type){
    case 'guide':{
      shape(changes,['type','answers']);
      const progress=step(changes.answers,available,scope,current);
      if(!progress.ready)return {...progress,scope};
      const {pool,rules,channel}=progress;
      next={...current,mode:'set',pool,rules,...(channel?{channel}:{})};
      break;
    }
    case 'gemini':
      shape(changes,['type','mode']);
      if(changes.mode==='inherit')delete next.geminiMode;
      else{valid(require('./gemini-policy.cjs').modes.includes(changes.mode));next.geminiMode=changes.mode;}
      break;
    case 'efficiency':
      shape(changes,['type','mode']);
      if(changes.mode==='inherit')delete next.efficiency;
      else{valid(require('./efficiency.cjs').modes.includes(changes.mode));next.efficiency=changes.mode;}
      break;
    case 'channel':
      shape(changes,['type','channel']);valid(own&&channels.includes(changes.channel));
      next.channel=changes.channel;
      break;
    case 'rule':{
      shape(changes,['type','area','rule']);
      const key=subject(changes.area);
      if(changes.rule===null){
        valid(Object.hasOwn(current.rules,key));
        delete next.rules[key];
        if(!own&&!Object.keys(next.rules).length)next=layer(scope);
      }else{
        const rule=parseRule(changes.rule);
        list([...rule.lead,...rule.review],[...available,'host']);
        if(own&&current.mode==='inherit'){
          // Preserve explicitly configured old domains when adding a single new duty.
          for(const [k,name] of Object.entries(s.settings.roles))
            if(name==='host'||available.includes(name))next.rules[k]=parseRule({lead:[name]});
        }
        next.mode='set';
        next.rules[key]=rule;
      }
      break;
    }
    case 'skip':
    case 'reset':
      shape(changes,['type']);
      next={...layer(scope),mode:type==='skip'?'skip':'inherit',...(own?{channel:current.channel}:{})};
      break;
    default:valid(false);
  }
  if(type!=='efficiency'&&current.efficiency)next.efficiency=current.efficiency;
  if(type!=='gemini'&&current.geminiMode)next.geminiMode=current.geminiMode;
  next=validate(next,scope);
  if(!own)for(const [area,rule] of Object.entries(next.rules)){
    const deny=s.personal.rules[area]?.never||[];
    valid([...rule.lead,...rule.review].every(m=>m==='host'||available.includes(m)&&!deny.includes(m)));
  }
  const token=sha(JSON.stringify(['preview-1',s.version,scope,type,next]));
  return {ready:true,scope,before:current,after:next,token};
}
function command(req){
  shape(req,['action','changes','scope','token']);
  const state=profile();
  if(req.action==='show'){shape(req,['action']);return show(state);}
  valid(req.action==='preview'||req.action==='save');
  const p=proposal(state,req);
  if(req.action==='preview')return p;
  need(p.ready&&req.token===p.token,stale);
  return {...show(store.commit(p.scope,p.after,state,profile)),saved:true};
}
module.exports={profile,command};
