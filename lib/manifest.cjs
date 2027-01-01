'use strict';
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const places=Object.freeze({codex:'.agents/skills',claude:'.claude/skills',agy:'.gemini/config/skills'});
const skills=['crew','quota'];
const stamp='.crew-quota-install.json';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
function ensure(ok,msg='校验失败，请重新下载发布包。 / Verification failed. Download the release again.'){if(!ok)throw Error(msg);}
function names(spec){return Object.keys(spec).sort();}
function tree(dir){
  const files=Object.create(null);
  const walk=(p,rel)=>{
    const st=fs.lstatSync(p);
    ensure(!st.isSymbolicLink(),'检测到链接，已停止。 / Link detected. Stopped to protect existing files.');
    if(st.isDirectory()){
      const children=fs.readdirSync(p);
      ensure(children.length>0,'发现空目录或安装不完整。 / Empty folder or incomplete installation.');
      for(const n of children)walk(path.join(p,n),rel?rel+'/'+n:n);
    }else{
      ensure(st.isFile()&&st.nlink===1&&st.size<=1024*1024,'无法安全核对文件。 / Cannot verify this file safely.');
      files[rel]=fs.readFileSync(p);
    }
  };
  walk(dir,'');
  return files;
}
function fingerprint(files){
  return sha(JSON.stringify(names(files).map(n=>[n,sha(files[n])])));
}
function load(root){
  const manifest=JSON.parse(fs.readFileSync(path.join(root,'manifest.json'),'utf8'));
  const all=tree(path.join(root,'skills'));
  ensure(names(all).length===names(manifest).length);
  for(const rel of names(all)){
    ensure(/^(?:crew|quota)\/(?:scripts\/[a-z-]+\.cjs|(?:SKILL|local|workflows|settings|learning|portable|providers|relay|smart-routing)\.md)$/.test(rel));
    ensure(sha(all[rel])===manifest['skills/'+rel]);
  }
  for(const f of ['crew/SKILL.md','quota/SKILL.md','crew/scripts/entry.cjs','quota/scripts/quota.cjs'])ensure(all[f]);
  return all;
}
function template(text,host,skill){
  const dir=places[host]+'/'+skill+'/scripts/';
  const ctx=host==='claude'?' --session "' + '$' + '{CLAUDE_SESSION_ID}"':host==='agy'?' --session SESSION_ID':'';
  const setup={
    codex:'Codex 自动提供对话编号。缺失时停止派工，不要手填。\n\nCodex supplies the session ID. If it is missing, stop. Never invent an ID.',
    claude:'Claude Code 会填入当前对话编号。若仍显示占位符，请停止派工。第三方服务还须确认 --family。\n\nClaude Code inserts the session ID. Stop if it remains a placeholder. For a third-party endpoint, also confirm --family.',
    agy:'Antigravity 每个对话首次使用时先单独运行 --session-id，用返回的 session 替换 SESSION_ID，仅供本对话使用。每轮按应用实际显示的模型附加 --family。无法核实时先询问，仅预览。\n\nFor each Antigravity chat, run --session-id alone once. Replace SESSION_ID with the returned session in this chat only. Pass --family each turn using the active model shown in the app. If unsure, ask first and limit the turn to a preview.'
  };
  return text.replaceAll('%%HOST%%',host).replaceAll('%%CONTEXT%%',ctx).replaceAll('%%SETUP%%',setup[host])
    .replaceAll('%%DIR%%',dir).replaceAll('%%TRIGGER%%',host==='codex'?'$'+skill:'/'+skill);
}
function bundle(all,host,name){
  const out=Object.create(null);
  for(const [p,data] of Object.entries(all)){
    if(!p.startsWith(name+'/'))continue;
    const rel=p.slice(name.length+1);
    out[rel]=rel==='SKILL.md'?Buffer.from(template(data.toString('utf8'),host,name)):data;
  }
  return out;
}
function owned(dir,host,name){
  if(!fs.lstatSync(dir,{throwIfNoEntry:false}))return null;
  const files=tree(dir);
  const conflict=host+'/'+name+'\n已有文件被修改或来自其他安装，已保留。请先备份。\nExisting files were edited or installed elsewhere. Back them up before continuing.';
  ensure(files[stamp]&&files['SKILL.md'],conflict);
  let mark;
  try{mark=JSON.parse(files[stamp]);}catch{throw Error(conflict);}
  delete files[stamp];
  ensure(mark?.product==='crew-quota'&&mark.host===host&&mark.name===name&&mark.hash===fingerprint(files),conflict);
  return mark.hash;
}
module.exports={places,skills,stamp,tree,load,sha,fingerprint,template,bundle,ensure,owned};
