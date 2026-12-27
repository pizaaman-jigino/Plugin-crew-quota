'use strict';
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const places=Object.freeze({codex:'.agents/skills',claude:'.claude/skills',agy:'.gemini/config/skills'});
const skills=['crew','quota'];
const stamp='.crew-quota-install.json';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
function ensure(ok,msg='检查未通过。请重新下载正式发布包。'){if(!ok)throw Error(msg);}
function names(spec){return Object.keys(spec).sort();}
function tree(dir){
  const files=Object.create(null);
  const walk=(p,rel)=>{
    const st=fs.lstatSync(p);
    ensure(!st.isSymbolicLink(),'为保护原文件，遇到链接时已停止。');
    if(st.isDirectory()){
      const children=fs.readdirSync(p);
      ensure(children.length>0,'发现额外空文件夹或不完整安装。');
      for(const n of children)walk(path.join(p,n),rel?rel+'/'+n:n);
    }else{
      ensure(st.isFile()&&st.nlink===1&&st.size<=1024*1024,'发现无法安全核对的文件。');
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
    ensure(/^(?:crew|quota)\/(?:scripts\/[a-z-]+\.cjs|SKILL\.md|local\.md|workflows\.md)$/.test(rel));
    ensure(sha(all[rel])===manifest['skills/'+rel]);
  }
  for(const f of ['crew/SKILL.md','quota/SKILL.md','crew/scripts/entry.cjs','quota/scripts/quota.cjs'])ensure(all[f]);
  return all;
}
function template(text,host,skill){
  const dir=places[host]+'/'+skill+'/scripts/';
  const ctx=host==='claude'?' --session "' + '$' + '{CLAUDE_SESSION_ID}"':host==='agy'?' --session 这次的编号':'';
  const setup={
    codex:'Codex 应有当前对话标识。不要手填会话号。缺失时停止派工。',
    claude:'Claude Code 会在技能中展开当前对话编号。编号未展开就停止派工。第三方模型入口还须明确当前模型系列。',
    agy:'Antigravity 首次启用时先执行下方命令的 --session-id 操作，暂不附带任何参数。仅此对话保留输出的 session 并替换下方占位。每轮从应用中核实当前模型，在命令末尾补 --family gemini、--family claude、--family gpt 或 --family deepseek。无法核实时询问用户，等待期间只看预览。不要从任务文字推测。'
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
  const conflict='已保留已有的 '+host+'/'+name+'。同名目录未由本安装器管理或内容有变更，请先另行备份处理。';
  ensure(files[stamp]&&files['SKILL.md'],conflict);
  let mark;
  try{mark=JSON.parse(files[stamp]);}catch{throw Error(conflict);}
  delete files[stamp];
  ensure(mark?.product==='crew-quota'&&mark.host===host&&mark.name===name&&mark.hash===fingerprint(files),conflict);
  return mark.hash;
}
module.exports={places,skills,stamp,tree,load,sha,fingerprint,template,bundle,ensure,owned};
