'use strict';
const prefs=require('../skills/crew/scripts/preferences.cjs');
const pairs={
  advisors:['顾问 / Advisors',{codex:'Codex',gemini:'Gemini (AGY)',claude:'Claude',deepseek:'DeepSeek'}],
  quotaSources:['查余额时联系 / Balance sources',{codex:'Codex',agy:'AGY (Gemini + Claude)',deepseek:'DeepSeek'}],
  adaptive:['参考项目历史选人 / Consider project history',{true:'开启 / On',false:'关闭 / Off'}],
  collaboration:['协作时长 / Collaboration',{once:'仅本次 / This task',chat:'本次对话 / This chat'}],
  language:['回复语言 / Language',{auto:'跟随提问 / Match the user',zh:'中文',en:'English'}],
  style:['回复详略 / Detail',{normal:'常规 / Normal',brief:'简短 / Brief',detailed:'详细 / Detailed'}],
  quotaScope:['默认用量范围 / Usage scope',{project:'当前项目 / This project',all:'本机全部项目 / All projects'}]
};
const areas={ideas:'创意 / Ideas',study:'学习 / Study',research:'调研 / Research',design:'设计与表达 / Design and writing',
  code:'编程 / Coding',numbers:'核算 / Calculations',review:'审查 / Review',general:'其他 / Other'};
// Keep the same number for each advisor in both menus.
const roleOptions={...pairs.advisors[1],host:'只用当前助手 / Host only',auto:'自动 / Auto'};
const none='无 / None';
const unchanged='未保存更改。 / No changes saved.';
function show(s){
  function line(k){
    const [label,opts]=pairs[k],value=s[k];
    return label+'  ·  '+(Array.isArray(value)?value.map(x=>opts[x]).join(', ')||none:opts[value]);
  }
  const roles=Object.entries(s.roles).map(([area,id])=>areas[area]+' → '+roleOptions[id]).join('\n      ');
  const paid=s.maxPaidCalls===null?'不另设上限，仍需授权 / No cap, approval required':s.maxPaidCalls===0?'不使用 / Off':String(s.maxPaidCalls);
  return [
    '  1   '+line('advisors'),
    '  2   旧版首选 / Legacy preferences  ·  '+(roles||roleOptions.auto),
    '  3   每单 DeepSeek 次数上限 / DeepSeek calls per task  ·  '+paid,
    '  4   '+line('adaptive'),
    '  5   '+line('collaboration'),
    '  6   '+line('language'),
    '  7   '+line('style'),
    '  8   '+line('quotaScope'),
    '  9   '+line('quotaSources'),
    '  10  AGY 额度等待 / AGY wait  ·  '+s.agySeconds+' 秒 / s'
  ].join('\n');
}
function options(map){return Object.values(map).map((name,i)=>'  '+(i+1)+'  '+name).join('\n');}
const bad='输入无效，未修改。 / Invalid choice. Nothing changed.';
async function menu(ask,print=console.log){
  const prior=prefs.snapshot();
  print('\n个人设置 / My preferences');
  print('逐位分工与 Claude 渠道请用安装器第 6 项。新版分工优先。 / Choose 6 in setup for advisor roles and channels. New roles take priority.');
  print('同一电脑账号下的应用共用。不要输入密钥。 / Shared by your apps on this account. Never enter a key.');
  print('DeepSeek 每次仍需授权。 / Paid calls still require approval.');
  if(prior.newer)throw Error(prior.error);
  let state=prior.settings,reset=false;
  const patch={};
  const update=change=>{
    const next=prefs.merge(state,change);
    if(change.roles)change.roles={...patch.roles,...change.roles};
    Object.assign(patch,change);state=next;
  };
  const pick=async(label,map,multi=false)=>{
    print(label+'\n'+options(map));
    const input=await ask(multi?'输入编号，多个用空格分隔，0 全关 / Choose numbers, 0 for none   ':'请选择 / Choose   ');
    if(!input)return;
    if(input==='0'&&multi)return [];
    const keys=Object.keys(map);
    const selected=input.split(/[、，,\s]+/).map(n=>/^[1-9]\d?$/.test(n)?keys[Number(n)-1]:undefined);
    if(selected.includes(undefined)||new Set(selected).size!==selected.length||!multi&&selected.length>1){print(bad);return;}
    return multi?selected:selected[0];
  };
  for(;;){
    print('\n'+(state?show(state):prior.error));
    if(state){
      const unused=Object.values(state.roles).some(v=>v!=='host'&&(!state.advisors.includes(v)||v==='deepseek'&&state.maxPaidCalls===0));
      if(unused)print('有首选顾问已停用。派工前请看实际名单。 / A favorite is disabled. Check the plan before sending.');
    }
    print('  R   恢复默认 / Reset preferences');
    if(state)print('  S   保存 / Save');
    const choice=(await ask('输入编号，回车退出不保存 / Enter a number, blank to exit without saving   ')).toLowerCase();
    if(!choice||choice==='q'){print(unchanged);return;}
    if(choice==='r'){
      state=prefs.defaults();reset=true;
      for(const key of Object.keys(patch))delete patch[key];
      print('已预览默认值。按 S 保存。 / Defaults previewed. Press S to save.');
      continue;
    }
    if(!state){print(bad);continue;}
    if(choice==='s'){
      if(reset&&Object.keys(patch).length){
        // A reset plus edits is a single transaction, never two separate writes.
        if(prior.error){print('请先单独恢复默认。 / Reset damaged settings first.');continue;}
        for(const key of Object.keys(prior.settings.roles))if(!Object.hasOwn(state.roles,key))state.roles[key]=null;
        Object.assign(patch,state);reset=false;
      }
      if(!reset&&!Object.keys(patch).length){print(unchanged);return;}
      const change=reset?{reset:true}:{changes:patch};
      const preview=prefs.command({action:'preview',...change});
      if(!preview.changed.length){print('无需更改。 / No changes needed.');return;}
      if(prefs.snapshot().version!==prior.version)throw Error('其他窗口已修改设置，请重新打开。 / Reopen settings to see the latest changes.');
      print('\n保存后 / After saving\n'+show(preview.settings));
      const yes=(await ask('只保存偏好，不派工。确认保存？ / Save without sending any requests? [y/N]   ')).toLowerCase();
      if(!['y','yes','是'].includes(yes)){print(unchanged);return;}
      prefs.command({action:'save',...change,token:preview.token});
      print('已保存。下次预览和查询时生效。 / Saved for the next preview and quota check.');
      return;
    }
    if(choice==='2'){
      const area=await pick('选择一类任务 / Select a task type',areas);
      if(!area)continue;
      print('首选不可用时会在预览中说明。 / Preview shows if the preference is unavailable.');
      const who=await pick(areas[area],roleOptions);
      if(who)update({roles:{[area]:who==='auto'?null:who}});
      continue;
    }
    if(choice==='3'||choice==='10'){
      const cap=choice==='3';
      const answer=await ask(cap?'含分批和复核。0 禁用，* 不限次数 / Includes reviews. 0 off, * no cap   ':'15–300 秒 / seconds   ');
      if(!answer)continue;
      if(cap&&answer==='*'){update({maxPaidCalls:null});continue;}
      const n=Number(answer);
      if(!/^\d+$/.test(answer)||!Number.isSafeInteger(n)||!cap&&(n<15||n>300)){print(bad);continue;}
      update({[cap?'maxPaidCalls':'agySeconds']:n});
      continue;
    }
    const key=new Map([['1','advisors'],['4','adaptive'],['5','collaboration'],['6','language'],['7','style'],['8','quotaScope'],['9','quotaSources']]).get(choice);
    if(!key){print(bad);continue;}
    const value=await pick(...pairs[key],Array.isArray(state[key]));
    if(value!==undefined)update({[key]:key==='adaptive'?value==='true':value});
  }
}
module.exports={menu,show};
