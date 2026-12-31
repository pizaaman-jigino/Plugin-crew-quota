'use strict';
// Only the OS account owns these files. No executable settings or project-local files.
const fs=require('node:fs'),path=require('node:path');
const {createHash,randomUUID}=require('node:crypto');
const prefs=require('./preferences.cjs');
const sha=data=>createHash('sha256').update(data).digest('hex');
const stale='分工、项目或设置已变化，请重新预览。 / Assignments, project or settings changed. Preview again.';
const unsafe='无法安全读取分工。请检查文件与权限，未派工。 / Cannot safely read assignments. Check files and permissions. Nothing sent.';
function need(ok,publicMessage=unsafe){if(!ok)throw Object.assign(Error(),{publicMessage});}
function filename(scope,key){
  need(scope==='personal'||scope==='project'&&/^[0-9a-f]{64}$/.test(key));
  return 'assignments'+(scope==='personal'?'':'-'+key)+'.json';
}
function read(dir,name,validate){
  const file=dir&&path.join(dir,name);
  const st=file&&fs.lstatSync(file,{throwIfNoEntry:false});
  if(!st)return {version:'none',data:null};
  const ok=s=>s.isFile()&&!s.isSymbolicLink()&&s.nlink===1&&s.size<=32768;
  need(ok(st));
  const fd=fs.openSync(file,fs.constants.O_RDONLY|(fs.constants.O_NOFOLLOW||0));
  let bytes;
  try{
    const current=fs.fstatSync(fd);
    need(ok(current)&&current.dev===st.dev&&current.ino===st.ino);
    bytes=fs.readFileSync(fd);
  }finally{fs.closeSync(fd);}
  try{
    const obj=JSON.parse(bytes.toString('utf8'));
    need(obj.schema===1&&Object.keys(obj).length===3&&typeof obj.revision==='string'&&/^[0-9a-f-]{36}$/.test(obj.revision));
    return {version:sha(bytes),data:validate(obj.data)};
  }catch{need(false);}
}
function readBoth(validate){
  return prefs.guarded(()=>{
    const pref=prefs.current(),dir=prefs.folder(),key=require('./project.cjs').projectKey(process.cwd());
    const own=read(dir,filename('personal'),x=>validate(x,'personal'));
    const local=read(dir,filename('project',key),x=>validate(x,'project'));
    const version=sha(JSON.stringify(['assignments-1',pref.version,own.version,local.version,key]));
    return {...pref,version,key,personal:own.data,project:local.data};
  });
}
function commit(scope,next,before,reload){
  return prefs.guarded(()=>{
    const dir=prefs.folder(true),lock=path.join(dir,'settings.lock');
    const target=path.join(dir,filename(scope,before.key)),tmp=path.join(dir,'.assignment-'+randomUUID()+'.tmp');
    const json=JSON.stringify({schema:1,revision:randomUUID(),data:next},null,2)+'\n';
    need(Buffer.byteLength(json)<=32768,'分工内容过长。 / Too many assignments.');
    let hold,created=false;
    try{hold=fs.openSync(lock,'wx',0o600);}catch{need(false,'设置正在保存或目录不可写。 / Settings busy or read-only.');}
    try{
      need(reload().version===before.version,stale);
      const fd=fs.openSync(tmp,'wx',0o600);
      created=true;
      try{fs.writeFileSync(fd,json);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
      need(prefs.folder()===dir&&reload().version===before.version,stale);
      fs.renameSync(tmp,target);created=false;
      return reload();
    }finally{
      if(created)try{fs.unlinkSync(tmp);}catch{}
      fs.closeSync(hold);fs.unlinkSync(lock);
    }
  });
}
module.exports={readBoth,commit,sha,need,stale};
