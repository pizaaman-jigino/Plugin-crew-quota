'use strict';
// One write-once snapshot per edit batch. No Git operations or directory enumeration in the project.
const fs = require('node:fs');
const path = require('node:path');
const {createHash,randomUUID} = require('node:crypto');
const MAX = 8*1024*1024, TOTAL = 4*MAX;
const hash = data => createHash('sha256').update(data).digest('hex');
const digest = obj => hash(JSON.stringify(obj));
const stat = p => fs.lstatSync(p,{throwIfNoEntry:false});
const canonical = p => process.platform === 'win32' ? p.toLowerCase() : p;
function check(ok,message='备份损坏或不属于当前项目，已停止。') {
  if (!ok) throw Error(message);
}
const unsafe = '请使用项目内的普通文件，不能包含链接、敏感信息或特殊路径。';
const tooBig = '备份最多 64 个文件，每个不超过 8 MiB，总计不超过 32 MiB。';
const reserved = /^(?:aux|con|conin\$|conout\$|prn|nul|(?:com|lpt)[0-9¹²³])(?:\s*\.|$)/i;
const privateName = /^(?:\.git|\.hg|\.svn|\.ssh|\.aws|\.gnupg|\.kube|\.docker|\.codex|\.netrc|\.npmrc|\.pypirc|\.env(?:[._-].*)?|id_(?:rsa|ed25519|dsa|ecdsa)(?:\..*)?|auth\.json|.*\.(?:key|pem|pfx|p12|kdbx|jks))$|(?:^|[._-])(?:credentials?|secrets?|tokens?|passwords?|api[_-]?key)(?:[._-]|$)/i;
const privateData = /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----|\b(?:sk-|gh[pousr]_|github_pat_|AKIA)[\w-]{12,}|\b(?:bearer|basic)\s+[\w.+/=-]{12,}|(?:api[_-]?key|password|passphrase|(?:access|auth|refresh)[_-]?token|client[_-]?secret|cookie|密码|密钥|口令)["'”’]?\s*[:=：]\s*["']?[^\s"']{4,}/i;
function containsPrivateData(file,data) {
  let text=data.toString('utf8');
  // Only an unquoted JS environment-property reference can qualify. The
  // source contains a variable, no value. Never exempt a file or a literal.
  if(/\.[cm]?js$/i.test(file)&&!data.includes(0)) {
    text=text.replace(/([,{]\s*)([A-Z][A-Z0-9_]*_API_KEY)\s*:\s*(?:process\.env\.\2|pipe\.token)(?=\s*[,}])/g,'$1');
  }
  const blocked=s=>privateData.test(s)||(s.includes('\\')&&privateData.test(s.replace(/\\+["']?/g,x=>x.endsWith('\\')?x:x.at(-1))));
  return blocked(text)||(data.includes(0)&&blocked(data.toString('utf16le')));
}
function validate(files) {
  check(Array.isArray(files) && files.length>0 && files.length<=64,tooBig);
  const keys = new Set();
  for (const file of files) {
    check(typeof file==='string' && file.length<=1024 && file.isWellFormed(),unsafe);
    const parts = file.split(/[\\/]/);
    for (const s of parts) check(s && !/[\x00-\x1f:*?"<>|]|[. ]$|~\d/.test(s)
      && !reserved.test(s) && !privateName.test(s),unsafe);
    const key = parts.join('/').toLowerCase();
    check(!keys.has(key),unsafe);
    keys.add(key);
  }
  for (const key of keys) for (const other of keys) check(!other.startsWith(key+'/'),unsafe);
}
function normal(p,s,directory) {
  check(s && !s.isSymbolicLink() && (directory ? s.isDirectory() : s.isFile() && s.nlink===1)
    && canonical(fs.realpathSync.native(p))===canonical(p),unsafe);
}
function folder(p,create=false) {
  const base = path.parse(p).root;
  let here = base;
  for (const part of p.slice(base.length).split(path.sep).filter(Boolean)) {
    here = path.join(here,part);
    let s = stat(here);
    if (!s && !create) return false;
    if (!s) { fs.mkdirSync(here,{mode:0o700}); s=stat(here); }
    normal(here,s,true);
  }
  return true;
}
function locations(root,dir,create=false) {
  for (const p of [root,dir]) check(typeof p==='string' && path.isAbsolute(p)
    && !/^[\\/]{2}/.test(p) && !p.split(/[\\/]/).includes('..')
    && (process.platform!=='win32'||/^[a-z]:[\\/]/i.test(p)),unsafe);
  root=path.resolve(root); dir=path.resolve(dir);
  const separate = rel => rel.startsWith('..'+path.sep) || path.isAbsolute(rel);
  check(separate(path.relative(root,dir)) && separate(path.relative(dir,root)),unsafe);
  check(folder(root) && folder(dir,create), '请检查项目或备份目录。');
  return {root,dir};
}
function read(p,limit) {
  const s=stat(p);
  if (!s) return null;
  normal(p,s,false);
  check(s.size<=limit,tooBig);
  const fd=fs.openSync(p,fs.constants.O_RDONLY|(fs.constants.O_NOFOLLOW||0));
  try {
    const same = t => t.isFile() && t.nlink===1 && t.dev===s.dev && t.ino===s.ino &&
      t.size===s.size && t.ctimeMs===s.ctimeMs && t.mtimeMs===s.mtimeMs;
    check(same(fs.fstatSync(fd)),unsafe);
    const data=Buffer.alloc(s.size);
    let at=0;
    while (at<data.length) {
      const n=fs.readSync(fd,data,at,data.length-at,null);
      check(n>0,unsafe); at+=n;
    }
    check(same(fs.fstatSync(fd)) && same(fs.lstatSync(p)),unsafe);
    return {data,hash:hash(data),mode:s.mode&0o777};
  } finally { fs.closeSync(fd); }
}
function put(p,data,mode=0o600) {
  const fd=fs.openSync(p,'wx',mode);
  try { fs.writeFileSync(fd,data); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
}
function writeRecord(p,record) { put(p,JSON.stringify({record,checksum:digest(record)})); }
function record(p) {
  const f=read(p,512*1024);
  if (!f) return null;
  let box;
  try { box=JSON.parse(f.data.toString()); } catch { check(false); }
  check(box?.record && box.checksum===digest(box.record));
  return box.record;
}
const fileAt = (root,file) => path.join(root,...file.split(/[\\/]/));
const signature = f => f ? [f.hash,f.mode] : null;
const equal = (a,b) => a?.hash===b?.hash && a?.mode===b?.mode;
function current(p,limit=MAX) {
  if (!folder(path.dirname(p))) return null;
  const f=read(p,limit);
  if (f) check(!containsPrivateData(p,f.data),unsafe);
  return f;
}
function scan(root,files) {
  let left=TOTAL;
  return files.map(file=>{
    const f=current(fileAt(root,file),Math.min(MAX,left));
    if (f) left-=f.data.length;
    return f;
  });
}
function capture(root,dir,files) {
  validate(files);
  ({root,dir}=locations(root,dir,true));
  check(!fs.readdirSync(dir).length,'此备份目录已使用，请另建一个。');
  const originals=scan(root,files);
  originals.forEach((f,i)=>{ if (f) put(path.join(dir,i+'.bin'),f.data); });
  writeRecord(path.join(dir,'original.json'),{version:1,project:hash(canonical(root)),files,states:originals.map(signature)});
  return inspect(root,dir);
}
function load(root,dir) {
  ({root,dir}=locations(root,dir));
  const origin=record(path.join(dir,'original.json'));
  check(origin?.version===1 && origin.project===hash(canonical(root)));
  const {files,states}=origin;
  validate(files);
  check(Array.isArray(states) && states.length===files.length);
  let left=TOTAL;
  const originals=states.map((state,i)=>{
    const saved=read(path.join(dir,i+'.bin'),Math.min(MAX,left));
    if (state===null) { check(!saved); return null; }
    check(saved && Array.isArray(state) && saved.hash===state[0] && Number.isInteger(state[1]) && state[1]>=0 && state[1]<=0o777);
    left-=saved.data.length;
    return {...saved,mode:state[1]};
  });
  const sealPath=path.join(dir,'seal.json'), sealed=record(sealPath);
  if (sealed) check(sealed.origin===digest(origin) && Array.isArray(sealed.states) && sealed.states.length===files.length);
  const now=scan(root,files);
  const changed=files.filter((_,i)=>!equal(originals[i],now[i]));
  const conflicts=sealed ? files.filter((_,i)=>digest(signature(now[i]))!==digest(sealed.states[i])) : [];
  return {root,origin,sealPath,originals,now,report:{files,sealed:!!sealed,changed,conflicts}};
}
function inspect(root,dir) { return load(root,dir).report; }
function fingerprint(root,dir) {
  const {origin,now}=load(root,dir);
  return digest([origin.project,origin.files,now.map(signature)]);
}
function seal(root,dir) {
  const {origin,sealPath,now,report}=load(root,dir);
  check(!report.sealed,'已封存，不能替换原记录。');
  writeRecord(sealPath,{origin:digest(origin),states:now.map(signature)});
  return inspect(root,dir);
}
const conflict='文件已变动，请手动核对。';
function stage(p,f) {
  const tmp=path.join(path.dirname(p),'.crew-'+randomUUID()+'.tmp');
  put(tmp,f.data,f.mode);
  if (process.platform!=='win32') fs.chmodSync(tmp,f.mode);
  return tmp;
}
function publish(p,tmp,before) {
  check(equal(current(p),before),conflict);
  if (before) return fs.renameSync(tmp,p); // Atomic same-directory replacement.
  // Reserve a previously deleted name exclusively, including on drives without hard links.
  const fd=fs.openSync(p,'wx',0o600);
  let marker;
  try { marker=fs.fstatSync(fd); } finally { fs.closeSync(fd); }
  const ours=()=>{
    const s=stat(p);
    return s?.isFile() && s.size===0 && s.nlink===1 && s.dev===marker.dev && s.ino===marker.ino &&
      s.mtimeMs===marker.mtimeMs;
  };
  try { check(ours(),conflict); fs.renameSync(tmp,p); }
  catch (error) { if (ours()) fs.unlinkSync(p); throw error; }
}
function restore(root,dir,{apply=false}={}) {
  const {root:base,originals,now,report}=load(root,dir);
  const manual=[], jobs=[];
  report.files.forEach((file,i)=>{
    if (equal(originals[i],now[i])) return;
    if (!originals[i]) manual.push(file); // Never delete a newly created file.
    else jobs.push({file,p:fileAt(base,file),original:originals[i],before:now[i]});
  });
  const result={...report,manual,applied:false,restored:[]};
  if (apply!==true) return result;
  check(report.sealed,'尚未封存，不能自动恢复。');
  check(!report.conflicts.length,conflict);
  for (const {p} of jobs) check(folder(path.dirname(p)),'原目录已移除，请手动恢复。');
  const done=[];
  try {
    for (const job of jobs) job.tmp=stage(job.p,job.original);
    check(!inspect(root,dir).conflicts.length,conflict);
    for (const job of jobs) {
      publish(job.p,job.tmp,job.before);
      done.push(job);
    }
  } catch (error) {
    // No portable multi-file transaction. Revert completed replacements if still untouched.
    let partial=false;
    for (const job of done.reverse()) {
      try {
        if (job.before) {
          job.undo=stage(job.p,job.before);
          publish(job.p,job.undo,job.original);
        } else {
          check(equal(current(job.p),job.original),conflict);
          fs.unlinkSync(job.p);
        }
      } catch { partial=true; }
    }
    if (partial) throw Error('恢复中断，部分文件需手动核对，备份仍保留。');
    throw error;
  } finally {
    for (const job of jobs) for (const p of [job.tmp,job.undo]) if (p && stat(p)) fs.unlinkSync(p);
  }
  return {...result,applied:true,restored:jobs.map(j=>j.file)};
}
// Read each declared target once, with the same restrictions as backup.
// A missing leaf is legal, a missing/redirected parent is not.
function scope(root,files){
  validate(files);
  check(path.isAbsolute(root)&&folder(root),unsafe);
  for(const name of files)check(folder(path.dirname(fileAt(root,name))),unsafe);
  return scan(root,files);
}
function makeText(file,text,before){
  const data=Buffer.from(text,'utf8');
  check(data.length<=MAX&&text.isWellFormed()&&!text.includes('\x00')&&!containsPrivateData(file,data),unsafe);
  return {data,hash:hash(data),mode:before?.mode??0o600};
}
function replaceOne(root,file,before,after){
  validate([file]);
  const p=fileAt(root,file);
  check(folder(path.dirname(p))&&equal(current(p),before),conflict);
  const tmp=stage(p,after);
  try{
    check(folder(path.dirname(p))&&current(tmp)?.hash===after.hash,conflict);
    publish(p,tmp,before);
    check(folder(path.dirname(p))&&current(p)?.hash===after.hash,conflict);
  }finally{
    if(folder(path.dirname(p))&&stat(tmp)&&current(tmp)?.hash===after.hash)fs.unlinkSync(tmp);
  }
}
function partFile(dir,member,key){
  check(['agy','claude','gpt','dsh','host'].includes(member)&&/^[a-z][a-z0-9_]{0,30}$/.test(key));
  return path.join(dir,'work-v1',member,key+'.part');
}
function writePart(dir,member,key,value){
  const file=partFile(dir,member,key);
  check(folder(path.dirname(file),true),unsafe);
  const part=makeText(file,value,null);
  put(file,part.data);
  return part.hash;
}
function readPart(dir,member,key,expected){
  const file=partFile(dir,member,key),part=current(file,256*1024);
  check(part&&part.hash===expected,'独立工作稿缺失或有变动，请保留现场，不能自动重发。');
  return part.data.toString('utf8');
}
function originalSet(root,dir){
  const {originals,now,origin}=load(root,dir);
  return {originals,now,files:origin.files};
}
// A disposable copy contains only the candidate targets and the tests and
// inputs explicitly approved by the host. It is not a sandbox for arbitrary code.
function testTree(files,states){
  validate(files);
  check(files.length===states.length&&states.every(Boolean));
  check(states.reduce((n,f)=>n+f.data.length,0)<=TOTAL,tooBig);
  const temp=fs.realpathSync.native(require('node:os').tmpdir());
  check(path.isAbsolute(temp)&&!temp.startsWith('\\\\')&&folder(temp),unsafe);
  const dir=fs.mkdtempSync(path.join(temp,'crew-check-'));
  check(folder(dir)&&path.dirname(dir)===temp&&/^crew-check-\w{6}$/.test(path.basename(dir)),unsafe);
  const inode=stat(dir),owned=[],dirs=new Set([dir]);
  function ours(){
    const s=stat(dir);
    return folder(dir)&&s.dev===inode.dev&&s.ino===inode.ino;
  }
  function dispose(){
    // Never recursively follow a link, delete an unexpected file, or operate
    // on a replacement folder after a test interferes with its working copy.
    if(!ours())return false;
    for(const {p,hash} of owned)try{
      if(folder(path.dirname(p))&&read(p,MAX)?.hash===hash)fs.unlinkSync(p);
    }catch{}
    for(const d of [...dirs].sort((a,b)=>b.length-a.length))try{
      if(folder(d))fs.rmdirSync(d);
    }catch{}
    return !stat(dir);
  }
  function same(){
    return ours()&&scan(dir,files).every((f,i)=>f?.hash===states[i].hash);
  }
  try{
    files.forEach((name,i)=>{
      const p=fileAt(dir,name),f=states[i];
      check(folder(path.dirname(p),true),unsafe);
      for(let d=path.dirname(p);d!==dir;d=path.dirname(d)){
        check(d.startsWith(dir+path.sep),unsafe);dirs.add(d);
      }
      put(p,f.data,f.mode);owned.push({p,hash:f.hash});
    });
    check(same(),conflict);
    return {dir,same,dispose};
  }catch(error){dispose();throw error;}
}
module.exports={capture,seal,restore,inspect,fingerprint,scope,makeText,replaceOne,writePart,readPart,signature,originalSet,testTree};
