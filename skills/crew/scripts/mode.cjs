'use strict';
// A thread switch only. Do not load the project journal, adapters or credentials here.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {createHash} = require('node:crypto');

function mode(action) {
  if (!['on', 'off', 'status'].includes(action)) throw Error();
  const id = require('./host.cjs').thread() || '';
  if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id) || /^0[-0]+$/.test(id)) {
    throw Error('missing thread');
  }
  const key = createHash('sha256').update('crew-mode-v1/' + id.toLowerCase()).digest('hex');
  let dir = fs.realpathSync.native(os.homedir());
  if (!path.isAbsolute(dir) || dir.startsWith('\\\\')) throw Error();
  for (const part of ['.crew-quota', 'state', 'threads-v1']) {
    dir = path.join(dir, part);
    if (action === 'on') {
      try { fs.mkdirSync(dir, {mode: 0o700}); }
      catch (e) { if (e.code !== 'EEXIST') throw e; }
    }
    const st = fs.lstatSync(dir, {throwIfNoEntry: false});
    if (!st && action !== 'on') return false;
    if (!st?.isDirectory() || st.isSymbolicLink()) throw Error();
  }
  const file = path.join(dir, key + '.on');
  const marker = 'crew-v1 ' + key + '\n';
  if (action === 'on') {
    try { fs.writeFileSync(file, marker, {flag: 'wx', mode: 0o600}); }
    catch (e) { if (e.code !== 'EEXIST') throw e; }
  }
  const st = fs.lstatSync(file, {throwIfNoEntry: false});
  if (!st && action !== 'on') return false;
  if (!st?.isFile() || st.isSymbolicLink() || st.nlink !== 1) throw Error();
  if (action === 'off') {
    fs.unlinkSync(file);
    return false;
  }
  if (st.size !== marker.length || fs.readFileSync(file, 'utf8') !== marker) throw Error();
  return true;
}

function requireActive() {
  try { if (mode('status')) return; } catch {}
  throw Object.assign(Error(), {publicMessage: '当前对话未开启团队模式或无法确认状态，未发起协作。 / Crew is off or the chat is unverified. No requests sent.'});
}

// The host resolves intent first. Reject literal switches and quota commands
// here too, in case a control is mistakenly passed as the task itself.
function checkTurn({run, task}) {
  requireActive();
  if (typeof run !== 'string' || !run.trim() || typeof task !== 'string') throw Error();
  checkQuestion(task);
}
function checkQuestion(task) {
  if(typeof task!=='string')throw Error();
  if(/^\s*(?:请|帮我|请帮我)?\s*(?:crew\s*)?(?:重新分工|给助手分工|(?:编辑|改变|调整|配置|修改|查看|重设|安排|更改|设置)(?:个人|本项目|项目|助手|顾问|默认)?(?:分工|职责|渠道)|(?:(?:set up|configure|edit|show|change|view|reset) (?:my |the |crew )?)?(?:assignments|advisor roles|roles|claude channel)\b)/i.test(task.normalize('NFKC')))
    throw Object.assign(Error(),{publicMessage:'请使用本机分工向导，未派工。 / Open assignment setup locally. Nothing sent.'});
  const text = task.normalize('NFKC').trim().replace(/[。.!?]+$/u, '').trim();
  checkLocal(text);
  checkSwitch(text);
}
// This is an extra guard for common literal controls. The host handles
// context and intent. A match here never authorizes saving or revising data.
function learningRequest(local){
  const q=local.replace(/\s+/g,'');
  const action=q.replace(/^(?:请帮我|请|帮我)?(?:查看|显示|查查|查一下|列出|搜一下|查找|查询|回顾|保存|设置|修改|改|调整|编辑|删除|清空|移除|停用|暂停|开启|打开|关闭|更正|记录|撤销|管理|记下|更新|统计|看看|看一下|只看|看|查)/u,'');
  const topic=action.replace(/^(?:(?:我的|本机|本项目|这个项目|当前项目|所有项目|全机|上次|之前|这次|上回|这轮|上一轮|最近|本次|大家|以前|刚才|到底|的|里|中)){1,5}/u,'');
  if(/^(?:个人习惯|个人偏好|通用习惯|项目经验|经验记录|建议效果|采纳记录|建议反馈|建议的?实际效果|效果记录|建议的效果)/u.test(topic))return true;
  if(/^(?:我(?:的)?(?:习惯|偏好)|(?:本项目|这个项目|当前项目|本次|这次|上次|这条|这次的项目|这份)(?:的|里|中)?(?:经验|教训))/u.test(action))return true;
  if(/^(?:谁|哪位(?:助手)?|哪条|哪些)(?:的)?(?:建议|意见|办法|方案).{0,12}(?:有用|好用|有效|管用|奏效|没用|无效|起作用|采纳|采用)/u.test(topic))return true;
  if(/^(?:有哪|哪).{0,6}(?:建议|办法|方案).{0,12}(?:有效|没用|无效|试过|起作用)/u.test(topic))return true;
  if(/^(?:谁|哪位|哪个助手).{0,6}(?:发现|指出|纠正)了?(?:关键|重大)(?:问题|错误)/u.test(topic))return true;
  if(/^(?:把|将).{0,32}(?:建议|意见|方案|提醒|第.{1,3}条|反馈|这条).{0,10}(?:记为|标为|改成|改为)(?:未?采纳|未?采用|待验证|部分有效|有效|无效|没用|有用|关键纠错)/u.test(q))return true;
  if(/(?:记住|存为|记为|记作|保存为|设为)(?:这是|这个|这条|我的|本项目的?|一条|长期|个人|通用)?(?:习惯|偏好|项目经验|经验)|^(?:把|将).{0,16}(?:偏好|习惯|建议反馈|建议评价)(?:改掉|撤销|删掉|清空|取消)/u.test(q))return true;
  if(/^(?:我)?(?:已经|用了|采纳了|试过了?|采用了|按)?(?:Gemini|Claude|AGY|DSH?|DeepSeek|Codex|你)(?:的)?(?:第[一二三四五六七八九十0-9]{1,3}条|建议|办法|方案).{0,12}(?:有效|无效|没用|有用|管用|有帮助|帮了忙|解决了|没解决|采用了|采纳了|还没试)/iu.test(topic))return true;
  if(/^(?:以后|今后|往后|平时|后面)(?:换哪个项目|每次|我|都|回复时){0,4}(?:喜欢|希望|偏好|先说|先给|先讲|先看|习惯)/u.test(q))return true;
  if(/^(?:纠正|更正|撤回|取消|撤销|删除|查看|查一下)(?:这条|上次的|我的)?(?:反馈记录|建议评价|建议反馈|采纳|采用|关键纠错)/u.test(q))return true;
  if(/^(?:这条|那条|第[一二三四五六七八九十0-9]{1,3}条|(?:Gemini|Claude|AGY|DSH?|DeepSeek|Codex)的.{1,8})(?:建议|方案|提醒|意见|我|已经|，|,|试过了?|还|确实|并|也|真|只|只是){0,5}(?:有效|无效|没用|有用|有帮助|帮了|管用|奏效|没奏效|没解决|解决了|没采用|未采用|采用了|采纳了|没采纳|没试|用了|关键纠错)/iu.test(topic))return true;
  if(/^(?:关键纠错|反馈记录|采纳和实际效果|建议采纳和实际效果|个人记忆|暂停的习惯)/u.test(topic))return true;
  return /^(?:(?:show|save|forget|review|update|clear|edit|delete|list|recall|pause|resume|disable|enable) (?:my |the |this )?)?(?:(?:personal )?habits|personal preferences|project (?:lessons|experience)|advice feedback|suggestion outcomes)\b/i.test(local);
}
function checkLocal(task){
  if(typeof task!=='string')throw Error();
  const local=task.normalize('NFKC').trim().replace(/^(?:请帮我|请|帮我|please\s+)?\s*(?:crew\s*)?/i,'');
  if(/^(?:(?:新建|打开|设置|列出|预览|查看|更换|替换|添加|加入|配置|禁用|移除|删除|关闭|启用|接入|开启|调整|切换|暂停|恢复|管理|连接)(?:新的?|我|我的|本地|本机|云端|原来|现有|已选|可用|一个|其他|的|标准|所有|\s){0,8}(?:助手名单|团队成员|原班人马|顾问名单|自由组队|模型列表|本地模型|本机模型|grok|qwen|glm|kimi|ollama|lm\s*studio|通义|千问|智谱)|自由组队|自选助手|助手管理|(?:show|list|enable|disable|add|remove|configure|manage|connect)\s+(?:my |the |local )?(?:providers?|models?|assistants?|ollama|lm\s*studio|qwen|grok|kimi|glm)\b)/iu.test(local))
    throw Object.assign(Error(),{publicMessage:'请在本机管理助手名单，不需要派工。'});
  // Relay is opt-in. Even an explicit request only opens the local host
  // workflow, never the advisor pipeline or an automatic transfer.
  const relay=local.replace(/^(?:[$@/]crew\s*)?(?:请帮我|请|帮我)?\s*/i,'').replace(/\s+/g,'');
  if(/(?:[\\/][^\\/]{1,255}\.crew\.json|cr1-[0-9a-f-]{36}-[0-9a-f]{64}\.json)/iu.test(local)||
     /^(?:指定|设置|选择|自定义|新建|选|用|把|将|从|更换|切换|停用|手动|使用|导入|导出|打开).{0,72}(?:文件夹|目录|文件|文件包|U盘|同步盘).{0,16}(?:用来接力|用于接力|做接力|来接力|跨设备接力|项目接力|接力$|接上次进度)/iu.test(relay))
    throw Object.assign(Error(),{publicMessage:'这是接力文件或位置，请在本机核对，未派工。'});
  if(/^(?:(?:把|将|从|在|到|用|通过|给|想|我要|我想|先|另|手动|导入|导出|打开|选|换|设置|使用|预览|接收|查看|读|载入|新建|创建|指定|存|保存|断开|绑定|解除|连接|设为).{0,100}(?:接力(?:包|摘要|文件|目录|位置|记录|项目|进度)|自定义接力|手动接力|\.crew\.json)|(?:导入|导出|手动导入|手动导出|从文件导入|从目录导入|从文件读取|从文件夹读取|从接力文件).{0,20}(?:项目进度|进度摘要|这次进度|进度接力|接力|进度)|(?:import|export|open|choose|configure|inspect|preview|connect|set|unpack|load).{0,60}(?:crew\.json|(?:relay|handoff)(?:file|folder|directory|package|bundle)))/iu.test(relay))
    throw Object.assign(Error(),{publicMessage:'请先在本机核对接力位置和范围，未派工，也未访问云盘。'});
  if(/^(?:(?:配置|设置|开启|启用|关闭|断开|停用|查看|读取|预览|保存|写入|继续|恢复|撤销|删除|取消|切换|查找|管理|清理|合并|从)?(?:一下)?(?:项目|私人|跨平台|跨电脑|跨应用|跨项目|跨设备|云端|云盘)?接力(?!赛|棒|跑)|(?:把|将).{0,50}(?:进度|接力摘要|接力记录)(?:先)?(?:存|记|保存|带|同步|接|发往|写入)|(?:我想)?(?:在|从)(?:另一台|另一部|新电脑|新聊天|mac|windows|刚才).{0,45}(?:接着|继续|接力|上次)|(?:解除|断开|切换|关闭|暂停|停用|关掉|不用).{0,24}接力|(?:参考|借用|引用).{0,42}(?:上次的|上回的|另一个项目)|(?:存|保存|同步|记下|接上|取回|找回|恢复)(?:一下|下)?(?:.{0,40}的)?(?:进度|接力记录)|(?:接着|接上|继续|找回|恢复|从|参照|参考|引用|借用).{0,64}(?:上次进度|上次的进度|上次存的|上回的进度|上次的项目|项目进度|的进度|项目继续|接力记录|接力摘要|云端记录|已存方案)|(?:我)?(?:换|去|到|在)(?:另一台|另一个|mac|windows|新)(?:电脑|聊天|上)?.{0,12}(?:接力|接着|继续)|(?:setup|enable|disable|resume|save|show|read|restore|export|import|continue|sync)(?:(?:my|the|a|this)?(?:crew|cloud|project|device|private)?){0,2}(?:relay|handoff|progress))/iu.test(relay))
    throw Object.assign(Error(),{publicMessage:'请由主持人核对接力要求，未派工，也未访问云盘。'});
  const why=/^(?:这次|这一轮|上次|刚才|这轮|之前|本次)?(?:为啥|为什么|怎么|为何)\s*(?:这次|这轮|刚才|会|要|把|又|当时|决定|是|选择|让|派给|交给|选了|改派给|换成|换了|用了|用|没叫|没让|没选|没有叫|不用){0,4}\s*(?:(?:这样|这么)分(?:的|呢|配)?[。？！!?]*$|(?:(?:这样|这么|如此|这么来|这样来|按这个|调整)?(?:分工|派工|安排(?:分工|人选|成员|助手)|分配(?:任务|工作|助手)?|指派|选人|换人|改派))|(?:claude|gemini|agy|codex|dsh|deepseek)(?:来做|处理|接手|去做|参与|来负责|负责|来|$|[？?]))/iu;
  const routing=/^(?:(?:查看|显示|查询|清除|清空|解释|看看|说说|启用|开启|关闭|停用|打开|取消|设置|调整)?(?:一下)?(?:本次|这次|这轮|本机|上次)?(?:智能派工|自适应派工|智能分工|自动分工原因|分工原因|派工原因|额度(?:快照|缓存)|剩余额度记录)|(?:why (?:did you |was |this )?(?:assign|choose|pick|route|routing)|(?:show|clear|disable|enable) (?:adaptive routing|quota cache))\b)/iu;
  if(why.test(local)||routing.test(local))
    throw Object.assign(Error(),{publicMessage:'请在本机查看分工依据或调整智能派工，未联系顾问。'});
  // Local profile, lesson and outcome requests never need a provider.
  if(learningRequest(local))
    throw Object.assign(Error(),{publicMessage:'请在本机查看习惯、项目经验或建议效果，未发起派工。'});
  if(/^(?:(?:接力|交接|接手|撤回交接|接着上次|查看交接|继续上次|跨平台接力|把(?:这|当前|上次).{0,15}(?:交接|交给|移交|转给))|(?:切换到|换到|转到|由|让)\s*(?:codex|claude(?: code)?|agy|antigravity)\s*(?:接力|接手|继续|接着)|(?:开启|设置|查看|关闭|更改|调整|切换)?(?:智能)?节流|(?:查找|查询|查看|保存|清除|清空|关闭|开启|修改|删除|列出|搜索|更新|忘掉|忘记|回顾)?(?:本项目|项目|长期)(?:长期)?(?:记忆|决定)|记住|忘掉|忘记|(?:(?:start|offer|cancel|accept|preview|show|list) (?:a |the )?)?(?:handoffs?|hand off|take over|resume task|pick up where|remember|forget|recall|project memory|efficiency mode)\b|(?:find|search|show|clear|disable|enable|update|delete|review|edit|change|set) (?:the |my )?(?:project memory|saved decisions|efficiency mode)\b)/i.test(local))
    throw Object.assign(Error(),{publicMessage:'这是本机操作，未联系顾问。 / Handle this locally. No advisors contacted.'});
}
function checkSwitch(text){
  if(/^(?:(?:请|帮我|请帮我)\s*)?(?:(?:crew|quota)\s*)?(?:(?:我的|查看|显示|修改|打开|保存|重置|更改|调整|恢复|配置)(?:我的|个人|默认|团队|协作|用量|额度|派工)?(?:偏好|设置)|个人设置|设置(?:$|[，,。 ]|顾问|分工|协作|配额|额度|用量|\s*AGY)|(?:(?:show|edit|reset|save|change|open|view|update|set) (?:my |personal |crew |quota )?)?(?:settings|preferences)\b|(?:set|change) (?:the )?agy quota (?:wait|timeout)\b)/i.test(text))
    throw Object.assign(Error(),{publicMessage:'请在本机调整设置，未联系顾问。 / Use local settings. No advisors contacted.'});
  if(/\b(?:preview[ -]only|only (?:a )?preview|do not (?:send|contact|dispatch|call)|don['’]t (?:send|contact|dispatch|call)|no advisor calls?|no (?:external|model) requests?|check (?:my |project )?usage only)\b/i.test(text)||
     /^(?:show|check|view) (?:the |my )?(?:usage|balance|quota)(?: for this project)?$/i.test(text))
    throw Object.assign(Error(),{publicMessage:'仅预览或查询，未联系顾问。 / Preview or query only. No advisors contacted.'});
  // The retired word and Microsoft Teams are rejection cases only.
  if (/^[$@/](?:codepet:)?(?:crew|teams?|quota)\b/i.test(text) ||
      /^[$@/](?:microsoft[\s-]+)?teams?(?:\s|$|[\u3000-\u9fff])/i.test(text) ||
      /^(?:帮我|请)?(?:查|看|查询|查看|统计|看看)?(?:一下)?(?:(?:本次|这次|今日|今天|本周|这周|这单|本项目|所有项目|全部项目|这个项目|当前项目|全机|本机|各位|各|的)\s*){0,5}(?:团队|顾问|成员|助手)?(?:的)?(?:表现(?:如何|统计|怎么样)?|采纳率|关键纠错(?:次数)?|用量|余额|额度|耗时|费用)$/i.test(text) ||
      /(?:先别调用|只(?:看|要)?预览|仅预览|先不派工|这次不派工|只看派工|只查用量)/.test(text) ||
      /^(?:performance|(?:crew|team)\s+(?:performance|stats))$/i.test(text) ||
      /^(?:(?:crew|team)\s*(?:on|off|status|开启|关闭|状态)|stop (?:crew|team)|(?:请)?(?:开启|打开|关闭|取消|退出|停用|查看)?\s*(?:团队模式|crew|team)(?:状态|开着吗)?|(?:查|查询|查看)?(?:一下)?(?:剩余)?(?:额度|用量|余额))$/i.test(text) ||
      /^(?:这次|本次|这条|这一条|这轮)?(?:别|不要|禁止)(?:联网|外发|付费|扣费|调用助手)/.test(text)) {
    throw Object.assign(Error(), {publicMessage: '这是控制指令或单次查询，未发起协作。 / Control or query only. No advisors contacted.'});
  }
}

module.exports={mode,checkTurn,checkQuestion,checkLocal,requireActive};
