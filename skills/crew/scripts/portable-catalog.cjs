'use strict';
const {need,digest}=require('./local-data.cjs');
const files=require('./portable-files.cjs');
const fmt=require('./relay-format.cjs');
const {summary}=require('./portable-format.cjs');
const changed=files.replaced;
const both='请只选一个名字或一个项目编号。';
const incomplete=n=>({state:'incomplete',missing:n||1});
function open(store,dir=store.link){
  const initial=files.names(dir),tree=new Map(),cache=new Map();
  const snapshot=digest(initial);
  function node(project){
    if(!tree.has(project))tree.set(project,{project,found:[],known:new Set(),name:null});
    return tree.get(project);
  }
  for(const item of initial)node(item.project).found.push(item);
  for(const item of store.catalog()){
    const group=node(item.project);
    need(!group.name||group.name===item.name,changed);
    group.name=item.name;group.known.add(item.id);
  }
  function record(item){
    if(!cache.has(item.id)){
      const row=files.readRecord(dir,item.filename);
      need(row.project===item.project&&row.id===item.id,changed);
      cache.set(item.id,row);
    }
    const value=cache.get(item.id);need(value.project===item.project,changed);
    return value;
  }
  function nameOf(group){
    if(!group.name)group.name=record(group.found[0]).name;
    return group.name;
  }
  function check(only,adding=0){
    const after=files.names(dir);
    need(after.length+adding<=files.MAX_RECORDS,'目录不足以保存这批版本。请改用另一个专用目录或单独导出最新摘要。');
    if(!only)need(digest(after)===snapshot,changed);
    else need(digest(after.filter(i=>i.project===only))===digest(initial.filter(i=>i.project===only)),changed);
    // A writer could edit bytes while keeping the old name. Re-read the
    // exact inputs used by the preview immediately before any dependent write.
    if(adding)for(const i of after){
      if(only&&i.project!==only||!cache.has(i.id))continue;
      const r=files.readRecord(dir,i.filename);
      need(r.id===i.id&&r.project===i.project,changed);
    }
  }
  function matches(name,partial=false){
    const n=fmt.norm(name),rows=[];
    for(const group of tree.values()){
      const title=nameOf(group),label=fmt.norm(title);
      if(partial?!label.includes(n):label!==n)continue;
      const visible=new Set(group.found.map(f=>f.id));
      rows.push({project:group.project,name:title,versions:visible.size,
        incomplete:[...group.known].some(id=>!visible.has(id))});
    }
    check();
    return rows.sort((a,b)=>a.project<b.project?-1:a.project>b.project?1:0);
  }
  function choose(query,bound){
    need(query.name===undefined||query.project===undefined,both);
    if(query.name!==undefined){
      const list=matches(query.name);
      if(query.action==='find'||list.length!==1){
        const options=list.length?list:matches(query.name,true);
        return {state:options.length?'choose':'not-found',matches:options};
      }
      return {project:list[0].project};
    }
    need(query.action!=='find',both);
    const id=query.project===undefined?bound?.project:fmt.projectId(query.project);
    return id?{project:id}:{state:'specify-project'};
  }
  function read(project,extra=[],remember=true){
    const group=tree.get(project);
    const index=new Map();
    const prior=group?.found||[];
    for(const item of prior){
      const rec=record(item);
      need(!group.name||rec.name===group.name,changed);
      index.set(item.id,rec);
    }
    check(project);
    const additions=[];
    for(const row of extra){
      need(row.project===project&&(!group?.name||row.name===group.name),changed);
      if(index.has(row.id)){
        need(JSON.stringify(index.get(row.id))===JSON.stringify(row),changed);continue;
      }
      index.set(row.id,row);additions.push(row.id);
    }
    if(group){
      const lost=[...group.known].filter(id=>!index.has(id));
      if(lost.length)return incomplete(lost.length);
    }
    if(!index.size)return {state:'not-found'};
    const rows=[...index.values()],g=fmt.graph(rows);
    if(g.state==='incomplete')return incomplete(g.missing);
    if(!extra.length&&remember)store.remember(rows);
    const wanted=new Set(additions);
    return {...g,project,name:rows[0].name,rows,existing:prior.length,
      // Tip first: a partially delivered multi-record history is incomplete,
      // not a misleading older "latest" record.
      additions:g.ordered.filter(id=>wanted.has(id)).map(id=>index.get(id)),
      stamp:digest([project,prior.map(e=>e.id),[...index.keys()].sort()])};
  }
  function selected(query,bound){
    const choice=choose(query,bound);
    if(choice.state)return choice;
    const g=read(choice.project);
    if(bound?.project===choice.project&&g.name)need(g.name===bound.name,changed);
    return g;
  }
  return {dir,read,selected,check,matches,has:project=>tree.has(project)};
}
function brief(g){
  return {name:g.name,project:g.project,heads:g.heads,versions:g.rows.length};
}
function describe(g,id){return {...summary(g.byId.get(id)),level:g.depth.get(id)};}
function conflict(g){
  return {state:'conflict',...brief(g),choices:g.heads.map(id=>describe(g,id))};
}
function visible(g,query,bound){
  if(!g.rows)return g;
  const common={...brief(g),access:bound?.project===g.project?'current':'reference',authorization:false,historical:true,tip:g.state};
  if(query.action==='history'){
    const start=query.offset??0;
    need(Number.isSafeInteger(start)&&start>=0&&start<g.ordered.length);
    return {...common,state:'history',items:g.ordered.slice(start,start+20).map(id=>describe(g,id)),
      ...(start+20<g.ordered.length?{offset:start+20}:{})};
  }
  if(g.state==='conflict'&&query.action!=='version')return {...common,...conflict(g)};
  const id=query.action==='version'?fmt.checkId(query.revision):g.heads[0];
  need(g.byId.has(id),changed);
  return {...common,state:'reference',...describe(g,id),card:g.byId.get(id).card,latest:g.state==='ready'&&g.heads[0]===id};
}
module.exports={open,brief,visible,conflict};
