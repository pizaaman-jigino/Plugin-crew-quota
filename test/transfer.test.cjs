'use strict';
// Two independent simulated installs. Drive metadata and files exist only in
// this fixture. Neither a Google account nor a sync client is needed.
const test=require('node:test'),{sandbox:isolated,fs,path,randomUUID,assert}=require('./fixtures.cjs');
const {createHash}=require('node:crypto'),a=assert;
function sample(t){
  const f=isolated(t),second=path.join(f.dir,'Other project');
  fs.mkdirSync(second);
  f.install('install','codex');
  const lib=n=>require(f.file('codex','crew',n+'.cjs'));
  const command=(flag,d,env,fail,cwd)=>f.enter('codex',flag,d,{env,fail,cwd});
  const journal=(root=f.cwd)=>path.join(f.home,'.crew-quota','state','v1',lib('project').projectKey(root),'project.sqlite');
  // The Windows temp directory often lives under AppData, which is
  // intentionally forbidden for user-selected handoff destinations.
  const base=fs.realpathSync.native(__dirname);
  const dir=fs.mkdtempSync(path.join(base,'transfer-fixture-'));
  t.after(()=>{
    assert.equal(path.dirname(dir),base);
    assert.match(path.basename(dir),/^transfer-fixture-[A-Za-z0-9]{6}$/);
    assert.equal(fs.realpathSync.native(dir),dir);
    fs.rmSync(dir,{recursive:true,maxRetries:4,retryDelay:60});
  });
  return {...f,dir,project:f.cwd,second,lib,command,journal};
}
const hash=v=>createHash('sha256').update(v).digest('hex');
const guid=()=>randomUUID().replaceAll('-','');
const owner=()=>({shared:false,current_user_can_share:true,drive_id:null,permissions:[{type:'user',role:'owner'}]});
function cloud(title='我起的名字'){
  return {folder:{id:guid(),title,mime_type:'application/vnd.google-apps.folder',...owner()},
    files:[],complete:true,wires:[]};
}
const card=(progress='核对过活动材料。')=>({goal:'一起做纸飞机。',progress,decisions:['每人一张纸。'],open:['下雨怎么办？'],
  todo:['试飞两轮。'],checks:[{item:'纸张',state:'pass'},{item:'场地',state:'pending'}]});
function insert(book,v){
  const text=typeof v==='string'?v:JSON.stringify(v),obj=JSON.parse(text);
  const title='cr1-'+obj.project+'-'+obj.id+'.json';
  const info={...owner(),id:guid(),title,mime_type:'application/json',parent_ids:[book.folder.id],
    size:String(Buffer.byteLength(text)),sha256_checksum:hash(text)};
  book.files.push(info);book.wires.push(text);return info;
}
function seal(v){
  const {id,...other}=v;
  return {...other,id:hash(JSON.stringify(other))};
}
function setup(t,{book=cloud(),link=true}={}){
  const c=sample(t);
  const hasCalls=()=>assert.equal(c.log().length,0);
  function session(cwd=c.project,extra={}){
    const ask=(d,fail=false)=>c.command('--relay',d,extra,fail,cwd);
    const show=()=>ask({action:'show'});
    const op=(action,args={},frame=book,fail=false)=>ask({action,...args,frame},fail);
    const preview=(change,frame=book,fail=false)=>op('preview',{change},frame===null?undefined:frame,fail);
    function confirmed(change,frame=book){
      const q={action:'preview',change,...(frame?{frame}:{})};
      const p=ask(q);assert.equal(p.state,'preview',JSON.stringify(p));
      return {...q,action:'commit',preview:p.preview,confirmed:true};
    }
    const apply=(change,frame=book)=>ask(confirmed(change,frame));
    function stage(change,frame=book){
      const st=apply(change,frame);
      assert.equal(st.state,'staged');
      const out=op('upload',{id:st.id},frame);
      assert.equal(out.state,'upload');
      const raw=fs.readFileSync(out.file,'utf8');
      assert.equal(hash(raw),out.sha256);
      return {st,out,raw,rec:JSON.parse(raw)};
    }
    function put(change,frame=book){
      const {st,out,raw,rec}=stage(change,frame);
      const x=insert(frame,raw);assert.equal(x.title,out.title);
      const receipt=op('receipt',{id:st.id},frame);assert.equal(receipt.state,'recorded');
      assert.equal(fs.existsSync(out.file),false);assert.equal(receipt.project,rec.project);
      return rec;
    }
    return {ask,show,op,preview,confirmed,apply,stage,put,
      create:(name='纸飞机活动练习',body=card())=>put({op:'new',name,card:body}),
      save:(prev,body=card('已开展一次试飞。'))=>put({op:'save',project:prev.project,base:prev.id,card:body})};
  }
  const api=session();
  if(link)api.apply({op:'connect',folder:book.folder},null);
  return {c,book,hasCalls,session,...api,db:path.join(c.home,'.crew-quota','relay-v1.sqlite'),
    temp:path.join(c.home,'.crew-quota','relay-out-v1')};
}

function sandbox(t,opts){
  const c=sample(t,opts),folder=path.join(c.dir,'我自取名的目录');
  const file=name=>path.join(c.dir,(name||'一份练习')+'.crew.json');
  const write=(target,raw)=>{fs.writeFileSync(target,raw,{flag:'wx'});return target};
  const read=target=>fs.readFileSync(target,'utf8');
  function from(cwd=c.project,extra={}){
    const ask=(d,fail=false)=>c.command('--portable',d,extra,fail,cwd);
    const preview=(change,fail=false)=>ask({action:'preview',change},fail);
    const commit=(change,p,fail=false)=>ask({action:'commit',change,preview:p.preview,confirmed:true},fail);
    const apply=change=>{const p=preview(change);a.equal(p.state,'preview',JSON.stringify(p));return commit(change,p)};
    const connect=(where=folder,create=true,preferred=true)=>apply({op:'connect',folder:where,create,preferred});
    const startProject=(name='小树屋',text=card())=>apply({op:'new',name,card:text});
    const resume=(name,fail=false)=>ask({action:'resume',name},fail);
    return {ask,apply,preview,commit,connect,startProject,resume};
  }
  return {...c,folder,file,write,read,from,...from(),fresh:()=>from(c.second,{CODEX_THREAD_ID:randomUUID()}),
    pack:c.lib('portable-format'),fmt:c.lib('relay-format'),state:path.join(c.home,'.crew-quota','portable-v1.sqlite')};
}

const sha=value=>createHash('sha256').update(value).digest('hex');
function canonical(rows,more={}){
  const core={format:'crew-portable',version:1,records:rows,...more};
  return JSON.stringify({...core,checksum:sha(JSON.stringify(core))});
}
const child=(fmt,p,value)=>fmt.make({project:p.project,name:p.name,parents:[p.id],card:card(value)});

test('one UTF-8 line, stable order, explicit ancestry, reference only',t=>{
  const {pack,fmt}=sandbox(t);
  const x=pack.root('风筝🪁',card()),next=child(fmt,x,'第二步。');
  const y=pack.encode([next,x]),wire=canonical([x,next].sort((a,b)=>a.id<b.id?-1:1));
  a.equal(wire,y.raw);a.equal(wire,pack.encode([x,next]).raw);a.equal(pack.decode(wire).tip.id,next.id);
  a.deepEqual(pack.selected([next,x],x.id,true),[x]);
  a.deepEqual(pack.selected([next,x],next.id,false),[next]);
  a.equal(pack.inspect(y).latest,true);a.equal(pack.inspect(y,x.id).latest,false);
  a.equal(pack.inspect(y).authorization,false);a.equal(pack.inspect(y).access,'reference');
  a.equal(pack.decode(JSON.stringify(x),{legacy:true}).tip.id,x.id);
  a.throws(()=>pack.decode(JSON.stringify(next),{legacy:true}));a.throws(()=>pack.inspect(y,'0'.repeat(64)));
});
test('corruption, wrong schema, duplicate keys, alternate order, hidden text, forged flags rejected',t=>{
  const {pack,fmt}=sandbox(t);const r=pack.root('木船',card()),s=child(fmt,r,'二稿。');
  const wire=pack.encode([r,s]).raw,parsed=JSON.parse(wire);
  for(const raw of [wire+'\n','\ufeff'+wire,wire+' ',wire.slice(1),'null',wire.replace('二稿','初稿'),
    wire.replace('"version":1','"version":1,"version":1'),wire.replace('"checksum":"','"checksum":"1'),
    canonical([{...r,authorization:true}]),canonical([r],{granted:true}),canonical([r],{version:2}),
    canonical(parsed.records.reverse()),canonical([r,r]),canonical([r,s,s]),canonical([]),
    canonical([{...r,card:card('不同的内容。')}]),canonical([{...r,card:{...card(),rawChat:'禁止'}}]),
    canonical([r],{format:'not-crew'}),canonical([{...r,name:'../假名'}]),canonical([null])])
    a.throws(()=>pack.decode(raw));
});
test('one complete project only, forks and orphans blocked, a previously merged graph is portable',t=>{
  const {pack,fmt}=sandbox(t);const r=pack.root('同名',card()),p=child(fmt,r,'第一条路。'),q=child(fmt,r,'第二条路。');
  const merged=fmt.make({project:r.project,name:r.name,parents:[q.id,p.id],card:card('已合并。')});
  for(const rows of [[p],[r,p,q],[r,p,merged],[r,pack.root('同名',card())],
      [r,fmt.make({name:'不同名',project:r.project,parents:[r.id],card:card()})],
      [r,fmt.make({name:r.name,project:r.project,parents:[],card:card()})]])a.throws(()=>pack.encode(rows));
  a.equal(pack.encode([merged,p,q,r]).tip.id,merged.id);
  a.equal(pack.selected([merged,p,q,r],p.id,true).length,2);
  a.throws(()=>pack.selected([p],p.id,true));a.throws(()=>pack.selected([r],p.id,false));
});
test('custom name and explicit preference, independent project sessions, unbind and disconnect keep original files',t=>{
  const c=sandbox(t),{ask,apply,folder,preview}=c;
  a.deepEqual(ask({action:'show'}),{connected:false,folder:null,current:null,preferred:false});
  a.equal(fs.existsSync(c.state),false);
  const setup={op:'connect',folder,preferred:false,create:true};
  const p=preview(setup);a.equal(p.proposal.folder,folder);a.ok(!fs.existsSync(folder));a.ok(!fs.existsSync(c.state));
  a.equal(c.commit(setup,p).folder,folder);
  a.equal(ask({action:'show'}).preferred,false);apply({op:'prefer',preferred:true});a.equal(ask({action:'show'}).preferred,true);
  const first=c.startProject('手工练习');a.equal(first.latest,true);a.equal(c.resume().access,'current');
  const fresh=c.fresh();a.equal(fresh.resume().state,'specify-project');
  const ref=fresh.resume('手工练习');a.equal(ref.id,first.id);a.equal(ref.authorization,false);a.equal(ref.access,'reference');
  a.equal(fresh.ask({action:'show'}).current,null);a.equal(c.resume().id,ref.id);
  fresh.apply({op:'bind',project:ref.project});a.equal(fresh.resume().access,'current');
  fresh.apply({op:'unbind'});a.equal(c.resume().access,'current');
  const before=fs.readdirSync(folder);a.equal(before.length,1);
  a.equal(apply({op:'disconnect'}).recordsChanged,false);a.deepEqual(fs.readdirSync(folder),before);
  a.equal(ask({action:'show'}).connected,false);c.connect(folder,false);a.equal(c.resume().state,'specify-project');
  a.equal(c.resume('手工练习').id,first.id);
});
test('manual transfer without any configured folder, continue with all history or only one revision',t=>{
  const c=sandbox(t);const src=c.file('自选 文件名 😊'),name='通信试验';
  const one=c.apply({op:'export',file:src,source:{type:'draft',name,card:card('原文已经确认。')}});
  a.equal(c.ask({action:'show'}).connected,false);a.equal(c.ask({action:'inspect',file:src}).project,one.project);
  const prior=c.read(src);
  for(const history of [true,false]){
    const file=c.file(history?'带两份':'一次性'),source={type:'file',input:src,base:one.id,card:card('第二稿。'),history};
    const change={op:'export',file,source},p=c.preview(change);a.equal(p.proposal.versions,history?2:1);
    a.equal(p.proposal.detached,!history);a.equal(fs.existsSync(file),false);
    const v=c.commit(change,p);a.equal(v.project===one.project,history);
    const contents=c.read(file);a.equal(contents.includes('原文已经确认'),history);
    a.equal(contents.includes(one.id),history);a.equal(contents.includes(one.project),history);
    a.equal(c.pack.decode(contents).tip.card.progress,'第二稿。');a.equal(c.read(src),prior);
  }
  a.deepEqual(c.log(),[]);a.equal(c.ask({action:'show'}).current,null);a.equal(fs.existsSync(c.folder),false);
});
test('default export leaks no previous decisions or ancestry, explicit history keeps original IDs',t=>{
  const c=sandbox(t);c.connect();const one=c.startProject('隐私检查',card('不应外带旧草图。'));
  const v=c.apply({op:'save',base:one.id,project:one.project,card:card('新版蓝图。')});
  const change={op:'export',source:{type:'folder'},file:c.file()};const show=c.preview(change);
  a.equal(show.proposal.detached,true);a.equal(show.proposal.versions,1);
  const out=c.commit(change,show);a.equal(out.detached,true);const bytes=c.read(out.file);
  for(const s of [one.project,one.id,v.id,'旧草图',c.home,c.project,c.folder])a.ok(!bytes.includes(s));
  const root=c.pack.decode(bytes).tip;a.equal(root.parents.length,0);a.equal(root.card.progress,'新版蓝图。');
  const same=c.apply({...change,file:c.file('两版'),source:{type:'folder',history:true}});
  a.equal(same.id,v.id);a.equal(same.project,one.project);a.equal(same.versions,2);a.match(c.read(same.file),/旧草图/);
});
test('approval requires an explicit yes and the same conversation, project and request',t=>{
  const c=sandbox(t),change={op:'connect',folder:c.folder,preferred:true,create:true};
  const p=c.preview(change),payload={action:'commit',change,confirmed:true,preview:p.preview};
  for(const altered of [{confirmed:false},{confirmed:'yes'},{preview:'0.'+'a'.repeat(64)},{change:{...change,preferred:false}},
    {change:{...change,folder:c.folder+'乙'}},{ack:true}])
    a.ok(c.ask({...payload,...altered},true));
  a.match(c.from(c.project,{CODEX_THREAD_ID:randomUUID()}).commit(change,p,true),/预览/);
  a.match(c.from(c.second).commit(change,p,true),/预览/);
  a.equal(fs.existsSync(c.folder),false);a.equal(c.ask({action:'show'}).connected,false);
  c.commit(change,p);a.ok(c.commit(change,p,true));a.deepEqual(fs.readdirSync(c.folder),[]);
});
test('revise the card, destination, approval, or selected revision after preview and the write stops',t=>{
  const c=sandbox(t);c.connect();const first=c.startProject();
  const second=c.apply({op:'save',base:first.id,project:first.project,card:card()});
  const third=c.apply({op:'save',base:second.id,project:first.project,card:card()});
  const change={op:'export',file:c.file(),source:{type:'folder',revision:second.id}};
  const p=c.preview(change);
  for(const altered of [{file:c.file('另选')},{source:{...change.source,history:true}},{source:{...change.source,revision:third.id}}])
    a.match(c.commit({...change,...altered},p,true),/预览/);
  a.ok(!fs.existsSync(c.file()));
  const next={op:'save',base:third.id,project:first.project,card:card('写入这一条。')},approval=c.preview(next);
  a.match(c.commit({...next,card:card('另一条。')},approval,true),/预览/);
  c.apply({op:'prefer',preferred:false});a.match(c.commit(next,approval,true),/预览/);
  a.equal(c.resume().id,third.id);
});
test('refuse to overwrite a competing file or accept a source replaced after inspection',t=>{
  const c=sandbox(t);const draft={op:'export',file:c.file(),source:{type:'draft',name:'A',card:card()}};
  const p=c.preview(draft);c.write(c.file(),'抢先同名，不许覆盖');a.match(c.commit(draft,p,true),/名字/);
  a.equal(c.read(c.file()),'抢先同名，不许覆盖');
  const file=c.file('原件');c.apply({...draft,file});c.connect();
  const change={op:'import',file};const first=c.preview(change);
  fs.writeFileSync(file,c.pack.encode([c.pack.root('B',card())]).raw);
  a.match(c.commit(change,first,true),/预览/);a.deepEqual(fs.readdirSync(c.folder),[]);
  const q=c.preview(change);fs.writeFileSync(file,'已损坏');a.ok(c.commit(change,q,true));a.deepEqual(fs.readdirSync(c.folder),[]);
});
test('exactly one successful use per approval even when original settings or target are restored',t=>{
  const c=sandbox(t);const change={op:'export',file:c.file(),source:{type:'draft',name:'测试',card:card()}};
  const p=c.preview(change);c.commit(change,p);fs.renameSync(c.file(),c.file('已移走的接力文件'));
  a.match(c.commit(change,p,true),/已使用/);a.equal(fs.existsSync(c.file()),false);
  a.equal(c.ask({action:'show'}).connected,false);
});
test('after a new local revision old save, bind, restore and export confirmations cannot apply',t=>{
  const c=sandbox(t);c.connect();const v=c.startProject();const b=c.fresh();
  const save={op:'save',base:v.id,project:v.project,card:card('下一步。')};
  const pin={op:'bind',project:v.project},backup={op:'export',file:c.file(),source:{type:'folder'}};
  const pending=c.preview(save),binding=b.preview(pin),file=c.preview(backup);
  const next=c.apply({...save,card:card('已经改变。')});
  a.match(c.commit(save,pending,true),/预览/);a.match(b.commit(pin,binding,true),/预览/);a.match(c.commit(backup,file,true),/预览/);
  a.ok(!fs.existsSync(c.file()));a.equal(c.resume().id,next.id);a.equal(b.ask({action:'show'}).current,null);
  const restore={op:'restore',base:next.id,revision:v.id,project:v.project};const p=c.preview(restore);
  c.apply({...save,base:next.id});a.match(c.commit(restore,p,true),/预览/);
});
test('no delegation, execution, unapproved extra fields or forced delivery',t=>{
  const c=sandbox(t);
  for(const change of [{op:'connect',folder:c.folder,preferred:true,create:true,upload:true},{op:'connect',folder:c.folder,create:true},
    {op:'export',file:c.file(),source:{type:'draft',name:'测试',card:{...card(),permission:true}}},
    {op:'export',file:c.file(),source:{type:'draft',name:'测试',card:card(),followers:['external']}},
    {op:'import',file:c.file(),accept:true},{op:'sync'},{op:'delete'}])
    a.ok(c.preview(change,true));
  a.ok(c.ask({action:'show',sources:[1]},true));a.ok(!fs.existsSync(c.folder));a.ok(!fs.existsSync(c.file()));a.deepEqual(c.log(),[]);
});

test('两次全新会话往返，只读时不绑定，换机器目录不同也可续写',t=>{
  const book=cloud(),win=setup(t,{book}),mac=setup(t,{book}),first=win.create('纸飞机练习');
  const fresh=mac.session(mac.c.second,{CODEX_THREAD_ID:randomUUID()});
  const result=fresh.op('resume',{name:'纸飞机练习'});
  a.equal(result.access,'reference');a.deepEqual(result.card,first.card);
  a.equal(fresh.show().current,null);
  fresh.apply({op:'bind',project:first.project});
  const next=fresh.save(first,card('另一台电脑完成顺序安排。'));
  a.deepEqual(next.parents,[first.id]);
  const again=win.session(win.c.project,{CODEX_THREAD_ID:randomUUID()});
  const current=again.op('resume');
  a.deepEqual([current.id,current.access,current.latest],[next.id,'current',true]);
  a.deepEqual(current.card,next.card);a.equal(current.card.checks[1].state,'pending');
  a.ok(!fs.existsSync(win.c.journal()));a.ok(!fs.existsSync(mac.c.journal(mac.c.second)));
  for(const c of [mac,win])c.hasCalls();
});
test('即使另一台电脑的钟慢了，最新进度仍按父版判断，旧预览已失效',t=>{
  const x=setup(t),start=x.create(),change={op:'save',project:start.project,base:start.id,card:card('新方案。')};
  const request=x.confirmed(change),incoming=seal({...start,nonce:randomUUID(),at:'2005-02-01T00:00:01.000Z',parents:[start.id],card:card('决定先核算。')});
  insert(x.book,incoming);
  a.match(x.ask(request,true),/刷新/);a.equal(x.show().pending,null);
  a.equal(x.op('resume').id,incoming.id);x.hasCalls();
});
test('离线各写一版，重逢后只报分叉，汇合必须覆盖所有父版',t=>{
  const b=cloud(),win=setup(t,{book:b}),base=win.create(),other=structuredClone(b);
  const mac=setup(t,{book:other});mac.apply({op:'bind',project:base.project});
  const first=win.save(base,card('室内练习。')),second=mac.save(base,card('去操场。'));
  insert(b,second);
  const conflict=win.op('resume');a.equal(conflict.state,'conflict');a.equal(conflict.choices.length,2);
  a.ok(!conflict.card);a.deepEqual(conflict.heads,[first.id,second.id].sort());
  for(const revision of conflict.heads)a.equal(win.op('version',{revision}).latest,false);
  const blocked=win.op('preview',{change:{op:'save',project:base.project,base:first.id,card:card()}});
  a.equal(blocked.state,'conflict');
  const change={op:'merge',project:base.project,heads:[first.id],card:card('晴天去操场，雨天去室内。')};
  a.match(win.op('preview',{change},b,true),/刷新/);
  const accepted=win.put({...change,heads:[first.id,second.id]});a.deepEqual(accepted.parents,conflict.heads);
  a.equal(win.op('history').items.length,4);a.equal(win.op('resume').id,accepted.id);
  insert(other,first);insert(other,accepted);a.equal(mac.op('resume').id,accepted.id);
  win.hasCalls();mac.hasCalls();
});
test('发出后网络中断，不重复提供上传文件，不伪造已完成，新会话只能核对回执',t=>{
  const x=setup(t),st=x.stage({op:'new',name:'练习',card:card()});
  const other=x.session(x.c.project,{CODEX_THREAD_ID:randomUUID()});
  for(const site of [x,other]){
    for(const key of ['receipt','upload']){
      const out=site.op(key,{id:st.st.id});
      a.deepEqual(out,{state:'unconfirmed',id:st.st.id,autoRetry:false});
    }
  }
  a.equal(x.show().current,null);
  const q={op:'new',name:'练习',card:card('改')};
  a.match(x.op('preview',{change:q},x.book,true),/别重复/);
  insert(x.book,st.rec);
  const ack=other.op('receipt',{id:st.st.id});
  a.equal(ack.state,'recorded');a.equal(other.show().current.project,st.st.project);
  a.match(x.op('receipt',{id:st.st.id},x.book,true),/刷新/);
  x.hasCalls();
});
test('Drive metadata must describe a private folder on every read',t=>{
  const x=setup(t),book=x.book;
  x.create();
  for(const diff of [{shared:true},{drive_id:guid()},{permissions:[...owner().permissions,{type:'anyone',role:'reader'}]}]){
    const frame={...book,folder:{...book.folder,...diff}};
    a.ok(x.op('resume',{},frame,true));
  }
  a.equal(x.op('resume').access,'current');x.hasCalls();
});
