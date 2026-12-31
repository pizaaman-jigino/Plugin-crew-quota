'use strict';
const {createHash}=require('node:crypto');
const {requireValue:need}=require('./routing.cjs');
const snap=require('./snapshot.cjs');
const {stepInputs}=require('./verify.cjs');
const digest=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const canon=p=>p.replaceAll('\\','/').toLowerCase();
function describe(root,paths,tests,watch=[]){
  need(Array.isArray(tests)&&tests.length>=1&&tests.length<=64&&Array.isArray(watch)&&
    watch.length<=48&&watch.every(p=>typeof p==='string'&&p.length<=512),'请列出 1 至 64 步本地检查和需要锁定的依赖文件。');
  const protectedFiles=new Set(watch),commands=new Set(),pure=[];
  let suite=false;
  for(const args of tests){
    need(Array.isArray(args)&&args.length>=3&&args.length<=32&&args.every(x=>typeof x==='string'&&x.length<=512&&
      !/[\u0000-\u001f]|(?:password|token|secret|api[_-]?key)\s*[=:]/i.test(x)),'请指定本地可信测试。');
    const spec=stepInputs(root,args);
    need(spec,'自动验收只支持指定测试文件，不能使用任意命令或自动发现。');
    need(!commands.has(digest(args)),'请去掉重复的步骤。');commands.add(digest(args));
    suite||=spec.suite;pure.push(spec.pure);
    for(const file of spec.files)protectedFiles.add(file);
  }
  need(suite,'至少需要一个实际测试，不能只检查语法。');
  const locked=[...protectedFiles];
  const all=locked.concat(paths).map(canon);
  need(all.length<=64&&new Set(all).size===all.length,'测试、依赖和改动目标不能重叠，合计最多 64 个文件。');
  const entries=snap.scope(root,locked);
  need(entries.every(Boolean),'验收依赖缺失。');
  return {hash:digest([tests,watch]),guard:digest(entries.map(snap.signature)),locked,total:tests.length,pure,
    manifest:{tests,watch}};
}
function instruction(r){
  const plan=r.sequence?.plan||r.work?.plan;
  const m=plan?.manifest;
  if(!m||terminal.includes(r.stage)||digest([m.tests,m.watch])!==plan.hash)return;
  return {tests:m.tests,watch:m.watch,needsReview:true,
    pending:r.sequence?.pending?.index===undefined?null:r.sequence.pending.index+1};
}
function restorePlan(root,paths,tests,watch,expected){
  const live=describe(root,paths,tests,watch);
  need(live.hash===expected.hash,'需要提供原先核对过的测试清单和依赖。');
  need(live.guard===expected.guard,'验收文件或依赖有变化，已暂停。原验收结论不可复用。');
  return live;
}
function view(r){
  const s=r.sequence;
  if(!s)return;
  return {total:s.plan.total,passed:s.done.length,next:s.done.length<s.plan.total?s.done.length+1:null,
    pending:s.pending?.index===undefined?null:s.pending.index+1,hold:s.hold||null,
    phase:s.phase,round:s.round,stopping:!!s.pauseRequested,failures:r.failures,
    completed:s.done.map(({index,elapsedMs})=>({step:index+1,elapsedMs}))};
}
function unchanged(root,plan){
  try{return digest(snap.scope(root,plan.locked).map(snap.signature))===plan.guard;}catch{return false;}
}
const {randomUUID}=require('node:crypto');
const artifact=require('./artifact.cjs');
const terminal=['done','closed','verified','paused','restored','partial-restore'];
function caller(){
  const id=require('./host.cjs').thread();
  need(typeof id==='string'&&/^[0-9a-f-]{36}$/i.test(id),'连续验收需要原对话标识。');
  return digest(['crew-work-1',id.toLowerCase()]);
}
function authorize(r,closing=false){
  const thread=r.work?.thread||r.sequence?.thread;
  need(thread===caller(),'请回到这项任务的原对话继续。');
  if(!closing)require('./mode.cjs').requireActive();
}
function free(r,ctx){
  need(r.backup&&!terminal.includes(r.stage)&&!r.plan,'这项任务不能启动连续验收，请核对备份和原验收方式。');
  need(!r.busy||r.busy.kind==='steps'&&!ctx.alive(r.busy.pid),
    '已有执行者或顾问回执待确认。不要重复执行。');
  if(r.work||r.sequence)authorize(r);else{caller();require('./mode.cjs').requireActive();}
}
function eligible(r){
  if(!r.work)return;
  need(!['drafting','incomplete'].includes(r.work.phase)&&
    Object.values(r.advisors).every(x=>x==='ok'),'交付或独立验收条件不完整，未合入。保留已交内容，不会重复派工。');
}
function assertedRows(r,ctx){
  if(!r.work)return [];
  const w=r.work;
  const rows=artifact.calculate(ctx.root,ctx.folder(r),w);
  for(const x of rows){
    const id=x.file.id,applied=w.published.includes(id);
    const pending=w.intent?.id===id&&w.intent.sha===x.final?.hash;
    const base=x.file.base;
    const modeOK=x.onDisk?.mode===x.before?.mode;
    need(!x.missing&&((applied||pending)&&x.state==='after'&&(!x.before||modeOK)||
      !applied&&x.current===base&&modeOK),
      '目标文件在工作期间有变化。已停下保留原件和工作稿，请检查差异。');
  }
  return rows;
}
function repairKey(r,rows,state){
  return digest([r.run,r.owner?.nonce,r.work.version,r.failures,rows.map(x=>x.final.hash),state]);
}
function markFailure(r,ctx){
  r.failures++;
  r.stage=r.failures>=3?'paused':'repair';
  r.lastHash=ctx.fingerprint(r);
  if(r.stage==='paused')ctx.seal(r);
}
function prepareSteps(d,ctx,claim=false){
  const r=ctx.read(d.run);
  free(r,ctx);eligible(r);
  const dirs=snap.inspect(ctx.root,ctx.folder(r)).files;
  const s=r.sequence,w=r.work;
  const previous=s?.plan||w?.plan;
  const plan=previous?restorePlan(ctx.root,dirs,d.tests,d.watch,previous):describe(ctx.root,dirs,d.tests,d.watch);
  const fp=ctx.fingerprint(r),rows=assertedRows(r,ctx);
  const viewRows=rows.map(x=>artifact.report(x,true));
  const hash=digest([r.run,r.owner?.nonce,ctx.key,fp,plan.hash,plan.guard,w?.version,rows.map(x=>x.final.hash),s?.round,
    s?.done.length,s?.pending,s?.hold,r.busy?.ticket,r.failures,s?.phase]);
  const base={run:r.run,stage:r.stage,steps:plan.total,files:viewRows,
    execution:w?'isolated-copy':'project',locked:plan.locked};
  const review=rows.some(x=>!x.passed);
  if(review){
    need(!claim,'分工检查未通过，不能直接执行。');
    if(w.rejected!==w.version){
      w.results=rows.map(x=>artifact.report(x));w.rejected=w.version;w.phase='changes';
      markFailure(r,ctx);ctx.save(r);
    }
  }
  if(review||s?.failedHash===fp){
    need(!claim,'请先修复实际失败项。');
    return {...base,stage:r.stage,ready:false,failures:r.failures,
      ...(w&&r.stage==='repair'?{amend:repairKey(r,rows,fp)}:{})};
  }
  const reset=!!s?.failedHash&&s.failedHash!==fp;
  if(s&&!reset&&!w)need(s.tree===fp,'工作区发生了变化，无法复用旧检查结果。');
  const unknown=!!s?.pending&&!s.plan.pure[s.pending.index];
  if(!claim)return {...base,ready:true,approval:hash,passed:reset?0:s?.done.length||0,
    incompleteStep:unknown?s.pending.index+1:null,requiresConfirmation:unknown};
  need(d.approval===hash,'分工、文件或检查进度变化，请重新查看当前计划。');
  need(!unknown||d.confirmInterrupted===true,'上一步可能已经产生影响，未重新执行。核实后再明确批准重跑该步。');
  if(!s||reset){
    r.sequence={plan,thread:caller(),done:[],round:(s?.round||0)+1,tree:fp,phase:'planned'};
  }
  const seq=r.sequence;
  if(w){
    w.results=rows.map(x=>artifact.report(x));
    w.phase='testing';
  }
  delete seq.hold;delete seq.pending;delete seq.pauseRequested;
  seq.phase='testing';
  r.stage='executing';
  r.busy={pid:process.pid,kind:'steps',ticket:randomUUID()};
  r.lastHash=fp;
  ctx.save(r);
  return r.busy.ticket;
}
function amend(d,ctx){
  const r=ctx.read(d.run);free(r,ctx);
  need(r.work&&r.stage==='repair'&&!r.busy&&typeof d.content==='string'&&d.content.trim()&&d.content.length<=64000,
    '仅支持修正已退回的工作稿。');
  const rows=assertedRows(r,ctx),w=r.work;
  need(d.approval===repairKey(r,rows,ctx.fingerprint(r)),'工作稿变化，请先检查当前版本。');
  const x=rows.find(y=>y.file.id===d.id);
  need(x&&(!x.passed||r.sequence?.failedHash)&&x.text!==d.content,
    '只改失败项，不重复写入相同版本。');
  need(!w.published.length,'已经开始合入，不能再改写原稿。');
  need(unchanged(ctx.root,w.plan),'测试或依赖有变化，暂停修正。');
  const key='fix_'+(w.version+1)+'_'+randomUUID().replaceAll('-','').slice(0,14);
  const hash=snap.writePart(ctx.folder(r),'host',key,d.content);
  w.edits[x.file.id]={key,hash};w.version++;
  if(r.sequence){
    need(r.sequence.failedHash);
    delete r.sequence;
  }
  w.phase='review';delete w.results;
  r.stage='advised';ctx.save(r);
  return ctx.summary(r);
}
function pause(d,ctx){
  const r=ctx.read(d.run);authorize(r,true);
  need(r.sequence&&r.busy?.kind==='steps'&&ctx.alive(r.busy.pid),'当前没有可暂停的本机步骤。');
  r.sequence.pauseRequested=true;ctx.save(r);return ctx.summary(r);
}
function claimOwner(r,ticket){
  need(r.busy?.kind==='steps'&&r.busy.pid===process.pid&&r.busy.ticket===ticket,
    '执行权已改变，旧进程不能写回。');
}
function hold(r,ctx,why){
  const s=r.sequence;
  s.hold=why;s.phase='suspended';
  delete r.busy;
  r.stage='interrupted';
  if(r.work)r.work.phase='suspended';
  ctx.save(r);
  return ctx.summary(r);
}
function next(r,ctx,d){
  const s=r.sequence,w=r.work;
  if(s.pauseRequested)return {end:hold(r,ctx,'paused-by-user')};
  authorize(r);
  need(unchanged(ctx.root,s.plan),'测试或依赖有变，已暂停。');
  const rows=assertedRows(r,ctx);
  need(rows.every(x=>x.passed),'工作稿已变化。');
  const i=s.done.length;
  if(w&&i===s.plan.total){
    w.phase='applying';s.phase='applying';
    const remaining=rows.find(x=>!w.published.includes(x.file.id));
    if(remaining){
      const x=remaining,id=x.file.id;
      if(!w.intent){
        // The intent is durable in SQLite BEFORE touching a target. After a
        // crash only the exact old or the exact proposed bytes can resume.
        w.intent={id,sha:x.final.hash};
        ctx.save(r);return {again:true};
      }
      need(w.intent.id===id&&w.intent.sha===x.final.hash);
      if(x.state!=='after')snap.replaceOne(ctx.root,x.file.path,x.onDisk,x.final);
      w.published.push(id);delete w.intent;
      r.lastHash=ctx.fingerprint(r);s.tree=r.lastHash;
      ctx.save(r);return {again:true};
    }
    w.results=rows.map(x=>artifact.report(x));
  }
  need(ctx.fingerprint(r)===s.tree,'目标文件已变化，禁止套用旧检查。');
  if(i===s.plan.total){
    if(w){
      // A first-draft success is attributable only after real host tests.
      // A repair is not credited as the original author's unassisted work.
      w.quality={};
      for(const id of new Set(rows.map(x=>x.file.owner)))
        w.quality[id]=+rows.filter(x=>x.file.owner===id).every(x=>!x.revised);
    }
    ctx.seal(r);
    need(unchanged(ctx.root,s.plan));
    delete r.busy;
    r.failures=0;r.stage='verified';s.phase='verified';
    if(w)w.phase='verified';
    r.progress='已通过全部本地验收。';delete r.next;
    ctx.save(r);return {end:ctx.summary(r)};
  }
  s.phase='testing';s.pending={index:i,at:Date.now()};ctx.save(r);
  const step={index:i,argv:d.tests[i]};
  if(w){
    const inputs=snap.scope(ctx.root,s.plan.locked);
    need(digest(inputs.map(snap.signature))===s.plan.guard,'测试和依赖变化。');
    step.files=[...s.plan.locked,...rows.map(x=>x.file.path)];
    step.states=[...inputs,...rows.map(x=>x.final)];
  }
  return step;
}
async function checkCopy(ctx,step){
  if(!step.files)return ctx.runCheck(ctx.root,step.argv);
  const tmp=snap.testTree(step.files,step.states);
  let result,consistent,clean;
  try{
    result=await ctx.runCheck(tmp.dir,step.argv);
    consistent=tmp.same();
  }finally{clean=tmp.dispose();}
  need(consistent&&clean,'本机检查改动了副本或未完成清理，已暂停。');
  return result;
}
function submit(r,ctx,index,result,argv){
  const s=r.sequence;
  need(s.pending?.index===index&&s.done.length===index);
  authorize(r);
  if(!unchanged(ctx.root,s.plan)||ctx.fingerprint(r)!==s.tree)return hold(r,ctx,'files-changed');
  const record={ok:result.ok,reason:result.reason,elapsedMs:result.elapsedMs,exitCode:result.exitCode,index};
  if(!result.ok&&result.reason!=='failed'){
    return hold(r,ctx,result.reason);
  }
  delete s.pending;
  if(result.ok){
    s.done.push(record);
    r.progress='已通过 '+s.done.length+' / '+s.plan.total+' 项本机检查。';
    ctx.save(r);return null;
  }
  delete r.busy;
  s.phase='repair';s.failedHash=s.tree;
  if(r.work)r.work.phase='changes';
  r.checks.push({time:new Date().toISOString(),passed:false,results:[{...record,command:argv}]});
  r.checks=r.checks.slice(-12);
  markFailure(r,ctx);ctx.save(r);
  return {...ctx.summary(r),failedStep:index+1,diagnostic:result.diagnostic};
}
async function execute(d,ctx){
  if(d.action==='pauseSteps')return ctx.tx(()=>pause(d,ctx));
  if(d.action==='amend')return ctx.tx(()=>amend(d,ctx));
  if(d.action==='planSteps')return ctx.tx(()=>prepareSteps(d,ctx));
  const ticket=ctx.tx(()=>prepareSteps(d,ctx,true));
  const locked=fn=>ctx.tx(()=>{
    const r=ctx.read(d.run);claimOwner(r,ticket);return fn(r);
  });
  try{
    for(;;){
      const step=locked(r=>next(r,ctx,d));
      if(step.end)return step.end;
      if(step.again)continue;
      const result=await checkCopy(ctx,step);
      const stop=locked(r=>submit(r,ctx,step.index,result,step.argv));
      if(stop)return stop;
    }
  }catch(error){
    return locked(r=>({...hold(r,ctx,'guard-stop'),message:error?.publicMessage||'本机步骤已暂停。请查看文件、权限和进度，不会重派。'}));
  }
}
module.exports={digest,describe,restorePlan,view,unchanged,execute,authorize,instruction,assertedRows,caller};
