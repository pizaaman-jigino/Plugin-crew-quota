'use strict';
// Run a trusted project check selected for THIS invocation. Tests execute project
// code with the caller's permissions. This is neither a sandbox nor a task queue.
const fs=require('node:fs');
const path=require('node:path');
const {spawn,spawnSync}=require('node:child_process');
const {stripVTControlCharacters}=require('node:util');
const win=process.platform==='win32';
const real=p=>fs.realpathSync.native(p);
function inside(root,file){
  const rel=path.relative(root,file);
  return !path.isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..'+path.sep);
}
function searchPath(root){
  const dirs=[];
  for(const entry of (process.env.PATH||'').split(path.delimiter)){
    if(!path.isAbsolute(entry)||win&&(!/^[a-z]:[\\/]/i.test(entry)||/\\Microsoft\\WindowsApps(?:\\|$)/i.test(entry)))continue;
    try{
      const dir=real(entry);
      if(!inside(root,dir)&&dir!==process.cwd()&&!dirs.includes(dir))dirs.push(dir);
    }catch{}
  }
  return dirs;
}
function executable(root,dirs,name){
  if(name==='node')return process.execPath;
  const python=name==='python'||name==='python3';
  const candidates=dirs.map(dir=>path.join(dir,name+(win?'.exe':'')));
  // Some Windows Codex installs expose only the Store alias on PATH.
  if(win&&python&&/\\dependencies\\node\\bin\\node\.exe$/i.test(process.execPath))
    candidates.push(path.resolve(path.dirname(process.execPath),'../../python/python.exe'));
  for(const file of candidates){
    try{
      const resolved=real(file);
      if(inside(root,resolved)||!fs.statSync(resolved).isFile())continue;
      fs.accessSync(resolved,fs.constants.X_OK);
      return file;
    }catch{}
  }
}
function command(root,argv){
  if(!Array.isArray(argv)||argv.length<2||argv.length>64)return;
  for(const arg of argv)if(typeof arg!=='string'||!arg||arg.length>2048||/[\x00-\x1f\x7f]/.test(arg))return;
  const [bin,...args]=argv;
  const name=bin===process.execPath?'node':win?bin.replace(/\.exe$/i,''):bin;
  const local=file=>{
    if(!/^[\p{L}\p{M}\p{N}_.@+ \\/-]+$/u.test(file)||file.startsWith('-')||path.isAbsolute(file)||
       file.split(/[\\/]/).includes('..'))return false;
    try{return inside(root,real(path.join(root,file)))}catch{return false}
  };
  if(name==='node'){
    if(args[0]==='--test'&&args.slice(1).every(local))
      return {name,args:['--test','--test-reporter=tap',...args.slice(1)],suite:'node'};
    if(args[0]==='--check'&&args.length===2&&local(args[1]))return {name,args};
  }
  if((name==='python'||name==='python3')&&args[0]==='-m'){
    const [,mod,...rest]=args;
    if(mod==='unittest'&&(!rest.length||rest.length===1&&rest[0]==='discover'||
       rest.every(arg=>/^[a-zA-Z_]\w*(?:\.[a-zA-Z_]\w*)*$/.test(arg)||local(arg)))||
       mod==='pytest'&&rest.every(arg=>arg==='-q'||local(arg)))
      return {name,args:['-E','-s','-B',...args],suite:mod};
  }
  if(name==='git'&&args[0]==='diff'&&args.length<=3&&args.includes('--check')&&
     args.slice(1).every(arg=>arg==='--check'||arg==='--cached'))
    return {name,args:['--no-pager','-c','core.fsmonitor=false',...args,'--no-ext-diff','--no-textconv','--ignore-submodules=all']};
}
function environment(root,dirs){
  const env={PATH:dirs.join(path.delimiter),GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:win?'NUL':'/dev/null',
    GIT_CEILING_DIRECTORIES:path.dirname(root),GIT_TERMINAL_PROMPT:'0',GIT_OPTIONAL_LOCKS:'0',
    PYTEST_DISABLE_PLUGIN_AUTOLOAD:'1',NO_COLOR:'1'};
  for(const key of ['SystemRoot','WINDIR','TEMP','TMP','TMPDIR','LANG','LC_ALL','TZ'])
    if(process.env[key])env[key]=process.env[key];
  return env;
}
function stopTree(child,env){
  const pid=child.pid;
  if(!Number.isSafeInteger(pid)||pid<=1||child.exitCode!==null||child.signalCode!==null)return;
  try{
    if(win){
      const system=path.join(env.SystemRoot,'System32');
      spawnSync(path.join(system,'taskkill.exe'),['/PID',String(pid),'/T','/F'],
        {cwd:system,env,shell:false,stdio:'ignore',windowsHide:true,timeout:2500});
    }else process.kill(-pid,'SIGKILL'); // Only the dedicated process group.
  }catch{}
  try{child.kill('SIGKILL')}catch{}
}
function diagnostic(buffer,root){
  const out=stripVTControlCharacters(buffer.toString('utf8')).replaceAll(root,'<project>')
    .replace(/[\x00-\x09\x0b-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g,' ');
  // Omit suspicious output entirely. Even redacted test output stays local.
  if(/sk-[\w-]{8}|bearer\s+|(?:token|password|secret|cookie|authorization|api[ _-]?key|密码|密钥)["']?\s*[:=：]|private key|[a-z0-9+/=_-]{60}/i.test(out))return '';
  return out.trim().slice(-1600);
}
function assessment(suite,code,stdout,stderr){
  if(code===5&&(suite==='pytest'||suite==='unittest'))return 'no-tests';
  if(code!==0)return 'failed';
  if(!suite)return 'passed';
  const out=stripVTControlCharacters(stdout.toString('utf8')).replaceAll('\r','');
  if(suite==='node'){
    // Only the final TAP footer counts. Test names and console output must
    // never turn zero executed tests into a successful check.
    const footer=out.match(/(?:^|\n)# tests (\d+)\n# suites \d+\n# pass (\d+)\n# fail \d+\n# cancelled \d+\n# skipped \d+\n# todo \d+\n# duration_ms [\d.]+\s*$/);
    if(!footer)return 'missing-summary';
    return Number(footer[2])>0?'passed':'no-tests';
  }
  if(suite==='unittest'){
    const err=stripVTControlCharacters(stderr.toString('utf8')).replaceAll('\r','');
    const summary=err.match(/(?:^|\n)Ran (\d+) tests? in [^\n]+\n\s*OK(?: \(([^)]*)\))?\s*$/);
    if(!summary)return 'missing-summary';
    const skipped=Number(summary[2]?.match(/skipped=(\d+)/)?.[1]??0);
    return Number(summary[1])>skipped?'passed':'no-tests';
  }
  const last=out.trimEnd().split('\n').at(-1);
  if(/\b[1-9]\d* passed\b/.test(last))return 'passed';
  if(/\b\d+ (?:skipped|deselected|xfailed)\b|no tests ran/.test(last))return 'no-tests';
  return 'missing-summary';
}
async function runCheck(root,argv,{timeoutMs=120000}={}){
  const start=performance.now();
  const result=(reason,exitCode=null)=>({ok:reason==='passed'&&exitCode===0,exitCode,reason,
    elapsedMs:Math.round(performance.now()-start)});
  try{
    if(typeof root!=='string'||!path.isAbsolute(root))return result('invalid-root');
    root=real(root);
    if(!fs.statSync(root).isDirectory())return result('invalid-root');
  }catch{return result('invalid-root')}
  const cmd=command(root,argv);
  if(!cmd||!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>600000)return result('invalid-command');
  const dirs=searchPath(root),file=executable(root,dirs,cmd.name),env=environment(root,dirs);
  if(!file)return result('unavailable');
  return new Promise(resolve=>{
    let child,tail=Buffer.alloc(0),done=false;
    const summaries=[Buffer.alloc(0),Buffer.alloc(0)];
    try{
      child=spawn(file,cmd.args,{cwd:root,env,shell:false,windowsHide:true,detached:!win,
        stdio:['ignore','pipe','pipe']});
    }catch{return resolve(result('spawn-error'))}
    function collect(data,index){
      tail=Buffer.concat([tail,data.subarray(-8192)]).subarray(-8192);
      if(cmd.suite)summaries[index]=Buffer.concat([summaries[index],data.subarray(-2048)]).subarray(-2048);
    }
    function finish(reason,code){
      if(done)return;
      done=true;
      clearTimeout(timer);
      const output=result(reason,code);
      if(!output.ok&&tail.length){
        const text=diagnostic(tail,root);
        // Avoid accidental persistence by JSON.stringify or object spread.
        if(text)Object.defineProperty(output,'diagnostic',{value:text});
      }
      resolve(output);
    }
    const timer=setTimeout(()=>{
      stopTree(child,env);
      child.stdout?.destroy();
      child.stderr?.destroy();
      child.unref();
      finish('timeout');
    },timeoutMs);
    for(const [index,stream] of [child.stdout,child.stderr].entries())stream?.on('data',chunk=>collect(chunk,index));
    child.once('error',()=>finish('spawn-error'));
    child.once('close',(code,signal)=>finish(signal?'signal':assessment(cmd.suite,code,...summaries),code));
  });
}
// Resumable work only runs explicitly named test files checked by the host.
// Do not let discovery, project configuration or an advisor select commands.
function stepInputs(root,argv){
  if(!command(root,argv))return null;
  if(argv[0]==='node'&&argv.length>2){
    if(argv[1]==='--check')return {files:argv.slice(2),pure:true,suite:false};
    if(argv[1]==='--test')return {files:argv.slice(2),pure:false,suite:true};
  }
  if(['python','python3'].includes(argv[0])&&argv[1]==='-m'&&argv.length>3&&
    ['unittest','pytest'].includes(argv[2])&&argv.slice(3).every(p=>p.endsWith('.py')))
    return {files:argv.slice(3),pure:false,suite:true};
  return null;
}
module.exports={runCheck,stepInputs};
