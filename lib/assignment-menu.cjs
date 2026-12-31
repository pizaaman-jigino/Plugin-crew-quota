'use strict';
const {command}=require('../skills/crew/scripts/assignments.cjs');
const {names,title}=require('../skills/crew/scripts/assignment-guide.cjs');
const labels={codex:'Codex',gemini:'Gemini',claude:'Claude',deepseek:'DeepSeek',host:'当前助手 / Host'};
const label=x=>labels[x],area=x=>title[x]||x;
const channels={agy:'AGY CLI','claude-code':'Claude Code CLI'};
const cancel='未保存分工。 / Assignments unchanged.';
const showList=ids=>ids.map(label).join(', ');
const modes={balanced:'均衡 / Balanced',economy:'优先节省 / Economy',suggest:'只提示 / Suggest only',inherit:'沿用上层或默认均衡 / Inherit or use balanced'};
const gemini={
  creative:'创意发散，最高中档（默认） / Ideas, up to Medium (default)',
  medium:'参与更多任务，最高中档 / Wider role, up to Medium',
  adaptive:'参与更多任务，跟随难度升档 / Wider role, scale with difficulty',
  inherit:'沿用上层，未设置时用创意中档 / Inherit or use creative mode'
};
function summary(s){
  const lines=['节流 / Call preference   '+modes[s.efficiency||'inherit']];
  lines.push('Gemini   '+gemini[s.geminiMode||'inherit']);
  if(s.channel)lines.push('Claude → '+channels[s.channel]);
  if(s.mode==='inherit')lines.push('沿用上层或原设置 / Inherit existing choices');
  else if(s.mode==='skip')lines.push('由当前助手处理 / Host only');
  else{
    lines.push('参与者 / Participants   '+showList(s.pool));
    for(const [topic,r] of Object.entries(s.rules))lines.push('  '+area(topic)+'\n    '+[
      r.lead.length?'主做优先顺序 / Lead order   '+r.lead.map(label).join(' → '):'',
      r.review.length?'复核 / Review   '+showList(r.review):'',
      r.never.length?'不参与 / Excluded   '+showList(r.never):''
    ].filter(Boolean).join('    '));
  }
  return lines.join('\n');
}
function numbers(raw,choices){
  return raw.split(/[\s,，、]+/).map(x=>/^[1-4]$/.test(x)&&choices.includes(names[x-1])?names[x-1]:null);
}
async function answer(ask,print,q){
  if(q.kind==='channel'){
    print('邀请 Claude 时走哪个渠道？ / Which channel should invite Claude?');
    print('  1  AGY CLI\n  2  Claude Code CLI');
    print('仅选择渠道。使用本人账号，未授权不会调用或换渠道。 / Your own account. No calls or channel changes without approval.');
    const input=await ask('选择 / Choose 1–2   ');
    return !input?null:({'1':'agy','2':'claude-code'})[input]||'invalid';
  }
  if(q.kind==='members'||q.kind==='priority'){
    const pool=q.kind==='members';
    print(pool?'先选愿意合作的助手。 / Choose the advisors you want.':
      area(q.area)+' 有多人主做，按优先顺序填全部编号。 / Rank every lead for this duty.');
    if(!pool)print('首选不可用时，换人前会先问。 / You decide before a standby takes over.');
    print(q.choices.map(x=>'  '+(names.indexOf(x)+1)+'  '+label(x)).join('\n'));
    const raw=await ask('编号用空格隔开 / Enter numbers separated by spaces   ');
    return !raw?null:numbers(raw,q.choices);
  }
  const roles={lead:'主做什么？ / What should this advisor lead?',review:'复核什么？ / What should this advisor review?',
    never:'不参与什么？ / What should this advisor avoid?'};
  print(label(q.member)+'   '+roles[q.kind]);
  const topics=Object.keys(title);
  print(q.choices.map(x=>'  '+(topics.indexOf(x)+1)+'  '+title[x]).join('\n'));
  if(q.previous.length)print('之前 / Previous   '+q.previous.map(area).join(', '));
  print('可多选，0 跳过此项。自定义短名用逗号隔开，勿填私人信息。 / Pick several or 0 to skip. Separate custom labels with commas. No private details.');
  if(q.kind==='lead')print('想细分复核和不参与的事项？在末尾加 + 。 / For review and exclusion options, end with +.');
  const raw=await ask('填写 / Enter   ');
  if(!raw)return null;
  const advanced=raw.endsWith('+')&&q.kind==='lead';
  const data=(advanced?raw.slice(0,-1):raw).trim();
  const values=data==='0'?[]:data.split(/[,，、]/).flatMap(token=>{
    const text=token.trim();
    if(!/^[0-9\s]+$/.test(text))return [text];
    return text.split(/\s+/).map(x=>/^[1-8]$/.test(x)?topics[Number(x)-1]:null);
  });
  return q.kind==='lead'?{lead:values,advanced}:values;
}
async function menu(ask,scope='personal',print=console.log){
  const start=command({action:'show'});
  print(scope==='personal'?'\n个人分工 · 本机三个应用共用 / Personal roles shared by three apps':
    '\n当前项目 · 仅覆盖填写的事项 / This project only. Other duties are inherited.');
  print('当前设置 / Current choices\n'+summary(start[scope]));
  print('本机设置，不发送任务。空行退出。 / Offline setup. Leave a line empty to cancel.');
  print('  1  逐位设置，替换本范围的分工 / Set up each advisor and replace this scope');
  if(scope==='personal')print('  2  只换 Claude 渠道 / Change only the Claude channel');
  print('  3  由当前助手独立处理 / Skip and use the host only\n  4  清除本范围分工，保留渠道 / Reset roles here and keep the channel');
  print('  5  调整节流方式，不改分工 / Change call preference and keep roles');
  print('  6  调整 Gemini 的分工和推理档位 / Gemini role and reasoning level');
  print('当前生效 / In effect   Gemini   '+gemini[start.geminiMode]);
  const which=await ask('请选择 / Choose   ');
  if(!which)return print(cancel);
  let changes;
  if(which==='1')changes={type:'guide',answers:[]};
  else if(which==='2'&&scope==='personal'){
    const channel=await answer(ask,print,{kind:'channel'});
    if(!channel)return print(cancel);
    changes={type:'channel',channel};
  }else if(which==='3'||which==='4')changes={type:which==='3'?'skip':'reset'};
  else if(which==='6'){
    print('点名、已有分工和必需复核优先。不会改变主持应用本身的模型。 / Named advisors, saved duties and required checks come first. The host model stays unchanged.');
    const options=Object.keys(gemini);
    options.forEach((key,i)=>print('  '+(i+1)+'  '+gemini[key]));
    const answer=await ask('请选择 / Choose 1–4   ');
    if(!/^[1-4]$/.test(answer))return print(cancel);
    changes={type:'gemini',mode:options[Number(answer)-1]};
  }
  else if(which==='5'){
    print('点名、分工和复核照常保留。 / Explicit requests, roles and required reviews stay in place.');
    print('  1  均衡，简单改写由主持人做 / Balanced, keep small edits with the host');
    print('  2  优先节省，常规小事也自己做 / Economy, handle routine tasks too');
    print('  3  只提示，由我决定 / Suggest only, let me decide');
    print('  4  沿用上层或默认均衡 / Inherit or use balanced');
    const mode=({'1':'balanced','2':'economy','3':'suggest','4':'inherit'})[await ask('请选择 / Choose   ')];
    if(typeof mode!=='string')return print(cancel);
    changes={type:'efficiency',mode};
  }
  else return print(cancel);
  const request={action:'preview',scope,changes};
  for(;;){
    const res=command(request);
    if(!res.ready){
      if(!res.question.choices.length)return print('没有可用选项，请检查个人设置。 / No choices. Check your preferences.');
      const a=await answer(ask,print,res.question);
      if(a===null)return print(cancel);
      changes.answers.push(a);
      continue;
    }
    if(command({action:'show'}).version!==start.version)return print('设置已变，请重新预览。 / Settings changed. Preview again.');
    print('\n请核对 / Review your choices\n'+summary(res.after));
    print('这不会授权付费。 / This does not authorize charges.');
    if(!/^(?:y|yes|是)$/i.test(await ask('保存分工？ / Save these choices? [y/N]   ')))return print(cancel);
    command({...request,action:'save',token:res.token});
    return print('已保存，下次预览生效。 / Saved for the next preview.');
  }
}
module.exports={menu,summary};
