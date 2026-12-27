'use strict';
const snap=require('./snapshot.cjs');
const {requireValue:need}=require('./routing.cjs');
const rules=require('./checklist.cjs');
function strictText(buf){
  const text=buf.toString('utf8');
  need(!text.includes('\x00')&&Buffer.from(text,'utf8').equals(buf),'工程分工目前只接收 UTF-8 文本。');
  return text;
}
function range(before,anchor){
  if(!before){
    need(anchor===undefined,'新文件不应指定替换内容。');
    return [0,0];
  }
  const text=strictText(before.data);
  need(typeof anchor==='string'&&anchor.trim()&&anchor.isWellFormed()&&anchor.length<=8192,
    '修改已有文件时必须指定一处准确的原文。');
  const i=text.indexOf(anchor);
  need(i>=0&&text.lastIndexOf(anchor)===i,'原文未找到或重复出现，请缩小替换范围。');
  return [i,i+anchor.length];
}
function decode(text,member,items){
  const x=text.trim().replace(/^\x60{3}(?:json)?\s*\n([\s\S]*)\n\x60{3}$/iu,'$1').trim();
  const data=rules.json(x);
  rules.keys(data,['writes','checks']);
  const own=items.filter(f=>f.owner===member).map(f=>f.id);
  const other=items.filter(f=>f.reviewer===member).map(f=>f.id);
  rules.keys(data.writes,own);rules.keys(data.checks,other);
  for(const id of own){
    const content=data.writes[id];
    need(rules.clean(content,64000)&&content.trim()&&Buffer.byteLength(content)<=192*1024,'工作稿为空或含不支持的内容。');
    snap.makeText('draft.part',content,null);
  }
  for(const id of other)rules.validate(data.checks[id]);
  need(Buffer.byteLength(JSON.stringify(data.checks))<=192*1024);
  snap.makeText('checks.part',JSON.stringify(data.checks),null);
  return data;
}
// Persist only requested outputs and declarative checks. No raw reply, user
// prompt, source file or provider-supplied file name is stored as a work item.
function saveParts(dir,member,items,parts){
  const writes={};
  for(const f of items.filter(f=>f.owner===member))
    writes[f.id]=snap.writePart(dir,member,'out_'+f.id,parts.writes[f.id]);
  return {writes,checks:snap.writePart(dir,member,'review',JSON.stringify(parts.checks))};
}
function calculate(root,dir,work){
  const {files,originals,now}=snap.originalSet(root,dir);
  need(files.length===work.items.length);
  const list=[];
  for(const [index,f] of work.items.entries()){
    need(f.owner!==f.reviewer&&f.path===files[index]&&f.base===(originals[index]?.hash??null),
      '分工或原件已经改变。');
    const before=originals[index],old=before?strictText(before.data):'';
    const author=work.parts[f.owner],review=work.parts[f.reviewer];
    if(!author||!review){
      list.push({file:f,missing:true,passed:false});continue;
    }
    const revision=work.edits?.[f.id];
    const text=revision?snap.readPart(dir,'host',revision.key,revision.hash):
      snap.readPart(dir,f.owner,'out_'+f.id,author.writes[f.id]);
    const reviewer=rules.json(snap.readPart(dir,f.reviewer,'review',review.checks))[f.id];
    const peer=rules.judge(text,reviewer),host=rules.judge(text,f.expect);
    const next=old.slice(0,f.span[0])+text+old.slice(f.span[1]);
    const final=snap.makeText(f.path,next,before);
    let format=true;
    if(/\.json$/i.test(f.path)){try{rules.json(next)}catch{format=false;}}
    const updated=final.hash!==f.base;
    const state=(now[index]?.hash??null)===f.base?'before':now[index]?.hash===final.hash?'after':'changed';
    const passed=peer.passed&&host.passed&&format&&updated;
    list.push({file:f,before,final,state,passed,peer,host,format,updated,text,reviewer,revised:!!revision,
      onDisk:now[index],current:now[index]?.hash??null});
  }
  return list;
}
function report(row,show=false){
  const {id,owner,reviewer,path}=row.file;
  const out={id,owner,reviewer,path,passed:row.passed};
  if(row.missing)return {...out,missing:true};
  return {...out,base:row.file.base,sha256:row.final.hash,state:row.state,peer:row.peer,host:row.host,
    format:row.format,updated:row.updated,revised:row.revised,...(show?{content:row.text,criteria:row.reviewer,required:row.file.expect}:{})};
}
module.exports={range,decode,saveParts,calculate,report};
