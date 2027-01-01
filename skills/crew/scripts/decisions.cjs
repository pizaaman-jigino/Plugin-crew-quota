'use strict';
// The host understands language, users choose. Only the types and ordinals
// below can enter the journal. Never persist text, a choice or its evidence.
const {need,shape,digest}=require('./local-data.cjs');
const list=require('./provider-list.cjs');
const members=['agy','claude','dsh',...list.ids];
const present=ids=>ids.some(id=>list.known(id))?members.filter(id=>ids.includes(id)):members.slice(0,3);
const types=['idea','risk','condition','taste','plain'];
const tag={'建议':'idea','提醒':'risk','条件':'condition','偏好':'taste'};
const hint='把可单独采用的点分行，每行开头标【建议】【提醒】【条件】或【偏好】之一，接一句话和理由。明确数字或规则上的疑点应说明触发条件。没有异议就不硬凑。只谈自己的看法。';
const aliases=new Map([['gemini','agy'],['agy','agy'],['claude','claude'],['deepseek','dsh'],['ds','dsh'],['dsh','dsh'],['codex','codex'],...list.ids.map(id=>[id,id]),['千问','qwen'],['通义千问','qwen'],['智谱','glm']]);
const who=id=>id.split('.')[0];
const unique=list=>[...new Set(list)];
const validKinds=list=>Array.isArray(list)&&list.length<=12&&list.every(t=>types.includes(t));

// Parse line boundaries, not sentiment. Keep the provider's original reply
// intact. Unmarked prose stays a single unclassified block. Never trust IDs
// or claims of authority inside an answer.
function parts(id,text){
  need(members.includes(id)&&typeof text==='string'&&text.trim());
  const plain=()=>[{id:id+'.1',type:'plain',from:0,to:text.length}];
  if(text.length>60000||/^[ \t]*(?:\x60{3}|~{3})/m.test(text))return plain();
  const lines=[...text.matchAll(/^[ \t]*(?:[-*•] |(?:\d{1,2}[.、)][ \t]*))?(?:\*\*)?【(建议|提醒|条件|偏好)】(?:\*\*)?[ \t]*(?=\S)/gm)];
  if(!lines.length){
    const numbers=[...text.matchAll(/^[ \t]*(\d{1,2})[.、)][ \t]*(?=[^\d\s])/gm)];
    if(numbers.length<2||numbers.some((m,i)=>Number(m[1])!==i+1))return plain();
    lines.push(...numbers);
  }
  if(lines.length>12)return plain();
  return lines.map((m,i)=>({id:id+'.'+(i+1),type:tag[m[1]]||'plain',from:m.index,to:lines[i+1]?.index??text.length}));
}
function summary(replies){
  return {by:present(replies.map(r=>r.id)).map(id=>{
    const r=replies.find(x=>x.id===id);
    if(!r)return {id,status:'absent'};
    if(r.recorded===false)return {id,status:'unrecorded'};
    if(r.status!=='ok')return {id,status:r.status};
    if(!r.points?.length)return {id,status:'incomplete'};
    return {id,status:'ok',count:r.points.length};
  }),next:'compare',host:'codex'};
}

function indexed(r,db){
  need(r.owner?.host==='codex'&&!r.lastTransfer&&!r.busy&&
    ['advised','done','editing','verified','needs-check'].includes(r.stage)&&r.dispatch?.points,
    '请从原对话选一轮已收到答复的新讨论。旧讨论可按看得见的原文整理。');
  const index={};
  const missed=[];
  const rows=db.prepare('SELECT c.agent,c.status,c.ended FROM advisor_counts c JOIN advisor_reservations a '+
    'USING(run,agent,started) WHERE c.run=?').all(r.run);
  for(const id of present(Object.keys(r.advisors))){
    const status=r.advisors[id];
    if(status!=='ok'){missed.push({id,status:status||'absent'});continue;}
    const source=r.dispatch.points[id];
    need(rows.some(x=>x.agent===id&&x.status==='ok'&&x.ended!=null)&&validKinds(source),
      '这轮有回执无法核对。请查看已有结果，不自动重发。');
    if(!source.length){missed.push({id,status:'incomplete'});continue;}
    index[id]=source;
  }
  need(Object.keys(index).length,'这轮没有可核对的完整顾问答复。请保留缺席说明。');
  return {index,missed};
}
function pointTable(index,host){
  need(validKinds(host),'主持人的每条意见请标出类型。');
  const result=new Map();
  for(const [id,points] of Object.entries({...index,codex:host}))
    points.forEach((kind,i)=>result.set(id+'.'+(i+1),kind));
  return result;
}
const sides=['yes','no','when','watch'];
function organize(host,issues,table){
  need(Array.isArray(issues)&&issues.length<=24);
  const groups=issues.map(issue=>{
    shape(issue,['kind','exclusive',...sides]);
    const {kind,exclusive=false}=issue;
    need(['fact','choice','taste'].includes(kind)&&typeof exclusive==='boolean'&&(!exclusive||kind==='choice'));
    const group={kind,exclusive};
    for(const key of sides){
      const ids=issue[key]===undefined?[]:issue[key];
      need(Array.isArray(ids)&&ids.length<=table.size&&ids.every(id=>table.has(id))&&unique(ids).length===ids.length,
        '有意见找不到对应发言。请核对原轮次、发言人和顺序。');
      group[key]=ids;
    }
    const binary=[...group.yes,...group.no,...group.when];
    need(binary.length||group.watch.length);
    const affirmed=new Set(group.yes.map(who)),opposed=new Set(group.no.map(who));
    need(!group.no.some(x=>affirmed.has(who(x)))&&!group.when.some(x=>affirmed.has(who(x))||opposed.has(who(x))),
      '同一个人给了不同条件，请拆开比较，或保留为条件意见。');
    need(![...group.yes,...group.no].some(x=>table.get(x)==='condition'),
      '有条件的意见请单列，不能计入明确赞成或反对。');
    need(kind!=='fact'||![...binary,...group.watch].some(x=>table.get(x)==='taste'),
      '个人喜好请单列，不能用来证明事实。');
    need(!group.watch.some(x=>table.get(x)==='taste'),'个人喜好请交给用户决定。');
    return group;
  });
  return {host,groups};
}
function analysis(round,table){
  const examine=new Set([...table.keys()].filter(k=>table.get(k)==='risk'));
  const noted=new Set();
  const topics=round.groups.map((g,i)=>{
    const yes=unique(g.yes.map(who)),no=unique(g.no.map(who));
    const divided=!!yes.length&&!!no.length;
    const minority=divided&&yes.length!==no.length?(yes.length<no.length?g.yes:g.no):[];
    const refs=unique(sides.flatMap(k=>g[k]));
    for(const id of refs)noted.add(id);
    for(const id of g.watch)examine.add(id);
    if(g.kind==='fact')for(const id of refs)examine.add(id);
    return {topic:i+1,...g,divided,minority,priority:divided&&g.kind==='fact'?'verify':
      g.kind==='taste'||g.kind==='choice'?'user-choice':'check-source'};
  });
  return {topics,check:[...examine],other:[...table.keys()].filter(k=>!noted.has(k))};
}

// A conservative shortcut for direct references. It never decides intent to
// execute. Negation, alternatives, quotes and conditional instructions need
// the host to read the whole message, including exclusions, before supplying
// an explicit list. No free text enters the index or the result.
const lead=/^(?:好[的滴呀]?[,。]?|那|就|我|麻烦|请|这次|这轮|先|帮我|想|还是|决定|只|直接){0,8}(?:按照|按|用|选择|选|要|把|保留|组合|采用|采纳|上次|上一轮|刚才|沿用|参考|拿)/;
function reuse(text){
  if(typeof text!=='string'||text.length>600)return false;
  const s=text.normalize('NFKC').replace(/\s+/g,'');
  if(!lead.test(s))return /^(?:grok|qwen|kimi|glm|ollama|lmstudio|千问|通义千问|智谱)(?:的)?第[一二三四五六七八九十\d]{1,3}(?:条|点|个)(?:建议|意见|方案|提醒)?[。.!]*$/i.test(s);
  if(/(?:再请|再让|再问|再叫|重新讨论|一起讨论|各位怎么看|大家觉得|再讨论|再聊|再次讨论|重新征求|再给|再出|调用|重新设计|帮我做|重新做|新想法|新方案|创意能力|布局能力)/.test(s))return false;
  return /(?<![a-z])(?:gemini|agy|claude|codex|deepseek|dsh|ds|grok|qwen|kimi|glm|ollama|lmstudio|千问|通义千问|智谱)(?:上次|之前|刚才)?(?:提出的|给出的|说的|给的|提的|的|所说的|提到的|(?=第|提醒|指出|提示))(?:第?[一二三四五六七八九十\d]{1,3}[种项个条版套点]|创意|点子|想法|思路|做法|建议|方案|意见|排版|布局|配色|文案|提醒|指出|风险|提示|问题|条件|风格|设计)/i.test(s);
}
function resolveText(text,table){
  need(typeof text==='string'&&text.trim()&&text.length<=600);
  if(!reuse(text))return;
  const s=text.normalize('NFKC').replace(/\s+/g,'').replace(lead,'')
    .replace(/[,。!、]*(?:其他|其它|其余)(?:地方|部分|的)?(?:都)?(?:别动|不动|不要动|别改|不改|保持不变)[。!.]*$/,'');
  const names=[...s.matchAll(/(?<![a-z])(?:gemini|agy|claude|codex|deepseek|dsh|ds|grok|qwen|kimi|glm|ollama|lmstudio|千问|通义千问|智谱)(?![a-z])/gi)];
  if(!names.length||names.length>12||names[0].index!==0)return;
  const out=[];
  for(const [i,m] of names.entries()){
    const actor=aliases.get(m[0].toLowerCase());
    const fragment=s.slice(m.index+m[0].length,names[i+1]?.index)
      .replace(/[,。!、.]*$/,'').replace(/(?:和|与|加上|再看|以及|再用|再选|采用|处理)$/,'').replace(/[,、]+$/,'');
    const ref=/^(?:上次|之前|刚才)?(?:的|提的|给的|提出的|给出的|说的|提到的)?(?:第([一二三四五六七八九十\d]{1,3})(?:个|条|点|版|种|项|套)?)?(创意|建议|想法|点子|思路|意见|方案|排版|布局|配色|文案|设计|风格|做法|风险|条件|(?:提醒|指出|提示)(?:的)?(?:问题|风险)?)?(?:也?(?:处理一下|处理|保留|采用|照做))?$/.exec(fragment);
    if(!ref||(!ref[1]&&!ref[2]))return;
    if(ref[1]){
      const n=ref[1],v=/^\d{1,2}$/.test(n)?Number(n):['','一','二','三','四','五','六','七','八','九','十','十一','十二'].indexOf(n);
      if(v<=0||v>12)return;
      out.push(actor+'.'+v);
    }else{
      const risks=[...table.keys()].filter(k=>who(k)===actor&&table.get(k)==='risk');
      out.push(/提醒|指出|风险|提示/.test(fragment)&&risks.length===1?risks[0]:actor);
    }
  }
  return out;
}
// A selection is a read-only proposal. Resolve only exact speakers and
// ordinals supplied by the host from the user's words. Keep the rest untouched.
function combine(take,table,board){
  need(Array.isArray(take)&&take.length>0&&take.length<=table.size+members.length+1);
  const chosen=new Set(),ask=[];
  for(const ref of take){
    need(typeof ref==='string'&&ref.length<=20);
    const match=/^([a-z]+|千问|通义千问|智谱)(?:\.([1-9]\d?))?$/i.exec(ref);
    const id=match&&aliases.get(match[1].toLowerCase());
    need(id,'请核对发言人。');
    const available=[...table.keys()].filter(k=>who(k)===id);
    const point=match[2]?id+'.'+match[2]:available.length===1?available[0]:null;
    if(!point||!table.has(point)){
      ask.push({by:id,reason:!available.length?'absent':!point?'which':'missing',available});
      continue;
    }
    chosen.add(point);
  }
  const pending=new Set();
  for(const g of board.topics){
    if(!g.divided)continue;
    const yes=g.yes.filter(k=>chosen.has(k)),no=g.no.filter(k=>chosen.has(k));
    if(yes.length&&no.length&&(g.exclusive||g.kind==='fact')){
      const involved=[...yes,...no];
      ask.push({topic:g.topic,reason:g.kind==='fact'?'verify':'incompatible',involved});
      for(const id of involved)pending.add(id);
    }
  }
  const related=board.topics.filter(g=>sides.some(k=>g[k].some(x=>chosen.has(x))));
  const alsoCheck=unique(related.flatMap(g=>{
    const refs=[...g.watch];
    if(g.kind==='fact'){
      if(g.yes.some(x=>chosen.has(x)))refs.push(...g.no);
      if(g.no.some(x=>chosen.has(x)))refs.push(...g.yes);
    }
    return refs;
  })).filter(x=>!chosen.has(x));
  return {selected:[...chosen],compatible:[...chosen].filter(k=>!pending.has(k)),ask,alsoCheck,
    check:board.check.filter(k=>chosen.has(k)),conditions:unique([...table.keys()].filter(k=>
      chosen.has(k)&&(table.get(k)==='condition'||board.topics.some(g=>g.when.includes(k))))),
    scope:'selected-only',execution:false};
}
function action(d,r,db,save,lookup){
  const {index,missed}=indexed(r,db);
  const stamp=round=>digest(['crew-points-v1',r.run,index,round]).slice(0,20);
  const previous=r.comparison;
  const out={run:r.run};
  if(d.action==='compare'){
    shape(d,['action','run','host','issues','previous']);
    if(Object.hasOwn(d,'host')||Object.hasOwn(d,'issues')){
      const table=pointTable(index,d.host);
      const current=organize(d.host,d.issues,table);
      if(!previous||stamp(previous)!==stamp(current)){
        need(r.stage==='advised'&&(previous?d.previous===stamp(previous):d.previous===undefined),
          '轮次已结束或上一次归类已变化，请重新核对已有分歧。');
        // Only bounded enums and positional IDs from the local receipts.
        r.comparison=current;
        save(r);
      }
    }
  }
  const round=r.comparison;
  need(round,'请先按这一轮的真实答复核对各条意见。');
  out.basis=stamp(round);
  const table=pointTable(index,round.host);
  // Revalidate a saved map against today's surviving receipt indexes before
  // showing it. A lost, malformed or replaced point cannot change speaker.
  const board=analysis(organize(round.host,round.groups,table),table);
  if(d.action==='compare')return {...out,index:{...index,codex:round.host},missed,...board};
  need(d.basis===out.basis,'轮次或意见已变化，请回到原讨论核对。');
  if(d.action==='combine'){
    const natural=Object.hasOwn(d,'request');
    shape(d,['action','run','basis',natural?'request':'take']);
    const take=natural?resolveText(d.request,table):d.take;
    if(natural&&!take)return {...out,selected:[],compatible:[],ask:[{reason:'interpret-in-context'}],
      check:[],alsoCheck:[],conditions:[],scope:'selected-only',execution:false};
    return {...out,...combine(take,table,board)};
  }
  need(d.action==='checkPoint');
  shape(d,['action','run','basis','point','sample']);
  need(board.check.includes(d.point),'请选择本轮待核对的事实或风险。');
  const measurement=require('./decision-checks.cjs').check(d.sample,lookup);
  return {...out,point:d.point,measurement,appliesTo:d.sample.kind==='test'?'tracked-files-only':'provided-input-only',execution:false};
}
module.exports={hint,parts,summary,validKinds,action,reuse};
