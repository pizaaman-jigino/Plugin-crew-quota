'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
const {places,skills,stamp,load,ensure,owned,bundle,fingerprint}=require('./lib/manifest.cjs');
const names=Object.keys(places);
const home=()=>fs.realpathSync.native(os.homedir());
const same=(a,b)=>process.platform==='win32'?a.toLowerCase()===b.toLowerCase():a===b;
const exists=p=>!!fs.lstatSync(p,{throwIfNoEntry:false});
function safe(rel,create=false){
  let dir=home();
  ensure(!dir.startsWith('\\\\')&&path.isAbsolute(dir),'请在本机的个人目录安装。');
  for(const part of rel.split('/')){
    ensure(/^[a-z0-9.-]+$/.test(part)&&part!=='.'&&part!=='..');
    dir=path.join(dir,part);
    if(create&&!exists(dir))fs.mkdirSync(dir,{mode:0o700});
    if(exists(dir)){
      const st=fs.lstatSync(dir);
      ensure(st.isDirectory()&&!st.isSymbolicLink()&&same(fs.realpathSync.native(dir),dir),'安装位置含链接或同名文件，已停止。');
    }
  }
  return dir;
}
function doctor(all,hosts=names){
  const rows=[];
  for(const h of hosts)for(const name of skills){
    let status;
    try{
      const dir=safe(places[h]+'/'+name),hash=owned(dir,h,name);
      status=!hash?'absent':hash===fingerprint(bundle(all,h,name))?'current':'different';
    }catch{status='protected';}
    rows.push({host:h,skill:name,status});
  }
  return {platform:process.platform,node:process.version,integrity:'verified',installations:rows,network:false};
}
function put(dir,data,host,name){
  for(const [rel,buf] of Object.entries(data)){
    const to=path.join(dir,rel);
    fs.mkdirSync(path.dirname(to),{mode:0o700,recursive:true});
    fs.writeFileSync(to,buf,{flag:'wx',mode:0o600});
  }
  fs.writeFileSync(path.join(dir,stamp),JSON.stringify({product:'crew-quota',host,name,hash:fingerprint(data)})+'\n',{flag:'wx',mode:0o600});
  ensure(owned(dir,host,name)===fingerprint(data));
}
function pairs(hosts){return hosts.flatMap(h=>skills.map(n=>({h,n})));}
function uuid(token){return /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(token);}
function prior(id){
  ensure(uuid(id),'恢复编号无效。');
  const root=safe('.crew-quota/archives/'+id);
  const receipt=path.join(root,'receipt.json');
  const st=fs.lstatSync(receipt);
  ensure(st.isFile()&&!st.isSymbolicLink()&&st.nlink===1&&st.size<8192);
  const rows=JSON.parse(fs.readFileSync(receipt,'utf8'));
  ensure(Array.isArray(rows)&&rows.length<=6);
  const keys=new Set();
  for(const x of rows){
    ensure(names.includes(x.h)&&skills.includes(x.n)&&!keys.has(x.h+x.n));
    ensure([x.before,x.after].every(t=>t===null||typeof t==='string'&&/^[0-9a-f]{64}$/.test(t)));
    keys.add(x.h+x.n);
  }
  return rows;
}
function change(all,action,value){
  const restore=action==='restore';
  if(!restore)ensure(['install','uninstall'].includes(action)&&(names.includes(value)||value==='all'),'请选择 codex、claude、agy 或 all。');
  const source=restore?prior(value):pairs(value==='all'?names:[value]);
  const changes=[];
  for(const row of source){
    const {h,n}=row;
    const target=safe(places[h]+'/'+n),before=owned(target,h,n);
    const data=action==='install'?bundle(all,h,n):null;
    const after=restore?row.before:data?fingerprint(data):null;
    if(restore){
      ensure(before===row.after,'此后版本有变化，已保留当前安装。');
      if(after)ensure(owned(safe('.crew-quota/archives/'+value+'/old/'+h+'/'+n),h,n)===after);
    }
    if(before!==after)changes.push({h,n,before,after,data,target});
  }
  if(!changes.length)return {changed:0};
  const id=crypto.randomUUID(),base='.crew-quota/archives/'+id;
  const dir=safe(base,true),moves=[];
  const move=(from,to)=>{
    ensure(exists(from)&&!exists(to),'安装期间目录发生变化。');
    fs.renameSync(from,to);moves.push([to,from]);
  };
  try{
    for(const row of changes){
      const {h,n,data}=row;
      safe(places[h],true);
      row.old=path.join(safe(base+'/old/'+h,true),n);
      if(data){
        row.new=safe(base+'/incoming/'+h+'/'+n,true);put(row.new,data,h,n);
      }else if(row.after)row.new=safe('.crew-quota/archives/'+value+'/old/'+h+'/'+n);
    }
    for(const {h,n,before,after,target,old,new:next} of changes){
      ensure(same(safe(places[h]+'/'+n),target)&&owned(target,h,n)===before);
      if(before)move(target,old);
      if(after)move(next,target);
      ensure(owned(target,h,n)===after);
    }
    fs.writeFileSync(path.join(dir,'receipt.json'),JSON.stringify(changes.map(({h,n,before,after})=>({h,n,before,after})))+'\n',{flag:'wx',mode:0o600});
    return {changed:changes.length,undo:id};
  }catch(err){
    let partial=false;
    for(const [from,to] of moves.reverse()){
      try{ensure(!exists(to));fs.renameSync(from,to);}catch{partial=true;}
    }
    if(partial)throw Error('部分目录无法恢复，请保留 ~/.crew-quota/archives/'+id+' 并检查，切勿继续安装。');
    throw err;
  }
}
async function run(argv){
  ensure(Number(process.versions.node.split('.')[0])>=24,'请先安装 Node.js 24 LTS。');
  ensure(['win32','darwin'].includes(process.platform),'本版面向 Windows 和 macOS。');
  require('node:sqlite');
  const all=load(__dirname);
  if(!argv.length&&process.stdin.isTTY){
    const rl=require('node:readline/promises').createInterface({input:process.stdin,output:process.stdout});
    try{
      console.log('Crew + Quota  ·  本机安装\n选择主平台。只写入自己的技能目录，无需管理员权限。\n1  Codex      2  Claude Code      3  Antigravity      4  三个都安装\n直接按回车只做离线自检。');
      const choice=(await rl.question('请选择 1–4  ')).trim();
      if(choice){
        ensure(/^[1-4]$/.test(choice),'已取消，没有安装。');
        argv=['install',[...names,'all'][Number(choice)-1]];
      }
    }finally{rl.close();}
  }
  if(argv.length===0||argv.length===1&&argv[0]==='doctor')return console.log(JSON.stringify(doctor(all),null,2));
  ensure(argv.length===2,'用法见 README.md。');
  const r=change(all,argv[0],argv[1]);
  if(!r.changed)return console.log('无需更改。');
  console.log('已更新 '+r.changed+' 个技能目录。原有记录保留。请新开对话。');
  console.log('撤回本次变更可运行 node install.cjs restore '+r.undo);
}
if(require.main===module)run(process.argv.slice(2)).catch(err=>{
  console.error(err.code?'安装文件或目录无法访问，请检查文件完整性与权限。':err.message);process.exitCode=1;
});
module.exports={change,doctor,run};
