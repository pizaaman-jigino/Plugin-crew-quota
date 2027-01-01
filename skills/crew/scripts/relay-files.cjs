'use strict';
// The host's Drive connector is the only transport. Never open a URL, start
// a sync client, accept an arbitrary local path, or read a project file.
const fs=require('node:fs'),path=require('node:path');
const {need}=require('./local-data.cjs');
const fmt=require('./relay-format.cjs');
const idRE=/^[A-Za-z0-9_-]{10,180}$/;
const privacy='没有核实为你自己独享的云端硬盘目录或文件。已停止接力，请检查共享设置和账号。';
const mismatch='目录、文件或上次确认的内容有变化，请刷新后再试。';
const unsafe='本机接力目录或临时文件异常。未覆盖任何文件。';
function privateItem(m){
  need(m&&typeof m==='object'&&!Array.isArray(m)&&typeof m.id==='string'&&idRE.test(m.id)&&
    m.shared===false&&m.current_user_can_share===true&&m.drive_id===null&&!m.shortcut_target_id&&
    Array.isArray(m.permissions)&&m.permissions.length===1&&m.permissions[0]?.type==='user'&&m.permissions[0]?.role==='owner',privacy);
}
function folder(m){
  privateItem(m);
  need(m.mime_type==='application/vnd.google-apps.folder'&&m.title===fmt.name(m.title)&&!/[\\/]/.test(m.title),privacy);
  return {id:m.id,title:m.title};
}
function match(m,target){
  const f=folder(m);
  need(f.id===target?.id&&f.title===target.title,mismatch);
  return f;
}
function file(m,target){
  privateItem(m);
  need(Array.isArray(m.parent_ids)&&m.parent_ids.length===1&&m.parent_ids[0]===target.id&&m.mime_type==='application/json',privacy);
  need(typeof m.size==='string'&&/^[1-9]\d{0,4}$/.test(m.size)&&Number(m.size)<=fmt.MAX_BYTES,mismatch);
  return {...fmt.split(m.title),driveId:m.id,sha:fmt.checkId(m.sha256_checksum),size:Number(m.size)};
}
function inventory(items,complete,target){
  need(complete===true&&Array.isArray(items)&&items.length<=4096,'还没列完接力目录，请核对所有分页。');
  const entries=new Map(),ids=new Set();
  for(const m of items){
    const entry=file(m,target);
    need(!ids.has(entry.driveId),mismatch);ids.add(entry.driveId);
    if(entries.has(entry.id)){
      const twin=entries.get(entry.id);
      need(twin.sha===entry.sha&&twin.project===entry.project&&twin.size===entry.size,mismatch);
      continue;
    }
    entries.set(entry.id,entry);
  }
  return entries;
}
function validate(raw,entries){
  const rec=fmt.parse(raw),info=entries.get(rec.id);
  need(info&&info.project===rec.project&&info.size===Buffer.byteLength(raw)&&info.sha===fmt.sha(raw),mismatch);
  return rec;
}
function directory(root){
  const p=path.join(root,'relay-out-v1');
  try{fs.mkdirSync(p,{mode:0o700});}catch(e){if(e.code!=='EEXIST')throw e;}
  const st=fs.lstatSync(p);
  need(st.isDirectory()&&!st.isSymbolicLink()&&fs.realpathSync.native(p)===p,unsafe);
  return p;
}
function safeFile(p){
  const st=fs.lstatSync(p,{throwIfNoEntry:false,bigint:true});
  if(!st)return null;
  need(st.isFile()&&!st.isSymbolicLink()&&st.nlink===1n&&st.size<=BigInt(fmt.MAX_BYTES)&&fs.realpathSync.native(p)===p,unsafe);
  return st;
}
function localFile(root,item,remove=false,readCard=false){
  const p=path.join(directory(root),fmt.filename(item)),st=safeFile(p);
  let card;
  if(!st){need(remove,unsafe);return null;}
  const fd=fs.openSync(p,fs.constants.O_RDONLY|(fs.constants.O_NOFOLLOW||0));
  try{
    const cur=fs.fstatSync(fd,{bigint:true});
    need(cur.dev===st.dev&&cur.ino===st.ino&&cur.nlink===1n&&cur.size===st.size&&cur.isFile(),unsafe);
    const buf=Buffer.alloc(fmt.MAX_BYTES+1);
    const len=fs.readSync(fd,buf,0,buf.length,0);
    need(BigInt(len)===st.size&&fmt.sha(buf.subarray(0,len))===item.sha,unsafe);
    if(readCard)card=fmt.parse(buf.subarray(0,len).toString('utf8')).card;
    buf.fill(0);
  }finally{fs.closeSync(fd);}
  const end=safeFile(p);
  need(end?.dev===st.dev&&end.ino===st.ino&&end.size===st.size,unsafe);
  if(remove)fs.unlinkSync(p);
  return remove?null:readCard?card:p;
}
function stage(root,rec){
  const raw=JSON.stringify(rec),filename=fmt.filename(rec);
  const p=path.join(directory(root),filename);
  const fd=fs.openSync(p,'wx',0o600);
  try{fs.writeFileSync(fd,raw,'utf8');fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
  const item={...fmt.header(rec),sha:fmt.sha(raw),size:Buffer.byteLength(raw)};
  localFile(root,item);
  return item;
}
module.exports={folder,match,inventory,validate,stage,localFile,unsafe,mismatch};
