'use strict';
// Host-local only. No Drive bridge, dispatch, project records or networking.
const {randomUUID}=require('node:crypto');
const host=require('./host.cjs'),{need,shape,digest,ticket,confirm}=require('./local-data.cjs');
const fmt=require('./relay-format.cjs'),pack=require('./portable-format.cjs');
const files=require('./portable-files.cjs'),book=require('./portable-catalog.cjs'),store=require('./portable-store.cjs');
const {exact}=fmt,stale=files.replaced;
const noFolder='请先指定自己的专用接力文件夹。也可以直接导入查看或导出一份手动文件。';
const notBound='本工程还没有对应项目。请先核对项目名称与最新进度。';
const required=state=>{need(state?.link,noFolder);return state.link;};
function scope(){
  return {session:host.thread(),key:require('./project.cjs').projectKey(process.cwd())};
}
function run(d,ctx,st){
  const {session,key}=ctx,bound=st?.binding(key)||null;
  const cfg=st?.link||null;
  const commit=d.action==='commit';
  if(d.action==='show'){
    exact(d,['action']);
    return {connected:!!cfg,folder:cfg?.path||null,current:bound,preferred:cfg?.preferred||false};
  }
  if(['resume','find','history','version'].includes(d.action)){
    shape(d,['action','project','name',...(d.action==='version'?['revision']:[]),...(d.action==='history'?['offset']:[])]);
    const cat=book.open(st,required(st));
    return book.visible(cat.selected(d,bound),d,bound);
  }
  need(commit||d.action==='preview');
  exact(d,commit?['action','change','preview','confirmed']:['action','change']);
  const c=d.change;
  need(c&&typeof c==='object'&&!Array.isArray(c)&&typeof c.op==='string');
  const op=c.op;
  function approve(proposal,stamp,act){
    const requestHash=digest(JSON.parse(JSON.stringify(c),(_key,v)=>
      v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v));
    const values=['crew/portable/v1',session,key,cfg,bound,requestHash,proposal,stamp];
    if(!commit)return {state:'preview',proposal,...ticket(values)};
    confirm(d,values);
    st.spend(d.preview);
    return act();
  }
  if(op==='connect'){
    shape(c,['op','folder','create','preferred']);
    need(!cfg,'已设置自定义目录。更换前请先核对并解除本机原有目录对应。');
    need(typeof c.create==='boolean'&&typeof c.preferred==='boolean');
    const location=files.folder(c.folder,c.create);
    const list=c.create?[]:files.names(location);
    return approve({op,folder:location.path,create:c.create,preferred:c.preferred,records:list.length},
      [location,digest(list)],()=>{
      const chosen=c.create?files.createFolder(location):files.verify(location);
      need(digest(files.names(chosen))===digest(list),stale);
      st.connect({...chosen,instance:randomUUID(),preferred:c.preferred});
      return {state:'connected',folder:chosen.path,preferred:c.preferred,records:list.length};
    });
  }
  if(op==='disconnect'||op==='unbind'||op==='prefer'){
    required(st);
    exact(c,op==='prefer'?['op','preferred']:['op']);
    if(op==='unbind')need(bound,notBound);
    if(op==='prefer')need(typeof c.preferred==='boolean'&&c.preferred!==cfg.preferred);
    return approve({op,folder:cfg.path,project:bound?.name||null,...(op==='prefer'?{preferred:c.preferred}:{})},null,()=>{
      if(op==='disconnect')st.disconnect();
      else if(op==='prefer')st.prefer({...cfg,preferred:c.preferred,instance:randomUUID()});
      else st.unbind(key);
      return {state:{disconnect:'disconnected',unbind:'unbound',prefer:'updated'}[op],recordsChanged:false};
    });
  }
  if(op==='export')return exportFile(c,st,bound,approve);
  const dir=required(st),cat=book.open(st,dir);
  if(op==='import')return importFile(c,st,cat,approve);
  function append(rec,create=false){
    cat.check(create?null:rec.project,1);
    files.writeRecord(dir,rec);
    const now=book.open(st,dir).read(rec.project);
    need(now.byId?.has(rec.id),stale);
    if(create)st.bind(key,{project:rec.project,name:rec.name});
    return {state:'saved',...book.brief(now),id:rec.id,tip:now.state,latest:now.state==='ready'&&now.heads[0]===rec.id,
      localOnly:true};
  }
  if(op==='new'){
    shape(c,['op','name','card','separate']);
    need(!bound,'这个工程已有对应项目。请用原项目另存新版本，或先解除对应。');
    need(c.separate===undefined||c.separate===true);
    const name=fmt.name(c.name),card=fmt.card(c.card),matches=cat.matches(name);
    if(matches.length&&c.separate!==true)return {state:'choose',matches};
    return approve({op,folder:dir.path,name,card,separate:!!c.separate},matches,()=>append(pack.root(name,card),true));
  }
  if(op==='bind'){
    exact(c,['op','project']);need(!bound,'当前工程已有对应，不能直接换成另一项。');
  }else{
    need(['save','restore','merge'].includes(op));
    need(bound,notBound);need(c.project===bound.project,stale);
  }
  const project=fmt.projectId(c.project),g=cat.read(project,[],false);
  if(!g.rows)return g;
  if(g.state==='conflict'&&op!=='merge')return book.conflict(g);
  const base=g.heads[0],name=g.name;
  if(op==='bind')return approve({op,folder:dir.path,project,name,base,card:g.byId.get(base).card},g.stamp,()=>{
    cat.check(project);st.bind(key,{project,name});st.remember(g.rows);return {state:'bound',name,project};
  });
  const proposal={op,folder:dir.path,name,project,heads:g.heads};
  if(op==='merge'){
    exact(c,['op','project','heads','card']);
    need(g.state==='conflict'&&digest(fmt.parentIds(c.heads))===digest(g.heads),stale);
  }else{
    exact(c,op==='save'?['op','project','base','card']:['op','project','base','revision']);
    need(g.state==='ready'&&c.base===base,stale);
  }
  if(op==='restore'){
    const id=fmt.checkId(c.revision);
    need(g.byId.has(id)&&id!==base,stale);proposal.revision=id;proposal.card=g.byId.get(id).card;
  }else proposal.card=fmt.card(c.card);
  return approve(proposal,g.stamp,()=>append(fmt.make({project,name,parents:g.heads,card:proposal.card})));
}
function exportFile(c,st,bound,approve){
  exact(c,['op','file','source']);
  const dst=files.target(c.file),s=c.source;
  need(s&&typeof s==='object'&&!Array.isArray(s));
  const type=s.type,history=s.history===true;
  need(s.history===undefined||typeof s.history==='boolean');
  let name,card,stamp,rows=[],detached=false,base,verify=()=>{};
  if(type==='draft'){
    exact(s,['type','name','card']);
    name=fmt.name(s.name);card=fmt.card(s.card);
  }else if(type==='folder'){
    shape(s,['type','project','revision','history']);
    const cat=book.open(st,required(st)),query={project:s.project};
    const g=cat.selected(query,bound);
    if(!g.rows)return g;
    if(g.state==='conflict')return book.conflict(g);
    const revision=s.revision===undefined?g.heads[0]:fmt.checkId(s.revision);
    const node=g.byId.get(revision);need(node,stale);
    name=node.name;card=node.card;stamp=g.stamp;
    rows=pack.selected(g.rows,revision,history);
    detached=!history&&node.parents.length>0;
    if(detached)rows=[];
    verify=()=>cat.check(g.project);
  }else if(type==='file'){
    // Continue a person-to-person exchange without selecting a folder.
    exact(s,['type','input','base','card','history']);
    const current=files.readPackage(s.input);
    need(current.tip.id===s.base,stale);
    stamp=current.signature;base=current.tip;
    name=base.name;card=fmt.card(s.card);detached=!history;
    if(history)rows=current.records;
    verify=()=>need(files.readPackage(s.input).signature===stamp,stale);
  }else need(false);
  const append=type==='file'&&history;
  const count=rows.length?rows.length+Number(append):1;
  need(count<=pack.COUNT,pack.bounds);
  if(rows.length)pack.encode(append?[...rows,fmt.make({name,project:base.project,parents:[base.id],card})]:rows);
  const active=rows.length&&!append?(s.revision??fmt.graph(rows).heads[0]):null;
  const old=rows.filter(r=>r.id!==active);
  const proposal={op:'export',file:dst.file,type,name,card,versions:count,history,detached,
    ...(old.length?{included:old.map(pack.summary)}:{})};
  return approve(proposal,[dst,stamp||null,rows.map(r=>r.id)],()=>{
    verify();
    const output=rows.length?[...rows]:[pack.root(name,card)];
    if(append)output.push(fmt.make({name,project:base.project,parents:[base.id],card}));
    const result=files.writePackage(dst,pack.encode(output).raw);
    return {state:'exported',file:result.file,versions:result.records.length,id:result.tip.id,project:result.tip.project,
      sha256:fmt.sha(result.raw),size:Buffer.byteLength(result.raw),detached};
  });
}
function importFile(c,st,cat,approve){
  shape(c,['op','file','separate']);need(c.separate===undefined||c.separate===true);
  const incoming=files.readPackage(c.file),{project,name,card,id}=incoming.tip,have=cat.has(project);
  const matches=have?[]:cat.matches(name);
  if(matches.length&&!c.separate)return {state:'choose',matches};
  const g=cat.read(project,incoming.records,false);
  if(!g.rows)return g;
  if(g.state==='conflict')return book.conflict(g);
  if(!g.additions.length)return {state:'present',...book.brief(g),latest:g.heads[0]===id,added:0};
  const proposal={op:'import',file:incoming.file,folder:cat.dir.path,project,name,card,latest:g.heads[0]===id,
    versions:incoming.records.length,add:g.additions.length,existing:g.existing,separate:!!c.separate,
    included:g.additions.map(pack.summary)};
  return approve(proposal,[incoming.signature,g.stamp,matches],()=>{
    need(files.readPackage(c.file).signature===incoming.signature,stale);
    cat.check(have?project:null,g.additions.length);
    let written=0;
    try{
      for(const item of g.additions){files.writeRecord(cat.dir,item);written++;}
    }catch(e){
      if(written)need(false,'目录只收到了部分版本。请先核对，保留原接力包，之后可以只补缺少的版本。');
      throw e;
    }
    const after=book.open(st,cat.dir).read(project);
    need(after.byId&&incoming.records.every(r=>after.byId.has(r.id)),stale);
    return {state:'imported',...book.brief(after),tip:after.state,latest:after.state==='ready'&&after.heads[0]===id,
      added:written,authorization:false,bindingChanged:false};
  });
}
function command(d){
  shape(d,['action','file','project','name','offset','revision','change','preview','confirmed']);
  const ctx=scope();
  if(d.action==='inspect'){
    shape(d,['action','file','revision']);
    const input=files.readPackage(d.file);
    return {...pack.inspect(input,d.revision),sha256:fmt.sha(input.raw),size:Buffer.byteLength(input.raw)};
  }
  return store.use(d.action==='commit',st=>run(d,ctx,st));
}
async function cli(pipe=false){
  try{
    if(pipe){
      const bridge=require('./relay-bridge.cjs');
      const data=await bridge.input();exact(data,['request']);
      const result=command(data.request);
      process.stdout.write(bridge.encode(result));return;
    }
    if(process.stdin.isTTY)return command({action:'show'});
    const chunks=[];let size=0;
    for await(const b of process.stdin){
      size+=b.length;need(size<=262144,'请求太长，请只传接力文件的位置和短摘要。');chunks.push(b);
    }
    return command(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks))));
  }catch(e){
    if(e.publicMessage)throw e;
    need(false,'这次接力未能核实完成。请检查目录、文件权限和内容。没有自动重试。');
  }
}
module.exports={cli,command};
