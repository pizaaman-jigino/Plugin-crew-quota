'use strict';
// Local, explicitly requested invocation of the user's own unmodified CLI.
// No embedded login flow, access to credential files, shell, or retry via another provider.
const cp=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const cli=require('./availability.cjs');
const {capture}=require('./meter.cjs');
const problem=code=>Object.assign(Error('Claude Code did not return a usable reply'),{code});
const positive=n=>Number.isSafeInteger(n)&&n>=0;
function usage(u){
  if(!u||!positive(u.input_tokens)||!positive(u.output_tokens))return;
  const created=u.cache_creation_input_tokens===undefined?0:u.cache_creation_input_tokens;
  const read=u.cache_read_input_tokens===undefined?0:u.cache_read_input_tokens;
  if(!positive(read)||!positive(created))return;
  const input=u.input_tokens+read+created;
  if(!positive(input+u.output_tokens)||u.total_tokens!==undefined&&u.total_tokens!==input+u.output_tokens)return;
  return {input_tokens:input,output_tokens:u.output_tokens,...(u.cache_read_input_tokens!==undefined?{cached_input_tokens:read}:{})};
}
function environment(){
  return {...cli.environment(),CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC:'1',
    CLAUDE_CODE_DISABLE_CLAUDE_MDS:'1',CLAUDE_CODE_DISABLE_BACKGROUND_TASKS:'1',
    CLAUDE_CODE_DISABLE_FAST_MODE:'1'};
}
const restricted=['--restricted','--setting-sources','','--settings',JSON.stringify({disableAllHooks:true,autoMemoryEnabled:false})];
const flags=[...restricted,'-p','--input-format','text','--output-format','json','--max-turns','1',
  '--no-session-persistence','--disable-slash-commands','--no-chrome','--tools','','--permission-mode','dontAsk',
  '--strict-mcp-config','--mcp-config','{"mcpServers":{}}','--disallowedTools','mcp__*',
  '--system-prompt','Answer the single supplied advisory request in plain text. No tools, files or external actions.'];
function loggedIn(file,cwd,env){
  // Read only a yes/no condition. Never log the CLI response, user identity or config path.
  try{
    const result=cp.spawnSync(file,[...restricted,'auth','status'],{cwd,env,shell:false,windowsHide:true,
      stdio:['ignore','pipe','ignore'],encoding:'utf8',timeout:15000,maxBuffer:65536});
    if(result.status!==0||result.error)return false;
    const s=JSON.parse(result.stdout);
    return s.loggedIn===true&&s.authMethod==='claude.ai'&&
      (s.apiProvider===undefined||s.apiProvider==='firstParty')&&!s.apiKeySource;
  }catch{return false;}
}
function run(file,cwd,env,message,signal,record){
  return new Promise((resolve,reject)=>{
    const child=cp.spawn(file,flags,{cwd,env,shell:false,windowsHide:true,stdio:['pipe','pipe','ignore']});
    let done=false,data='',size=0;
    function abort(){end('CLAUDE_IO');}
    function end(error,answer){
      if(done)return;
      done=true;process.off('exit',abort);signal.removeEventListener('abort',abort);
      if(!error&&!signal.aborted)return resolve(answer);
      if(child.pid&&child.exitCode==null)try{child.kill('SIGKILL');}catch{}
      child.stdin.destroy();child.stdout.destroy();
      reject(problem(error||'CLAUDE_IO'));
    }
    signal.addEventListener('abort',abort,{once:true});
    process.once('exit',abort);child.once('error',abort);
    child.stdin.on('error',abort);child.stdout.on('error',abort);
    child.stdout.setEncoding('utf8').on('data',chunk=>{
      if(done)return;
      size+=Buffer.byteLength(chunk);
      if(size>4*1024*1024)return end('CLAUDE_FORMAT');
      data+=chunk;
    });
    child.once('close',code=>{
      if(done)return;
      try{
        const out=JSON.parse(data);
        if(out?.type!=='result')return end('CLAUDE_FORMAT');
        record(usage(out.usage));
        if(code!==0||out.is_error!==false||out.subtype!=='success')return end('CLAUDE_EXIT');
        if(out.num_turns!==1||out.stop_reason&&out.stop_reason!=='end_turn'||out.permission_denials?.length||
          out.usage?.server_tool_use?.web_search_requests||out.usage?.server_tool_use?.web_fetch_requests)
          return end('CLAUDE_TOOL');
        if(typeof out.result!=='string'||!out.result.trim())return end('CLAUDE_FORMAT');
        end(null,out.result.trim());
      }catch{end(code===0?'CLAUDE_FORMAT':'CLAUDE_EXIT');}
    });
    if(signal.aborted)return abort();
    try{child.stdin.end(message);}catch{abort();}
  });
}
// Validate the chosen login before *any* peer in the same dispatch starts.
// The ticket is single-use, stays in this process and contains no login data.
const tickets=new WeakMap();
function preflight({approved,signal}){
  require('./host.cjs').guard('claude','claude-code');
  if(approved!==true)throw problem('CLAUDE_LOGIN');
  signal.throwIfAborted();
  const file=cli.installed('claude'),env=environment(),dir=fs.realpathSync.native(os.tmpdir());
  if(!file||!path.isAbsolute(dir)||dir.startsWith('\\\\'))throw problem('CLAUDE_IO');
  const cwd=fs.mkdtempSync(path.join(dir,'crew-cc-'));
  try{
    if(!loggedIn(file,cwd,env))throw problem('CLAUDE_LOGIN');
    signal.throwIfAborted();
    const ticket={};tickets.set(ticket,{file,dir});return ticket;
  }finally{
    try{fs.rmdirSync(cwd);}catch{} // Leave any unrelated files alone.
  }
}
async function askClaude(message,{ticket,approved,signal}={}){
  require('./host.cjs').guard('claude','claude-code');
  const ready=tickets.get(ticket);tickets.delete(ticket);
  if(!ready||approved!==true||typeof message!=='string'||!message.trim()||
    ready.file!==cli.installed('claude'))throw problem('CLAUDE_LOGIN');
  signal.throwIfAborted();
  const cwd=fs.mkdtempSync(path.join(ready.dir,'crew-cc-'));
  try{return await run(ready.file,cwd,environment(),message,signal,capture('claude'));}
  finally{try{fs.rmdirSync(cwd);}catch{}}
}
module.exports={preflight,askClaude,usage};
