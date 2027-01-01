'use strict';
// Private, local-only project journal. Never load commands, credentials or instructions from a project file.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {DatabaseSync}=require('node:sqlite');
const {randomUUID,createHash}=require('node:crypto');
const snap=require('./snapshot.cjs');
const {runCheck}=require('./verify.cjs');
const contributions=require('./contributions.cjs');
const handoff=require('./handoff.cjs');
const memory=require('./memory.cjs');
const links=require('./receipt-links.cjs');

const now=()=>new Date().toISOString();
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const canonical=p=>process.platform==='win32'?p.toLowerCase():p;
const sensitive=/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]|(?:sk-|github_pat_|gh[pousr]_|AKIA)[\w-]{8,}|(?:bearer|basic)\s+\S+|PRIVATE KEY|(?:cookie|authorization|secret|password|token|api[ _-]?key|密码|密钥|口令)["']?\s*[:=：]|https?:\/\/[^\s]+[?@]/i;
function need(ok,msg='本地记录参数不正确。'){
  if(!ok)throw Object.assign(Error(msg),{publicMessage:msg});
}
function short(value,limit=160){
  need(typeof value==='string'&&value.trim()&&value.length<=limit&&!sensitive.test(value),
    '请只提供一行不含敏感信息的短摘要。');
  return value.trim();
}
function uuid(id){
  need(typeof id==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id));
  return id;
}
function alive(pid){
  try{process.kill(pid,0);return true;}catch(e){return e.code!=='ESRCH';}
}
function realDir(p){
  const actual=fs.realpathSync.native(p);
  need(fs.statSync(actual).isDirectory()&&!actual.startsWith('\\\\'),'请选择本机项目目录。');
  return actual;
}
function separate(a,b){
  const rel=path.relative(a,b);
  return rel.startsWith('..'+path.sep)||path.isAbsolute(rel);
}
const finished=new Set(['done','verified','restored','partial-restore','closed']);
function privateDir(dir){
  let here=path.parse(dir).root;
  for(const part of dir.slice(here.length).split(path.sep)){
    here=path.join(here,part);
    if(!fs.existsSync(here)){
      try{fs.mkdirSync(here,{mode:0o700});}catch(e){if(e.code!=='EEXIST')throw e;}
    }
    need(!fs.lstatSync(here).isSymbolicLink()&&canonical(realDir(here))===canonical(here),'记录目录不能是链接。');
  }
}
function projectKey(root){
  root=realDir(root);
  const stat=fs.statSync(root,{bigint:true});
  return hash([canonical(root),String(stat.dev),String(stat.ino)]);
}
function project(root=process.cwd(),storage=path.join(fs.realpathSync.native(os.homedir()),'.crew-quota','state')){
  root=realDir(root);
  const key=projectKey(root);
  const dir=path.resolve(storage,'v1',key);
  need(separate(root,dir)&&separate(dir,root),'请选择具体项目，不能在记录目录或它的上级运行。');
  privateDir(dir);
  const file=path.join(dir,'project.sqlite');
  const previous=fs.lstatSync(file,{throwIfNoEntry:false});
  need(!previous||(previous.isFile()&&previous.nlink===1&&!previous.isSymbolicLink()));
  const db=new DatabaseSync(file,{timeout:5000});
  db.exec('PRAGMA trusted_schema=OFF; PRAGMA secure_delete=ON; PRAGMA synchronous=FULL;'+
    'CREATE TABLE IF NOT EXISTS facts(id TEXT PRIMARY KEY, body TEXT UNIQUE, created TEXT);'+
    'CREATE TABLE IF NOT EXISTS runs(id TEXT PRIMARY KEY, data TEXT NOT NULL);'+
    'CREATE TABLE IF NOT EXISTS editing(file TEXT PRIMARY KEY, id TEXT NOT NULL);'+
    'CREATE TABLE IF NOT EXISTS advisor_counts(run TEXT,agent TEXT,started INTEGER NOT NULL,ended INTEGER,status TEXT NOT NULL,input INTEGER,output INTEGER,cached INTEGER,model TEXT,PRIMARY KEY(run,agent));'+
    'CREATE INDEX IF NOT EXISTS advisor_time ON advisor_counts(started);'+
    'CREATE TABLE IF NOT EXISTS advisor_reservations(run TEXT,agent TEXT,started INTEGER NOT NULL,PRIMARY KEY(run,agent));'+
    'CREATE INDEX IF NOT EXISTS reservation_time ON advisor_reservations(started);'+
    'CREATE TABLE IF NOT EXISTS advisor_coverage(id INTEGER PRIMARY KEY CHECK(id=1),prior_until INTEGER NOT NULL);'+
    'CREATE TABLE IF NOT EXISTS sent(stamp TEXT PRIMARY KEY, id TEXT NOT NULL);');
  // sent is only a replay guard: its pointer moves when a new task with
  // the same title is authorized. Preserve a legacy gap independently of
  // that pointer. No text, account data, or assumed token totals are copied.
  try{
    contributions.setup(db);
    handoff.setup(db);
    memory.setup(db);
    links.setup(db);
    if(!db.prepare('SELECT 1 FROM advisor_coverage WHERE id=1').get()&&
       db.prepare('SELECT 1 FROM sent s WHERE NOT EXISTS(SELECT 1 FROM advisor_counts c WHERE c.run=s.id) '+
         'AND NOT EXISTS(SELECT 1 FROM advisor_reservations r WHERE r.run=s.id) LIMIT 1').get()){
      db.prepare('INSERT OR IGNORE INTO advisor_coverage(id,prior_until) VALUES(1,?)').run(Date.now());
    }
  }catch(e){db.close();throw e;}
  function tx(fn){
    db.exec('BEGIN IMMEDIATE');
    try{const value=fn();db.exec('COMMIT');return value;}
    catch(e){db.exec('ROLLBACK');throw e;}
  }
  function read(id){
    const row=db.prepare('SELECT data FROM runs WHERE id=?').get(uuid(id));
    need(row,'本项目没有这项任务。');
    const r=JSON.parse(row.data);
    need(r.run===id);
    return r;
  }
  const owned=id=>handoff.check(db,read(id));
  function save(r){
    // Moving on to implementation, completion or closure expires an unused review.
    if(r.stage!=='advised'&&r.dispatch?.dsh?.reviewStatus==='ready'){
      r.dispatch.dsh.reviewStatus='skipped';delete r.reviewBinding;
    }
    r.updated=now();
    if(finished.has(r.stage))db.prepare('DELETE FROM editing WHERE id=?').run(r.run);
    db.prepare('INSERT OR REPLACE INTO runs VALUES(?,?)').run(r.run,JSON.stringify(r));
    return r;
  }
  function start(label){
    return save({run:randomUUID(),label:short(label,80),stage:'new',created:now(),failures:0,checks:[],owner:handoff.owner()});
  }
  const folder=r=>path.join(dir,'copies',uuid(r.run));
  function availableFiles(files,run,claim=false){
    need(Array.isArray(files)&&files.length>0&&files.length<=64,'每批备份需列出 1 至 64 个文件。');
    for(const file of files){
      need(typeof file==='string');
      const id=hash(file.replaceAll('\\','/').toLowerCase());
      const row=db.prepare('SELECT id FROM editing WHERE file=?').get(id);
      need(!row||row.id===run,'另一个未结束的任务涉及相同文件，先核对进度。');
      if(claim&&!row)db.prepare('INSERT INTO editing VALUES(?,?)').run(id,run);
    }
  }
  const fingerprint=r=>r.backup?snap.fingerprint(root,folder(r)):null;
  function fresh(r){
    need(!r.busy,'有操作在进行或结果未知。先查状态，不要重发。');
    need(!finished.has(r.stage)&&r.stage!=='paused','这项任务已结束或暂停。请先查看记录。');
  }
  function summary(r){
    const {run,label,stage,updated,failures,progress,next,advisors}=r;
    const transfer=handoff.info(db,r);
    if(!transfer.mine)return {run,stage,updated,transfer};
    const operation=r.busy?(alive(r.busy.pid)?'running':'unknown'):undefined;
    return {run,label,stage,updated,failures,progress,next,advisors,operation,transfer,
      ...(r.work?{work:require('./workshop.cjs').view(r.work)}:{}),
      ...(r.sequence?{sequence:require('./steps.cjs').view(r)}:{}),
      ...(r.busy?.stopRequested ? {stopRequested:true} : {})};
  }
  function detail(r){
    const state=summary(r);
    if(!state.transfer.mine||state.transfer.pending)return state;
    const linked=links.list(db,r.run);
    if(linked.length)state.linkedReceipts=linked.length;
    state.checks=r.checks;
    if(r.sequence||r.work){
      const steps=require('./steps.cjs');
      try{steps.authorize(r);state.continuation=steps.instruction(r);}catch{}
    }
    if(r.dispatch)state.dispatch=r.dispatch;
    if(r.advisors)state.ratings=contributions.ratings(db,r);
    if(r.backup){
      const report=snap.inspect(root,folder(r));
      const changed=fingerprint(r)!==r.lastHash||!!(r.sequence&&!require('./steps.cjs').unchanged(root,r.sequence.plan));
      state.backup={...report,changedSinceCheckpoint:changed};
      if(r.stage==='verified'&&(changed||report.conflicts.length))state.stage='outdated';
    }
    return state;
  }
  function reserveCount(run,slot,started,model){
    // Reservation and count share the same transaction. A missing result can
    // still be located by quota without reading the task or its materials.
    db.prepare('INSERT INTO advisor_reservations(run,agent,started) VALUES(?,?,?)').run(run,slot,started);
    db.prepare('INSERT INTO advisor_counts(run,agent,started,status,model) VALUES(?,?,?,?,?)')
      .run(run,slot,started,'pending',model);
  }
  function reserve(run,stamp,members,priorStamps=[],models,canStop=false,plan,binding,bundle){
    return tx(()=>{
      for(const key of new Set([stamp,...priorStamps])){
        const previous=db.prepare('SELECT id FROM sent WHERE stamp=?').get(key);
        if(!previous)continue;
        const old=read(previous.id);
        // save() replaces the row on every transition. A still-new run must
        // have been created AFTER the earlier job finished, even in one ms.
        const later=typeof run==='string'&&db.prepare(
          'SELECT 1 FROM runs n,runs o WHERE n.id=? AND o.id=? AND n.rowid>o.rowid'
        ).get(run,old.run);
        need(later&&finished.has(old.stage)&&!old.busy&&
          !Object.values(old.advisors||{}).some(s=>s==='unknown'||s==='pending'),
          '这项请求已有记录，未再次发送。请查看原任务进度。');
      }
      const r=run===undefined?start('单次咨询'):owned(run);
      fresh(r);
      need(r.stage==='new'&&!r.advisors,'这项任务已咨询过或已进入执行，不能重发。');
      r.advisors=Object.fromEntries(members.map(m=>[m,'pending']));
      if(bundle){
        need(run&&bundle.items?.length&&bundle.preview.approval===plan.work.approval&&canStop);
        availableFiles(bundle.items.map(x=>x.path),r.run,true);
        r.work=require('./workshop.cjs').reserve(root,folder(r),bundle);
        r.backup=true;r.lastHash=fingerprint(r);
      }
      if(plan&&plan.reason!=='legacy'){
        const {domain,effort,reason,evidence}=plan;
        r.dispatch={domain,effort,reason,sources:evidence.count,sourceState:evidence.state};
        if(plan.discussionPoints)r.dispatch.points={};
        if(plan.learning)r.dispatch.learning=plan.learning;
        if(plan.workload)r.dispatch.workload=plan.workload;
        if(plan.dsh&&members.includes('dsh')){
          const {batches,reasoning,review,reviewEffort}=plan.dsh;
          need(Number.isSafeInteger(batches)&&batches>0&&['low','high','max'].includes(reasoning));
          r.dispatch.dsh={batches,completed:0,reasoning};
          if(plan.dsh.isolated)r.dispatch.dsh.isolated=true;
          if(plan.dsh.reviewMode)r.dispatch.dsh.reviewMode=plan.dsh.reviewMode;
          if(plan.batchOwner==='dsh')r.dispatch.batchOwner='dsh';
          if(review&&binding){
            need(['high','deep'].includes(reviewEffort)&&/^[0-9a-f]{64}$/.test(binding));
            r.reviewBinding=binding;
            Object.assign(r.dispatch.dsh,{reviewStatus:'planned',reviewEffort});
          }
        }
      }
      r.stage='consulting';r.busy={pid:process.pid,kind:'consult',canStop};
      const started=Date.now();
      for(const id of members){
        if(!['agy','claude','gpt','dsh',...require('./provider-list.cjs').ids].includes(id))continue;
        reserveCount(r.run,id,started,id==='dsh'?'deepseek-flash':models?.get(id)??null);
      }
      db.prepare('INSERT OR REPLACE INTO sent VALUES(?,?)').run(stamp,r.run);
      save(r);
      return r.run;
    });
  }
  // A second CLI can only request cancellation. The original process owns
  // its children and stops pending advisors itself, never by an external PID.
  function stopRequested(run){
    const {busy}=read(run);
    return busy?.kind==='consult'&&busy.pid===process.pid&&busy.stopRequested===true;
  }
  function reserveReview(run,binding){
    return tx(()=>{
      const r=owned(run),d=r.dispatch?.dsh;
      need(!r.busy&&r.stage==='advised'&&r.advisors?.dsh==='ok'&&d?.reviewStatus==='ready'&&
        d.completed===d.batches&&binding&&binding===r.reviewBinding&&
        Object.values(r.advisors).every(s=>s==='ok'),'没有可用的本轮复核，未发送。');
      const slots=new Set(db.prepare("SELECT c.agent FROM advisor_counts c JOIN advisor_reservations a "+
        "ON a.run=c.run AND a.agent=c.agent AND a.started=c.started WHERE c.run=? AND c.status='ok'").all(run).map(row=>row.agent));
      const ids=Object.keys(r.advisors);
      need(slots.size===ids.length+d.batches-1&&ids.every(id=>slots.has(id)),'此前回执不完整，未发起复核。');
      for(let i=2;i<=d.batches;i++)need(slots.has('dsh.'+i),'此前批次不完整，未发起复核。');
      reserveCount(run,'dsh.review',Date.now(),'deepseek-flash');
      r.stage='consulting';r.busy={pid:process.pid,kind:'consult',canStop:true,dshSlot:'dsh.review'};
      delete r.reviewBinding;d.reviewStatus='pending';save(r);
      return d.reviewEffort;
    });
  }
  function receipt(run,id,status,usage,slot=id,parts,issue,details,points){
    return tx(()=>{
      const r=read(run);
      const d=r.dispatch?.dsh,review=slot==='dsh.review';
      need(r.busy?.kind==='consult'&&r.busy.pid===process.pid&&
        slot===(id==='dsh'?r.busy.dshSlot??id:id)&&
        (review?id==='dsh'&&d?.reviewStatus==='pending':r.advisors[id]==='pending'));
      need(['ok','failed','unavailable','truncated','cancelled'].includes(status));
      if(r.work){
        need(!review&&id===slot);
        if(status==='ok'){
          need(parts,'工作稿或验收条件缺失。');
          require('./workshop.cjs').receipt(folder(r),r.work,id,parts);
        }
        if(issue==='invalid-delivery')r.work.invalid[id]=1;
      }
      // A missing count or failed attempt never implies a free request.
      const valid=n=>Number.isSafeInteger(n)&&n>=0;
      const known=valid(usage?.input)&&valid(usage?.output)&&valid(usage.input+usage.output)&&
          (usage.cached===undefined||valid(usage.cached)&&usage.cached<=usage.input);
      if(['agy','claude','gpt','dsh',...require('./provider-list.cjs').ids].includes(id)){
        const saved=db.prepare('UPDATE advisor_counts SET ended=?,status=?,input=?,output=?,cached=? WHERE run=? AND agent=? AND status=?')
          .run(Date.now(),status,known?usage.input:null,known?usage.output:null,known?usage.cached??null:null,run,slot,'pending');
        need(saved.changes===1,'用量回执未能保存，请核对原任务，不要重发。');
        links.record(db,run,id,slot,known?usage:null,details);
      }
      if(r.dispatch?.points&&status==='ok'){
        need(!review&&id===slot&&['agy','claude','dsh',...require('./provider-list.cjs').ids].includes(id)&&
          require('./decisions.cjs').validKinds(points));
        r.dispatch.points[id]=points;
      }
      if(review)d.reviewStatus=status;
      else{
        if(id==='dsh'&&d&&status==='ok')d.completed++;
        if(id==='dsh'&&d&&status==='ok'&&d.completed<d.batches){
          if(!r.busy.stopRequested){
            const next='dsh.'+(d.completed+1);
            reserveCount(run,next,Date.now(),'deepseek-flash');
            r.busy.dshSlot=next;save(r);return next;
          }
          status='cancelled';
        }
        r.advisors[id]=status;
      }
      if(!Object.values(r.advisors).includes('pending')){
        if(d?.reviewStatus==='planned'){
          d.reviewStatus=!r.busy.stopRequested&&Object.values(r.advisors).every(s=>s==='ok')?'ready':'skipped';
          if(d.reviewStatus==='skipped')delete r.reviewBinding;
        }
        if(r.work)require('./workshop.cjs').finalize(r.work,r.advisors);
        delete r.busy;r.stage='advised';
      }
      save(r);return null;
    });
  }
  function seal(r){
    if(r.backup){
      need(fingerprint(r)===r.lastHash,'文件已变，请重新核对。');
      if(!snap.inspect(root,folder(r)).sealed)snap.seal(root,folder(r));
      need(fingerprint(r)===r.lastHash,'文件已变，请重新核对。');
    }
  }
  async function verify(d){
    const tests=d.tests;
    need(Array.isArray(tests)&&tests.length>=1&&tests.length<=8&&
      tests.every(a=>Array.isArray(a)&&a.length>=2&&a.length<=64&&a.every(v=>typeof v==='string'&&v.length<512&&!sensitive.test(v))),
      '请提供本轮要运行的可信测试参数。');
    const plan=hash(tests);
    const job=tx(()=>{
      const r=owned(d.run);fresh(r);
      need(!r.work&&!r.sequence,'此项任务已绑定分工或连续验收，请沿用原任务的分步验收。');
      need(r.backup,'先备份待改文件，再修改和验收。');
      need(!r.plan||r.plan===plan,'本次验收需使用原测试清单。');
      const before=fingerprint(r);
      need(!r.failedHash||r.failedHash!==before,'先修复失败项，未改动的版本不重复运行。');
      r.busy={pid:process.pid,kind:'check',ticket:randomUUID()};
      r.lastHash=before;
      save(r);return r.busy;
    });
    const results=[];
    let diagnostic;
    for(const argv of tests){
      const result=await runCheck(root,argv);
      results.push({...result,command:['passed','failed','timeout','signal'].includes(result.reason)?argv:undefined});
      if(!result.ok){diagnostic=result.diagnostic;break;}
    }
    return tx(()=>{
      const r=read(d.run);
      need(r.busy?.ticket===job.ticket);delete r.busy;
      const failed=results.find(t=>!t.ok);
      const changed=fingerprint(r)!==r.lastHash;
      const incomplete=changed||!!(failed&&!['failed','timeout','signal'].includes(failed.reason));
      const passed=!changed&&!failed;
      r.checks.push({time:now(),passed,changedDuringCheck:changed,results});
      r.checks=r.checks.slice(-12);
      if(passed){
        r.failures=0;r.stage='verified';delete r.next;seal(r);
      }else if(incomplete){
        r.stage='needs-check';
      }else{
        r.plan=plan;r.failures++;r.failedHash=r.lastHash;
        r.stage=r.failures>=3?'paused':'repair';
        if(r.stage==='paused')seal(r);
      }
      save(r);
      return {...summary(r),check:r.checks.at(-1),diagnostic};
    });
  }
  async function action(d){
    need(d&&typeof d==='object'&&!Array.isArray(d));
    if(['planSteps','advance','pauseSteps','amend'].includes(d.action))
      return require('./steps.cjs').execute(d,{root,key,tx,read:owned,save,folder,summary,alive,seal,fingerprint,runCheck});
    if(handoff.actions.has(d.action))return tx(()=>handoff.execute(d,{db,root,key,read,save,folder,summary,fingerprint}));
    if(memory.actions.has(d.action))return tx(()=>memory.execute(d,{db,key}));
    if(['habitStatus','habits','recallHabit','previewHabit','saveHabit','guidance'].includes(d.action))
      return tx(()=>require('./habits.cjs').execute(d,{db,key}));
    if(d.action==='linkUsage')return tx(()=>links.link(db,root,d,owned,fresh));
    if(d.action==='check')return verify(d);
    if(d.action==='status'){
      if(d.run)return detail(read(d.run));
      const offset=d.offset??0;
      need(Number.isSafeInteger(offset)&&offset>=0);
      const recent=db.prepare('SELECT data FROM runs ORDER BY rowid DESC LIMIT 17 OFFSET ?').all(offset).map(x=>summary(JSON.parse(x.data)));
      const more=recent.length>16?offset+16:undefined;
      return {project:key.slice(0,12),memory:memory.summary(db),recent:recent.slice(0,16),more};
    }
    return tx(()=>{
      if(d.action==='begin')return summary(start(d.label));
      const r=owned(d.run);
      if(['effects','previewEffects','saveEffects'].includes(d.action))
        return require('./effects.cjs').execute(d,{db,key,r,current:()=>detail(r).stage});
      if(['compare','checkPoint','combine'].includes(d.action))
        return require('./decisions.cjs').action(d,r,db,save,id=>{
          const other=owned(id);
          need(other.owner?.host==='codex'&&!other.lastTransfer&&!other.busy,'请选本对话已完成的测试。');
          return detail(other);
        });
      if(d.action==='review'){
        if(r.backup)need(detail(r).stage==='verified','当前版本尚未通过验收或文件已变化。');
        return contributions.review(db,r,d);
      }
      if(d.action==='stopWaiting'){
        need(d.confirmed===true,'请先确认停止等待本次未完成的答复。');
        need(r.stage==='consulting'&&r.busy?.kind==='consult'&&r.busy.canStop===true&&alive(r.busy.pid),
          '没有可停止的等待。请查看这次任务的进度。');
        if(!r.busy.stopRequested){r.busy.stopRequested=true;save(r);}
        return summary(r);
      }
      if(d.action==='reconcile'){
        need(d.confirmed===true&&r.busy&&!alive(r.busy.pid),'仍在执行或未确认中断。');
        if(r.busy.kind==='steps'){
          require('./steps.cjs').authorize(r,true);
          r.sequence.hold='interrupted';r.sequence.phase='suspended';
          if(r.work)r.work.phase='suspended';
          delete r.busy;r.stage='interrupted';return summary(save(r));
        }
        if(r.work)r.work.phase='incomplete';
        if(r.dispatch?.dsh?.reviewStatus==='pending')r.dispatch.dsh.reviewStatus='unknown';
        if(r.dispatch?.dsh?.reviewStatus==='planned')r.dispatch.dsh.reviewStatus='skipped';
        delete r.reviewBinding;
        for(const id of Object.keys(r.advisors||{}))if(r.advisors[id]==='pending')r.advisors[id]='unknown';
        db.prepare("UPDATE advisor_counts SET status='unknown' WHERE run=? AND status='pending'").run(r.run);
        delete r.busy;r.stage='interrupted';return summary(save(r));
      }
      need(!r.busy,'尚有操作在进行或结果未知。');
      if(d.action==='restore'){
        need(r.backup&&!['restored','partial-restore'].includes(r.stage));
        if(r.work||r.sequence)require('./steps.cjs').authorize(r);
        const target=folder(r),token=hash([r.run,r.updated,r.owner?.nonce,fingerprint(r)]);
        if(d.apply!==true)return {...snap.restore(root,target),preview:token};
        need(d.confirmed===true&&d.preview===token,'请先预览恢复清单并确认，文件有变时重新核对。');
        availableFiles(snap.inspect(root,target).files,r.run);
        const report=snap.restore(root,target,{apply:true});
        r.stage=report.manual.length?'partial-restore':'restored';r.lastHash=fingerprint(r);delete r.next;save(r);
        return report;
      }
      if(d.action==='close'){
        need(d.confirmed===true&&!finished.has(r.stage));
        if(r.work||r.sequence)require('./steps.cjs').authorize(r,true);
        if(d.seal===true){
          if(r.work){
            need(r.work.phase!=='incomplete','未收齐所有工作稿，不能替换原件或封存未核对的工作区。');
            require('./steps.cjs').assertedRows(r,{root,folder});
          }
          seal(r);
        }
        r.stage='closed';return summary(save(r));
      }
      fresh(r);
      need(!r.work&&!r.sequence,'已进入分工或连续验收，请使用原任务分步操作。');
      switch(d.action){
        case 'backup':
          need(!r.backup,'原始备份不能覆盖。');
          availableFiles(d.files,r.run,true);
          snap.capture(root,folder(r),d.files);r.backup=true;r.stage='editing';
          r.lastHash=fingerprint(r);break;
        case 'checkpoint':
          if(r.stage==='new')r.stage='working';
          r.progress=short(d.progress);r.next=short(d.next);r.lastHash=fingerprint(r);break;
        case 'finish':
          need(!r.backup&&!r.failures,'文件更改需要先通过验收。');
          r.progress=short(d.progress);r.stage='done';delete r.next;break;
        default:need(false);
      }
      return summary(save(r));
    });
  }
  return {action,reserve,reserveReview,receipt,stopRequested,
    guardWork:run=>{
      const r=read(run);
      need(r.work&&r.busy?.pid===process.pid&&r.busy.kind==='consult'&&!r.busy.stopRequested);
      require('./workshop.cjs').permitted(r);
      need(fingerprint(r)===r.lastHash&&require('./steps.cjs').unchanged(root,r.work.plan),
        '分工确认后文件有变化，尚未发出的请求已停止。');
    },
    history:domain=>require('./adaptive.cjs').byDomain(db,domain),
    prepareWork:(input,plan,brief,providers,approval)=>require('./workshop.cjs').prepare(input,plan,root,brief,providers,approval),
    close:()=>db.close()};
}
module.exports={project,hash,projectKey};
