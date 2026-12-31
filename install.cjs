'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
const {places,skills,stamp,load,ensure,owned,bundle,fingerprint}=require('./lib/manifest.cjs');
const names=Object.keys(places);
const home=()=>fs.realpathSync.native(os.homedir());
const same=(a,b)=>process.platform==='win32'?a.toLowerCase()===b.toLowerCase():a===b;
const exists=p=>!!fs.lstatSync(p,{throwIfNoEntry:false});
function safe(rel,create=false){
  let dir=home();
  ensure(!dir.startsWith('\\\\')&&path.isAbsolute(dir),'请安装到本机的个人目录。 / Use a local home folder.');
  for(const part of rel.split('/')){
    ensure(/^[a-z0-9.-]+$/.test(part)&&part!=='.'&&part!=='..');
    dir=path.join(dir,part);
    if(create&&!exists(dir))fs.mkdirSync(dir,{mode:0o700});
    if(exists(dir)){
      const st=fs.lstatSync(dir);
      ensure(st.isDirectory()&&!st.isSymbolicLink()&&same(fs.realpathSync.native(dir),dir),'已停止，安装位置有链接或同名文件。 / A link or file blocks the install path.');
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
  ensure(uuid(id),'撤回编号无效。 / Invalid undo ID.');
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
  if(!restore)ensure(['install','uninstall'].includes(action)&&(names.includes(value)||value==='all'),'请选择应用。 / Choose codex, claude, agy or all.');
  const source=restore?prior(value):pairs(value==='all'?names:[value]);
  const changes=[];
  for(const row of source){
    const {h,n}=row;
    const target=safe(places[h]+'/'+n),before=owned(target,h,n);
    const data=action==='install'?bundle(all,h,n):null;
    const after=restore?row.before:data?fingerprint(data):null;
    if(restore){
      ensure(before===row.after,'安装后文件有变，已保留当前版本。 / Files changed since installation. Your current version is intact.');
      if(after)ensure(owned(safe('.crew-quota/archives/'+value+'/old/'+h+'/'+n),h,n)===after);
    }
    if(before!==after)changes.push({h,n,before,after,data,target});
  }
  if(!changes.length)return {changed:0};
  const id=crypto.randomUUID(),base='.crew-quota/archives/'+id;
  const dir=safe(base,true),moves=[];
  const move=(from,to)=>{
    ensure(exists(from)&&!exists(to),'安装时目录有变，已停止。 / The folder changed during installation. Stopped.');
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
    if(partial)throw Error('恢复未完成。请暂停安装，保留下方目录。 / Recovery is incomplete. Stop and keep this folder.\n~/.crew-quota/archives/'+id);
    throw err;
  }
}
function showCheck(report){
  const labels={
    current:'已安装 / Installed',
    absent:'未安装 / Not installed',
    different:'其他版本 / Different version',
    protected:'文件已保留，请核对 / Files preserved. Check for edits.'
  };
  console.log('离线自检 / Offline check');
  for(const row of report.installations)
    console.log('  '+(row.host+'/'+row.skill).padEnd(17)+labels[row.status]);
  console.log('没有改动文件或请求顾问。 / No changes or advisor calls.');
}
async function run(argv){
  ensure(Number(process.versions.node.split('.')[0])>=24,'请先安装 Node.js 24 LTS。 / Install Node.js 24 LTS first.');
  ensure(['win32','darwin'].includes(process.platform),'仅支持 Windows 和 macOS。 / Windows and macOS only.');
  require('node:sqlite');
  const all=load(__dirname);
  const setup=argv.length===1&&argv[0]==='settings';
  const roles=argv[0]==='roles'&&(argv.length===1||argv.length===2&&argv[1]==='--project');
  const winConsole=process.platform==='win32'&&require('node:tty').isatty(0);
  if(roles||setup||!argv.length&&(winConsole||process.stdin.isTTY)){
    // Windows console reads are line-buffered. Do not arm a read for the next
    // prompt before the current answer has been processed.
    const rl=winConsole?null:require('node:readline').createInterface({input:process.stdin,output:process.stdout});
    const lines=rl?.[Symbol.asyncIterator]();
    const ask=async prompt=>{
      process.stdout.write(prompt);
      if(winConsole){
        const buf=Buffer.alloc(1024);
        const size=fs.readSync(0,buf,0,buf.length,null);
        ensure(!size||buf[size-1]===10||buf[size-1]===13,'输入过长，已取消。 / Input too long. Cancelled.');
        return buf.toString('utf8',0,size).trim();
      }
      const line=await lines.next();
      return line.done?'':line.value.trim();
    };
    try{
      if(roles)return await require('./lib/assignment-menu.cjs').menu(ask,argv[1]?'project':'personal');
      if(setup)return await require('./lib/settings-menu.cjs').menu(ask);
      console.log([
        'Plugin-crew-quota  ·  安装 / Setup',
        '选择常用的应用。无需管理员权限。',
        'Choose your app. No administrator access needed.',
        '',
        '  1  Codex',
        '  2  Claude Code',
        '  3  Antigravity',
        '  4  全部安装 / All three',
        '  5  个人设置（不安装） / My preferences (no install)',
        '  6  设置分工和 Claude 渠道 / Roles and Claude channel',
        '',
        '直接按回车只做离线自检。 / Press Enter for an offline check.'
      ].join('\n'));
      const choice=await ask('请选择 / Choose 1–6   ');
      if(choice==='6')return await require('./lib/assignment-menu.cjs').menu(ask);
      if(choice==='5')return await require('./lib/settings-menu.cjs').menu(ask);
      if(!choice)return showCheck(doctor(all));
      ensure(/^[1-4]$/.test(choice),'已取消安装。 / Installation cancelled.');
      argv=['install',[...names,'all'][Number(choice)-1]];
    }finally{rl?.close();}
  }
  if(argv.length===0||argv.length===1&&argv[0]==='doctor')return console.log(JSON.stringify(doctor(all),null,2));
  ensure(argv.length===2,'用法见 README.md。 / See README.md for instructions.');
  const r=change(all,argv[0],argv[1]);
  if(!r.changed)return console.log('无需更改。 / No changes needed.');
  console.log('已更新 '+r.changed+' 个技能目录，记录已保留。请新开对话。\nUpdated '+r.changed+' skill folders. Your records are intact. Start a new chat.');
  console.log('撤回本次变更 / Undo this change\nnode install.cjs restore '+r.undo);
  if(argv[0]==='install')console.log('可选。安装器选 5 调偏好，选 6 设置分工。也可以在应用里说“设置分工”。\nOptional. Choose 5 for preferences, 6 for roles, or ask your app to set up roles.');
}
if(require.main===module)run(process.argv.slice(2)).catch(err=>{
  console.error(err.publicMessage||(err.code?'无法访问安装文件。请检查权限和文件完整性。 / Cannot access setup files. Check permissions and file integrity.':err.message));
  process.exitCode=1;
});
module.exports={change,doctor,run};
