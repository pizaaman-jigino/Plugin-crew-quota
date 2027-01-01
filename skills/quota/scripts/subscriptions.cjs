'use strict';

const cp = require('node:child_process');
const {performance}=require('node:perf_hooks');
const path = require('node:path');

const cli=require('../../crew/scripts/availability.cjs');
const installed=cli.installed;
function launch(tool, args, options) {
  const file = installed(tool);
  if (!file) return;
  return cp.spawn(file, args, { ...options, cwd: path.dirname(file) });
}

function quota(n, max = 100) {
  if (typeof n === 'string' && n.trim()) n = Number(n);
  return Number.isFinite(n) && n >= 0 && n <= max ? n : undefined;
}

function row(name, remaining, reset) {
  const date = typeof reset === 'string' && /^\d{4}-\d\d-\d\dT/.test(reset) ? Date.parse(reset)
    : Number.isSafeInteger(reset) && reset > 0 ? reset * (reset < 1e11 ? 1000 : 1) : NaN;
  const item = { name, remaining: Math.round(remaining * 100) / 100 };
  // The display may round 0.004% down to zero. Do not turn that into a hold.
  Object.defineProperty(item,'routingRemaining',{value:remaining});
  if (Number.isFinite(new Date(date).getTime())) item.reset = new Date(date).toISOString();
  else if(reset!=null)Object.defineProperty(item,'routingInvalid',{value:true});
  return item;
}

function duration(minutes, fallback) {
  if (!Number.isSafeInteger(minutes) || minutes <= 0) return fallback;
  if (minutes % 1440 === 0) return (minutes / 1440) + ' 天';
  if (minutes % 60 === 0) return (minutes / 60) + ' 小时';
  return minutes + ' 分钟';
}

function codexWindows(result) {
  const map = result?.rateLimitsByLimitId || {};
  const main = map.codex || result?.rateLimits;
  const windows = [];
  function append(group, prefix) {
    for (const key of ['primary', 'secondary']) {
      const w = group?.[key];
      const used = quota(w?.usedPercent);
      if (used === undefined) continue;
      const name = duration(w.windowDurationMins, key === 'primary' ? '主额度' : '次额度');
      windows.push(row(prefix + name, 100 - used, w.resetsAt));
    }
  }
  append(main, '');
  // Never turn an unreadable primary/weekly window into apparent spare room.
  if(['primary','secondary'].some(k=>main?.[k]!=null&&quota(main[k].usedPercent)===undefined))
    for(const w of windows)if(!w.routingInvalid)Object.defineProperty(w,'routingInvalid',{value:true});
  let other = 0;
  for (const [id, group] of Object.entries(map)) {
    if (id === 'codex' || id === main?.limitId) continue;
    const label = /spark/i.test(id) ? 'Spark' : /code[_-]?review/i.test(id) ? '代码审查' : '其他额度 ' + (++other);
    append(group, label + ' · ');
  }
  return windows;
}

function agyWindows(result) {
  const data = result?.command?.data ?? result?.data ?? result;
  if (!Array.isArray(data?.groups)) return [];
  const windows = [];
  for (const [i, group] of data.groups.entries()) {
    if (!Array.isArray(group?.buckets)) continue;
    const id = group.name || group.label || group.id || '';
    const gemini = /^gemini(?: [2-9](?:\.\d+)?(?: (?:argon|neon|flash|pro))?)?$/i.test(id) ? id : 'Gemini';
    const mixed=/gemini/i.test(id)&&/claude/i.test(id);
    const label = mixed ? 'Gemini / Claude'+(/gpt/i.test(id)?' / GPT':'') : /gemini/i.test(id) ? gemini : /claude/i.test(id)
      ? (/gpt/i.test(id) ? 'Claude / GPT' : 'Claude') : /gpt/i.test(id) ? 'GPT' : '额度组 ' + (i + 1);
    const groups=[];
    if(/gemini/i.test(id)&&(!/(?:carbon|flash|argon|pro\b|[23]\.\d)/i.test(id)||/neon/i.test(id)))groups.push('agy');
    if(/claude/i.test(id)&&!/claude[- ]?code/i.test(id)&&(!/(?:opus|haiku)/i.test(id)||/sonnet/i.test(id)))groups.push('claude');
    let missing=false;
    const first=windows.length;
    for (const [j, b] of group.buckets.entries()) {
      const fraction = quota(b?.remaining_fraction ?? b?.remainingFraction, 1);
      const remaining = fraction === undefined
        ? quota(b?.remaining_percent ?? b?.remainingPercent ?? b?.remaining_percentage)
        : fraction * 100;
      if (remaining === undefined) { missing=true;continue; }
      const window = b.window || b.label || b.name || b.id || '';
      const name = /(?:^|[ _-])(?:five|5)[_ -]?h(?:ours?)?(?:$|[ _-])/i.test(window) ? '5 小时'
        : /(?:^|[ _-])(?:weekly|(?:seven|7)[_ -]?d(?:ays?)?)(?:$|[ _-])/i.test(window) ? '7 天' : '额度 ' + (j + 1);
      const item=row(label + ' · ' + name, remaining, b.reset_time ?? b.resetTime ?? b.resets_at);
      Object.defineProperty(item,'routingGroups',{value:groups});
      windows.push(item);
    }
    if(missing)for(const w of windows.slice(first))if(!w.routingInvalid)Object.defineProperty(w,'routingInvalid',{value:true});
  }
  return windows;
}

const messages=Object.freeze({
  missing:'未找到 AGY 命令行程序。 / AGY CLI not found.',
  launch:'未能启动 AGY。 / Could not start AGY.',
  interrupted:'AGY 通信中断。 / Lost contact with AGY.',
  upstream:'AGY 报告请求超时。 / AGY reported a request timeout.',
  login:'AGY 提示需要重新登录。 / Sign in to AGY again.',
  limited:'AGY 暂时限制了查询次数。 / AGY rate limit reached.',
  network:'AGY 报告网络连接失败。 / AGY reported a connection failure.',
  invalid:'无法识别 AGY 返回的额度。 / Could not read the AGY quota response.',
  empty:'AGY 没有返回可用额度。 / AGY returned no usable quota data.',
  failed:'AGY 查询未完成。 / AGY quota check failed.'
});
function reasonFor(issue,seconds){
  if(issue==='local'&&Number.isInteger(seconds)&&seconds>=15&&seconds<=300)
    return '本机等待 AGY 额度已超过 '+seconds+' 秒。 / Timed out locally after '+seconds+' seconds waiting for AGY.';
  return Object.hasOwn(messages,issue)?messages[issue]:undefined;
}
// Examine bounded output on failure only. Return a known category, never CLI text.
function classify(text,fallback){
  if(/deadline[_ ]exceeded|timed?[_ -]?out\b|ETIMEDOUT/i.test(text))return 'upstream';
  if(/too many requests|resource[_ ]exhausted|(?:http|status(?: code)?)\D{0,5}429\b/i.test(text))return 'limited';
  if(/\bunauthenticated\b|\binvalid_grant\b|not logged in|please (?:log|sign) in|login required/i.test(text))return 'login';
  if(/ECONN(?:RESET|REFUSED)|ENOTFOUND|no such host|network is unreachable|dial tcp|TLS handshake|connectex:/i.test(text))return 'network';
  return fallback;
}
function query(tool,start,seconds) {
  const rpc = tool === 'codex';
  const args = rpc ? ['app-server', '--listen', 'stdio://'] : ['usage', '--json'];
  const env=cli.environment();
  const fail = (issue='failed')=>rpc?{windows:[]}:{windows:[],issue,waitSec:seconds,reason:reasonFor(issue,seconds)};
  return new Promise(resolve => {
    const began=performance.now();
    function settle(value){
      if(!rpc)value.elapsedMs=Math.max(0,Math.round(performance.now()-began));
      resolve(value);
    }
    let child;
    try {
      child=start(tool,args,{env,shell:false,windowsHide:true,stdio:rpc?['pipe','pipe','ignore']:['ignore','pipe','pipe']});
    } catch { return settle(fail('launch')); }
    if (!child) return settle(fail('missing'));
    let buffer='',diagnostic='',bytes=0,done=false,next=1;
    const timer=setTimeout(()=>finish(fail('local')),rpc?15000:seconds*1000);
    const failure=code=>fail(rpc?code:classify(diagnostic+'\n'+buffer.slice(0,4096),code));
    function kill() {
      if (child.pid && child.exitCode == null) {
        try { child.kill('SIGKILL'); } catch { /* Only this child. */ }
      }
    }
    function finish(result) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      process.off('exit', kill);
      kill();
      child.stdin?.destroy();
      child.stdout.destroy();
      child.stderr?.destroy();
      buffer=diagnostic='';
      settle(result);
    }
    function complete(windows) {
      finish(windows.length ? { windows, asOf: new Date().toISOString() } : failure('empty'));
    }
    function send(message) { child.stdin.write(JSON.stringify(message) + '\n'); }
    function read(line) {
      if (done || !line.trim()) return;
      const message = JSON.parse(line);
      if (message?.method || message?.id !== next) return;
      if (message.error || !message.result) return finish(fail());
      if (next === 2) return complete(codexWindows(message.result));
      next = 2;
      send({ method: 'initialized', params: {} });
      send({ id: 2, method: 'account/rateLimits/read', params: {} });
    }
    process.once('exit', kill);
    child.on('error', () => finish(fail('launch')));
    if(!rpc&&child.stderr){
      child.stderr.on('error',()=>finish(fail('interrupted')));
      child.stderr.setEncoding('utf8').on('data',part=>{
        if(!done&&diagnostic.length<4096)diagnostic+=part.slice(0,4096-diagnostic.length);
      });
    }
    child.stdin?.on('error', () => finish(fail()));
    child.stdout.on('error', () => finish(fail('interrupted')));
    child.stdout.setEncoding('utf8').on('data', chunk => {
      if (done) return;
      bytes += Buffer.byteLength(chunk);
      if (bytes > 1024 * 1024) return finish(fail('invalid'));
      buffer += chunk;
      if (!rpc) return;
      const lines = buffer.split('\n');
      buffer = lines.pop();
      try { for (const line of lines) read(line); } catch { finish(fail()); }
    });
    child.once('close', code => {
      if (done) return;
      if (code !== 0) return finish(failure('failed'));
      try {
        if (!rpc) return complete(agyWindows(JSON.parse(buffer)));
        read(buffer);
      } catch { /* Never echo CLI output. */ }
      finish(failure('invalid'));
    });
    if (rpc) {
      try { send({ id: 1, method: 'initialize', params: { clientInfo: { name: 'plugin_crew_quota', version: '1.1.0' } } }); }
      catch { finish(fail()); }
    }
  });
}

async function codex(start = launch) { return query('codex', start); }
async function agy(start=launch,seconds=45){
  if(!Number.isInteger(seconds)||seconds<15||seconds>300)throw Error('Invalid AGY timeout');
  return query('agy',start,seconds);
}
module.exports={codex,agy,reasonFor,codexWindows,agyWindows};
