'use strict';
// All paths are selected locally. A payload cannot supply a path, a target
// name or a member list. There is no file watcher, network API or shell.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {need,digest}=require('./local-data.cjs');
const fmt=require('./relay-format.cjs'),pack=require('./portable-format.cjs');
const win=process.platform==='win32';
const MAX_RECORDS=4096;
const canonical=p=>win?p.toLowerCase():p;
const invalid='请选择本机的具体绝对路径。不要用系统目录、快捷方式、链接、网络地址或隐藏的配置目录。';
const replaced='文件或文件夹变过了。请核对位置和版本，重新预览。';
const exists='这个名字已经用过了。请保留原件，换一个名字。';
const wrong='请选择以 .crew.json 结尾的接力文件，或完整的 cr1 单版原件。';
const reserved=/^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³]|conin\$|conout\$)(?:\s*\.|$)/i;
const internal=/^(?:\.git|\.ssh|\.codex|\.agents|\.claude|\.gemini|\.crew-quota|\.gnupg|\.aws|\.kube|\.docker|\.config|\.cache|\.env(?:\..*)?|appdata|\$recycle\.bin|system volume information)$/iu;
function component(c){
  need(c&&c.length<=255&&c!=='.'&&c!=='..'&&!/[. ]$|[\p{Cc}\p{Cf}\p{Cs}<>:"|?*\\/]/u.test(c)&&
    !reserved.test(c)&&!internal.test(c),invalid);
}
function absolute(value){
  need(typeof value==='string'&&value.length<=4096&&value.isWellFormed()&&value.trim()===value,invalid);
  need(win?/^[a-zA-Z]:[\\/]/.test(value):/^\/[^/]/.test(value),invalid);
  const p=win?value.replaceAll('/','\\'):value;
  const root=path.parse(p).root,parts=p.slice(root.length).split(path.sep);
  if(parts.at(-1)==='')parts.pop();
  need(parts.length>0,invalid);
  if(win)need(!/^(?:windows|programdata|program files(?: \(x86\))?)$/iu.test(parts[0]),invalid);
  for(const c of parts)component(c);
  const full=path.join(root,...parts);
  need(canonical(path.resolve(full))===canonical(full),invalid);
  return full;
}
const stat=p=>fs.lstatSync(p,{bigint:true,throwIfNoEntry:false});
const object=s=>[String(s.dev),String(s.ino),String(s.birthtimeNs)];
const stamp=s=>digest([...object(s),String(s.size),String(s.mtimeNs),String(s.ctimeNs)]);
function dir(input,fileParent=false){
  // A specifically chosen file may be at the top of a removable drive.
  // Never turn an entire volume into a connected folder.
  if(fileParent&&win&&/^[a-z]:\\$/i.test(input)){
    const root=fs.realpathSync.native(input),s=stat(root);
    need(canonical(root)===canonical(input)&&s?.isDirectory()&&!s.isSymbolicLink(),invalid);
    return {path:root,identity:digest([canonical(root),...object(s)])};
  }
  const target=absolute(input),base=path.parse(target).root;
  let p=base,s;
  for(const part of target.slice(base.length).split(path.sep)){
    p=path.join(p,part);s=stat(p);
    need(s&&s.isDirectory()&&!s.isSymbolicLink(),invalid);
    need(canonical(fs.realpathSync.native(p))===canonical(p),invalid);
  }
  const real=fs.realpathSync.native(p);
  return {path:real,identity:digest([canonical(real),...object(s)])};
}
function verify(d){
  const current=dir(d.path,true);
  need(current.identity===d.identity,replaced);
  return current;
}
function folder(input,create){
  const target=absolute(input);
  need(canonical(target)!==canonical(fs.realpathSync.native(os.homedir())),invalid);
  const parentPath=path.dirname(target);
  // A dedicated directory directly inside a drive root is valid. A drive
  // root itself cannot be registered or treated as a project folder.
  if(create){
    need(!stat(target),exists);
    const root=path.parse(parentPath).root;
    const parent=parentPath===root?{path:root,identity:digest(object(stat(root)))}:dir(parentPath);
    return {path:path.join(parent.path,path.basename(target)),parent};
  }
  return dir(target);
}
function createFolder(prepared){
  const fresh=folder(prepared.path,true);
  need(digest(fresh)===digest(prepared),replaced);
  fs.mkdirSync(fresh.path,{mode:0o700});
  return dir(fresh.path);
}
function target(raw,open=false){
  const p=absolute(raw),base=path.basename(p);
  need(!base.startsWith('.')&&!raw.endsWith('/')&&!raw.endsWith('\\'),wrong);
  const legacy=open&&/^cr1-.+\.json$/.test(base)&&!base.endsWith('.crew.json');
  if(legacy)fmt.split(base);
  else need(/^.+\.crew\.json$/iu.test(base)&&!/^cr1-/i.test(base),wrong);
  const directory=dir(path.dirname(p),true),file=path.join(directory.path,base);
  if(!open)need(!stat(file),exists);
  return {file,directory,legacy};
}
function checked(p,limit){
  const s=stat(p);
  need(s&&s.isFile()&&s.nlink===1n&&!s.isSymbolicLink()&&s.size>0n&&s.size<=BigInt(limit),replaced);
  need(canonical(fs.realpathSync.native(p))===canonical(p),invalid);
  return s;
}
function read(directory,file,limit){
  verify(directory);need(path.dirname(file)===directory.path,invalid);
  const before=checked(file,limit);
  const fd=fs.openSync(file,fs.constants.O_RDONLY|(fs.constants.O_NOFOLLOW||0));
  let result;
  try{
    const first=fs.fstatSync(fd,{bigint:true});
    need(first.isFile()&&first.nlink===1n&&stamp(before)===stamp(first),replaced);
    const length=Number(first.size),buf=Buffer.alloc(length+1);
    let bytes=0;
    while(bytes<=length){
      const n=fs.readSync(fd,buf,bytes,length+1-bytes,bytes);
      if(!n)break;
      bytes+=n;
    }
    need(bytes===length&&stamp(first)===stamp(fs.fstatSync(fd,{bigint:true})),replaced);
    try{
      result=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(buf.subarray(0,length));
    }catch{need(false,pack.bad);}
    finally{buf.fill(0);}
  }finally{fs.closeSync(fd);}
  verify(directory);need(stamp(checked(file,limit))===stamp(before),replaced);
  return {raw:result,stamp:stamp(before)};
}
function readPackage(input){
  const t=target(input,true),result=read(t.directory,t.file,t.legacy?fmt.MAX_BYTES:pack.LIMIT);
  const data=pack.decode(result.raw,{legacy:t.legacy});
  if(t.legacy)need(fmt.filename(data.tip)===path.basename(t.file),pack.bad);
  return {...data,file:t.file,signature:digest([t,result.stamp,fmt.sha(data.raw)])};
}
function readRecord(directory,filename){
  fmt.split(filename);
  const result=read(directory,path.join(directory.path,filename),fmt.MAX_BYTES);
  const doc=fmt.parse(result.raw);
  need(fmt.filename(doc)===filename,replaced);return doc;
}
function writeFresh(directory,file,raw,limit){
  verify(directory);
  need(path.dirname(file)===directory.path&&Buffer.byteLength(raw)<=limit&&raw.length,invalid);
  need(!stat(file),exists);
  // Exclusive creation works on Windows, including sync locations that
  // prohibit hard links. Never rename over an existing or racing writer.
  let fd,started,complete=false;
  try{
    fd=fs.openSync(file,'wx',0o600);
    started=fs.fstatSync(fd,{bigint:true});
    const same=stat(file);
    need(started.isFile()&&started.nlink===1n&&same&&stamp(started)===stamp(same),replaced);
    verify(directory);
    fs.writeFileSync(fd,raw,'utf8');fs.fsyncSync(fd);
    const end=fs.fstatSync(fd,{bigint:true});
    need(end.size===BigInt(Buffer.byteLength(raw))&&end.nlink===1n,replaced);
    complete=true;
  }catch(e){
    if(e.code==='EEXIST')need(false,exists);
    if(e.publicMessage)throw e;
    need(false,'文件没有写完整，请检查目标目录。没有自动重试。');
  }finally{
    if(fd!==undefined)fs.closeSync(fd);
    if(!complete&&started){
      // A failed write may remove only the partial file just created here.
      try{
        verify(directory);
        const s=stat(file);
        if(s&&s.isFile()&&!s.isSymbolicLink()&&s.nlink===1n&&s.size<BigInt(Buffer.byteLength(raw))&&
          digest(object(s))===digest(object(started)))fs.unlinkSync(file);
      }catch{}
    }
  }
  need(read(directory,file,limit).raw===raw,replaced);
}
function writeRecord(directory,rec){
  const base=fmt.filename(rec);
  writeFresh(directory,path.join(directory.path,base),JSON.stringify(rec),fmt.MAX_BYTES);
}
function writePackage(t,raw){
  const current=target(t.file);
  need(digest(t)===digest(current),replaced);
  writeFresh(t.directory,t.file,raw,pack.LIMIT);
  const result=readPackage(t.file);need(result.raw===raw,replaced);
  return result;
}
function names(directory){
  verify(directory);
  const handle=fs.opendirSync(directory.path),out=[];
  try{
    for(let e;(e=handle.readSync())!==null;){
      if(!/^cr1-/i.test(e.name))continue;
      need(out.length<MAX_RECORDS,'目录记录过多，请选专用文件夹。');
      const tag=fmt.split(e.name);
      out.push({...tag,filename:e.name});
    }
  }finally{handle.closeSync();}
  verify(directory);
  return out.sort((a,b)=>a.filename<b.filename?-1:a.filename>b.filename?1:0);
}
module.exports={dir,folder,verify,createFolder,target,readPackage,readRecord,writePackage,writeRecord,names,exists,invalid,replaced,MAX_RECORDS};
