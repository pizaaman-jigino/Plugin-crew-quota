'use strict';
// Only reached from --relay. No provider adapter, access to running tasks,
// automatic continuation, Google credentials, CLI subprocess or network.
const {randomUUID}=require('node:crypto');
const {need,shape,digest,ticket,confirm}=require('./local-data.cjs');
const host=require('./host.cjs'),fmt=require('./relay-format.cjs');
const files=require('./relay-files.cjs'),store=require('./relay-store.cjs');
const exact=fmt.exact,stale=files.mismatch;
const offline='还没设置接力。只在本人要求时选择专用的私人文件夹。';
const busy='上次已生成接力文件。先查是否送达，别重复上传。';
const ambiguous='请明确项目。首次绑定前请先核对项目名字和进度。';
const status=(st,key)=>({connected:!!st?.link,folder:st?.link?{id:st.link.id,title:st.link.title}:null,
  current:st?.bound(key)||null,pending:st?.waiting(key)?.id||null});
function identity(){
  return {session:host.thread(),key:require('./project.cjs').projectKey(process.cwd())};
}
function action(d,scope,st){
  const {session,key}=scope;
  const commit=d.action==='commit',edit=commit||d.action==='preview';
  const change=edit?d.change:null,op=change?.op;
  if(edit)shape(change,['op','folder','name','project','card','base','heads','revision','separate','id']);
  const bound=st?.bound(key),pending=st?.waiting(key);
  function approve(proposal,stamp,fn){
    const basis=['crew-relay/v1',session,key,st?.link||null,bound||null,pending?digest(pending):null,proposal,stamp];
    if(!commit)return {state:'preview',proposal,...ticket(basis)};
    confirm(d,basis);st.spend(d.preview);
    return fn();
  }
  const editFields=['action','change',...(commit?['preview','confirmed']:[])];
  if(d.action==='show'){
    exact(d,['action']);return status(st,key);
  }
  if(op==='connect'){
    exact(d,editFields);exact(change,['op','folder']);
    const selected=files.folder(change.folder);
    need(!st?.link,'已设置私人目录。要换位置，请先明确断开原目录。');
    return approve({op,folder:selected},null,()=>{
      st.connect({...selected,instance:randomUUID()});
      return {state:'connected',folder:selected};
    });
  }
  need(st?.link,offline);
  if(op==='disconnect'||op==='unbind'||op==='discard'){
    exact(d,editFields);
    exact(change,op==='discard'?['op','id']:['op']);
    if(op==='discard')need(pending&&change.id===pending.id,stale);
    else need(!pending,busy);
    if(op==='unbind')need(bound,ambiguous);
    return approve({op,folder:st.link.title,current:bound?.name||null,id:pending?.id||null},null,()=>{
      if(op==='disconnect')st.disconnect();
      if(op==='unbind')st.unbind(key);
      if(op==='discard'){
        files.localFile(st.root,pending,true);st.settled(key);
      }
      return {state:{disconnect:'disconnected',unbind:'unbound',discard:'discarded'}[op],cloudChanged:false};
    });
  }
  const read=['resume','history','version','find'].includes(d.action);
  need(edit||read||d.action==='receipt'||d.action==='upload');
  if(edit)exact(d,[...editFields,'frame']);
  else if(read)shape(d,['action','frame','name','project',...(d.action==='version'?['revision']:[]),...(d.action==='history'?['offset']:[])]);
  else exact(d,['action','frame','id']);
  const frame=d.frame;
  shape(frame,['folder','files','complete','wires']);
  const folder=files.match(frame.folder,st.link);
  const entries=files.inventory(frame.files,frame.complete,folder);
  const wires=frame.wires===undefined?[]:frame.wires;
  need(Array.isArray(wires)&&wires.length<=64);
  const docs=new Map();
  for(const raw of wires){
    const doc=files.validate(raw,entries);need(!docs.has(doc.id));
    docs.set(doc.id,doc);st.remember(doc,entries.get(doc.id));
  }
  const index=st.index();
  for(const [id,entry] of entries){
    const seen=index.get(id);
    need(!seen||seen.project===entry.project&&seen.sha===entry.sha&&seen.size===entry.size,stale);
  }
  function fetch(ids){
    return {state:'fetch',files:ids.slice(0,8).map(id=>{
      const x=entries.get(id);
      need(x,stale);return {id,driveId:x.driveId,title:fmt.filename(x)};
    })};
  }
  function needed(ids){const list=ids.filter(id=>!docs.has(id));return list.length?fetch(list):null;}
  const buckets=new Map();
  for(const e of [...entries.values(),...index.values()]){
    let g=buckets.get(e.project);
    if(!g){g={ids:new Set(),name:null,missing:0};buckets.set(e.project,g);}
    if(!g.ids.has(e.id)&&!entries.has(e.id))g.missing++;
    g.ids.add(e.id);
    if(index.has(e.id)){
      const n=index.get(e.id).name;
      need(g.name===null||g.name===n,stale);
      g.name=n;
    }
  }
  function unnamed(){
    const request=[];
    for(const g of buckets.values())if(!g.name){
      const id=[...g.ids].find(id=>entries.has(id));if(id)request.push(id);
    }
    return request.length?fetch(request):null;
  }
  function candidates(name,partial=false){
    const query=fmt.norm(name);
    return [...buckets.entries()].filter(([,g])=>g.name&&(partial?fmt.norm(g.name).includes(query):fmt.norm(g.name)===query))
      .map(([project,g])=>({project,name:g.name,versions:g.ids.size,incomplete:g.missing>0}))
      .sort((a,b)=>a.project.localeCompare(b.project));
  }
  function listFor(project){
    const g=buckets.get(project);
    if(!g||g.missing)return {state:'incomplete',missing:g?.missing||1};
    const unknown=[...g.ids].filter(id=>!index.has(id));
    if(unknown.length)return fetch(unknown);
    return fmt.graph([...g.ids].map(id=>index.get(id)));
  }
  const summary=(project,g)=>({project,name:buckets.get(project).name,heads:g.heads,versions:g.ordered.length});
  const simple=(id,g)=>({id,at:index.get(id).at,parents:index.get(id).parents,level:g.depth.get(id)});
  const outgoing=(item,send)=>({state:send?'upload':'staged',id:item.id,project:item.project,folder:folder.id,
    title:fmt.filename(item),sha256:item.sha,size:item.size,...(send?{file:files.localFile(st.root,item)}:{})});
  function validateParents(item){
    if(item.parents.length){
      const g=listFor(item.project);
      if(g.state==='fetch')return g;
      need(g.heads&&digest(g.heads)===digest(item.parents),stale);
    }else{
      const req=unnamed();if(req)return req;
      need(digest(candidates(item.name))===item.duplicates,stale);
    }
  }
  if(op==='retry'){
    exact(change,['op','id']);
    need(pending?.offered===true&&pending.id===change.id,stale);
    need(!entries.has(pending.id),'目录里已经有这条记录，请核对回执，不要再发。');
    const wait=validateParents(pending);if(wait)return wait;
    const contents=files.localFile(st.root,pending,false,true);
    return approve({op,id:pending.id,project:pending.project,name:pending.name,card:contents,
      sha256:pending.sha,size:pending.size},pending.parents,()=>{
      const updated={...pending,session,offered:false,approval:digest(d.preview),expires:Number(d.preview.split('.')[0])+600000};
      st.mark(key,updated);return outgoing(updated,false);
    });
  }
  if(d.action==='receipt'||d.action==='upload'){
    need(pending&&pending.id===d.id,stale);
    const item=entries.get(d.id);
    if(!item){
      if(d.action==='receipt'||pending.offered)return {state:'unconfirmed',id:d.id,autoRetry:false};
      need(pending.session===session,'请回原对话核实本次上传，或放弃本机暂存。');
      need(pending.expires>Date.now()&&pending.expires<=Date.now()+600000,'上传确认已过期，请核对云端后放弃过期暂存，再重新确认。');
      const wait=validateParents(pending);if(wait)return wait;
      st.mark(key,{...pending,offered:true});
      return outgoing(pending,true);
    }
    need(item.sha===pending.sha&&item.project===pending.project&&item.size===pending.size,stale);
    const needDoc=needed([d.id]);if(needDoc)return needDoc;
    const g=listFor(pending.project);
    if(g.state==='fetch'||g.state==='incomplete')return g;
    need(!bound||bound.project===pending.project,stale);
    if(!bound)st.bind(key,{project:pending.project,name:pending.name});
    files.localFile(st.root,pending,true);st.settled(key);
    return {state:'recorded',id:d.id,...summary(pending.project,g),tip:g.state,
      latest:g.heads.length===1&&g.heads[0]===d.id};
  }
  function publish(proposal,project,parents,duplicates=null){
    const revision=fmt.make({project,name:proposal.name,parents,card:proposal.card});
    const item=files.stage(st.root,revision);
    st.stage(key,{...item,session,offered:false,duplicates,approval:digest(d.preview),expires:Number(d.preview.split('.')[0])+600000});
    return outgoing(item,false);
  }
  if(edit)need(!pending,busy);
  if(op==='new'){
    shape(change,['op','name','card','separate']);
    need(!bound,'本目录已对应一个项目。要另开项目，请先选择其他工程目录，或明确解除原对应关系。');
    const name=fmt.name(change.name),body=fmt.card(change.card);
    const req=unnamed();if(req)return req;
    const matches=candidates(name);
    if(matches.length&&change.separate!==true)return {state:'choose',matches};
    need(change.separate===undefined||change.separate===true);
    const proposal={op,name,card:body,separate:!!change.separate};
    return approve(proposal,matches,()=>publish(proposal,randomUUID(),[],digest(matches)));
  }
  let project;
  if(read){
    need(!(d.project!==undefined&&d.name!==undefined));
    if(d.name!==undefined){
      const name=fmt.name(d.name);
      const req=unnamed();if(req)return req;
      const matches=candidates(name);
      if(matches.length!==1||d.action==='find'){
        const options=matches.length?matches:candidates(name,true);
        return {state:options.length?'choose':'not-found',matches:options};
      }
      project=matches[0].project;
    }else{
      need(d.action!=='find',ambiguous);
      project=d.project===undefined?bound?.project:fmt.projectId(d.project);
      if(!project)return {state:'specify-project'};
    }
  }else if(op==='bind'){
    exact(change,['op','project']);
    need(!bound,'本机工程已经有对应项目，不能直接替换。');
    project=fmt.projectId(change.project);
  }else{
    need(['save','merge','restore'].includes(op)&&bound,ambiguous);
    need(change.project===bound.project,stale);
    project=bound.project;
  }
  if(!buckets.has(project)&&project!==bound?.project)return {state:'not-found'};
  const g=listFor(project);
  if(g.state==='fetch'||g.state==='incomplete')return g;
  const result=summary(project,g);
  if(bound?.project===project)need(bound.name===result.name,stale);
  const current=g.heads[0];
  if(read){
    const common={...result,access:bound?.project===project?'current':'reference',historical:true,authorization:false,
      pending:!!st.pending(project),tip:g.state};
    if(d.action==='history'){
      const start=d.offset===undefined?0:d.offset;
      need(Number.isSafeInteger(start)&&start>=0&&start<g.ordered.length);
      return {...common,state:'history',versions:g.ordered.length,
        items:g.ordered.slice(start,start+20).map(id=>simple(id,g)),...(start+20<g.ordered.length?{offset:start+20}:{})};
    }
    if(d.action==='resume'&&g.state==='conflict')return {state:'conflict',...common,choices:g.heads.map(id=>simple(id,g))};
    const id=d.action==='version'?fmt.checkId(d.revision):current;
    need(g.byId.has(id),stale);
    return needed([id])||{state:'reference',...common,...simple(id,g),card:docs.get(id).card,
      latest:g.state==='ready'&&current===id};
  }
  need(!st.pending(project),busy);
  if(g.state==='conflict'&&op!=='merge')return {state:'conflict',...result};
  if(op==='bind'){
    const req=needed([current]);if(req)return req;
    return approve({op,project,name:result.name,base:current,card:docs.get(current).card},g.heads,()=>{
      st.bind(key,{project,name:result.name});return {state:'bound',project,name:result.name};
    });
  }
  if(op==='merge'){
    exact(change,['op','project','heads','card']);
    need(g.state==='conflict'&&digest(fmt.parentIds(change.heads))===digest(g.heads),stale);
  }else{
    exact(change,op==='save'?['op','project','base','card']:['op','project','base','revision']);
    need(change.base===current,stale);
  }
  const proposal={op,project,name:result.name,heads:g.heads};
  if(op==='restore'){
    const id=fmt.checkId(change.revision);
    need(g.byId.has(id)&&id!==current,stale);
    const req=needed([id]);if(req)return req;
    proposal.revision=id;proposal.card=docs.get(id).card;
  }else proposal.card=fmt.card(change.card);
  return approve(proposal,g.heads,()=>publish(proposal,project,g.heads));
}
function command(d){
  shape(d,['action','change','confirmed','preview','frame','id','name','project','revision','offset']);
  const scope=identity();
  return store.use(d.action==='commit'&&d.change?.op==='connect',st=>action(d,scope,st));
}
async function cli(){
  if(process.stdin.isTTY)return command({action:'show'});
  const chunks=[];let size=0;
  for await(const chunk of process.stdin){
    size+=chunk.length;need(size<=4194304,'接力目录太大，请选一个专用文件夹。');chunks.push(chunk);
  }
  const s=new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks));
  return command(JSON.parse(s));
}
module.exports={command,cli};
