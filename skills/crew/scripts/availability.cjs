'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
// Never resolve a program by searching the working directory or arbitrary PATH entries.
function candidates(tool,platform=process.platform,home=os.homedir(),env=process.env){
  if(!['codex','agy','claude'].includes(tool))return [];
  const win=platform==='win32',p=win?path.win32:path.posix;
  if(win){
    const local=p.join(home,'AppData','Local');
    if(tool==='agy')return [p.join(local,'agy','bin','agy.exe')];
    if(tool==='claude')return [p.join(home,'.local','bin','claude.exe')];
    const store=(env.PATH||'').split(';').map(s=>s.replace(/^"|"$/g,''))
      .filter(s=>/^[A-Z]:\\Program Files\\WindowsApps\\OpenAI\.Codex_\d+(?:\.\d+){3}_(?:x64|arm64|x86)__2p2nqsd0c76g0\\app\\resources\\?$/i.test(s));
    const result=[...store.map(d=>p.join(d,'codex.exe')),p.join(home,'.local','bin','codex.exe')];
    for(const arch of ['x64','arm64'])for(const base of [p.join(home,'AppData','Roaming','npm','node_modules'),'C:\\Program Files\\nodejs\\node_modules']){
      const vendor=p.join(arch==='x64'?'x86_64-pc-windows-msvc':'aarch64-pc-windows-msvc','codex','codex.exe');
      const pkg=p.join(base,'@openai','codex');
      result.push(p.join(pkg,'node_modules','@openai','codex-win32-'+arch,'vendor',vendor),p.join(pkg,'vendor',vendor),
        p.join(base,'@openai','codex-win32-'+arch,'vendor',vendor));
    }
    return result;
  }
  if(platform!=='darwin')return [];
  const result=[p.join(home,'.local/bin',tool),'/opt/homebrew/bin/'+tool,'/usr/local/bin/'+tool];
  if(tool==='codex'){
    result.unshift('/Applications/Codex.app/Contents/Resources/codex',p.join(home,'Applications/Codex.app/Contents/Resources/codex'));
    for(const prefix of ['/opt/homebrew','/usr/local',p.join(home,'.local')])for(const arch of ['arm64','x64']){
      const base=p.join(prefix,'lib/node_modules/@openai/codex');
      const vendor=p.join(arch==='arm64'?'aarch64-apple-darwin':'x86_64-apple-darwin','codex/codex');
      result.push(p.join(base,'node_modules/@openai/codex-darwin-'+arch,'vendor',vendor),p.join(base,'vendor',vendor));
    }
  }
  return result;
}
function installed(tool){
  for(const file of candidates(tool)){
    try{
      const real=fs.realpathSync.native(file),win=process.platform==='win32';
      if(win){
        if(!/^[a-z]:\\/i.test(real)||file.toLowerCase()!==real.toLowerCase())continue;
      }else{
        if(file!==real&&!['/opt/homebrew/','/usr/local/','/Applications/',path.join(os.homedir(),'.local')+'/'].some(root=>real.startsWith(root)))continue;
        fs.accessSync(real,fs.constants.X_OK);
      }
      if(!fs.statSync(real).isFile())continue;
      const fd=fs.openSync(real,'r'),b=Buffer.alloc(4);
      try{fs.readSync(fd,b,0,4,0);}finally{fs.closeSync(fd);}
      if(win?b.readUInt16BE()!==0x4d5a:![0xcafebabe,0xbebafeca,0xfeedfacf,0xcffaedfe,0xcafebabf,0xbfbafeca].includes(b.readUInt32BE()))continue;
      return real;
    }catch{}
  }
}
function environment(platform=process.platform,src=process.env){
  const env={CI:'1',NO_COLOR:'1',NoDefaultCurrentDirectoryInExePath:'1',CREW_CHILD:'1',AGY_CLI_DISABLE_AUTO_UPDATE:'true'};
  const win=platform==='win32';
  for(const k of win?['SystemRoot','SystemDrive','windir','USERPROFILE','APPDATA','LOCALAPPDATA','USERNAME','HOMEDRIVE','HOMEPATH','TEMP','TMP','ProgramData']:
    ['HOME','USER','LOGNAME','TMPDIR','LANG','LC_ALL','LC_CTYPE'])if(src[k])env[k]=src[k];
  env.PATH=win?path.win32.join(src.SystemRoot||'C:\\Windows','System32'):'/usr/bin:/bin:/usr/sbin:/sbin';
  return env;
}
module.exports={candidates,installed,environment};
