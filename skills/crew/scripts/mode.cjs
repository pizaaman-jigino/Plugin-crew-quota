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
  const text = task.normalize('NFKC').trim().replace(/[。.!?]+$/u, '').trim();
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

module.exports={mode,checkTurn,checkQuestion,requireActive};
