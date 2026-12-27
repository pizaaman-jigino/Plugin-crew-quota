'use strict';

const cp = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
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
  if (Number.isFinite(new Date(date).getTime())) item.reset = new Date(date).toISOString();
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
    const label = /gemini/i.test(id) ? gemini : /claude/i.test(id)
      ? (/gpt/i.test(id) ? 'Claude / GPT' : 'Claude') : /gpt/i.test(id) ? 'GPT' : '额度组 ' + (i + 1);
    for (const [j, b] of group.buckets.entries()) {
      const fraction = quota(b?.remaining_fraction ?? b?.remainingFraction, 1);
      const remaining = fraction === undefined
        ? quota(b?.remaining_percent ?? b?.remainingPercent ?? b?.remaining_percentage)
        : fraction * 100;
      if (remaining === undefined) continue;
      const window = b.window || b.label || b.name || b.id || '';
      const name = /(?:^|[ _-])(?:five|5)[_ -]?h(?:ours?)?(?:$|[ _-])/i.test(window) ? '5 小时'
        : /(?:^|[ _-])(?:weekly|(?:seven|7)[_ -]?d(?:ays?)?)(?:$|[ _-])/i.test(window) ? '7 天' : '额度 ' + (j + 1);
      windows.push(row(label + ' · ' + name, remaining, b.reset_time ?? b.resetTime ?? b.resets_at));
    }
  }
  return windows;
}

function query(tool, start) {
  const rpc = tool === 'codex';
  const args = rpc ? ['app-server', '--listen', 'stdio://'] : ['usage', '--json'];
  const env=cli.environment();
  const fail = (reason = '额度查询失败，请检查登录状态或稍后再试') => ({ windows: [], reason });
  return new Promise(resolve => {
    let child;
    try {
      child = start(tool, args, { env, shell: false, windowsHide: true, stdio: [rpc ? 'pipe' : 'ignore', 'pipe', 'ignore'] });
    } catch { return resolve(fail()); }
    if (!child) return resolve(fail('未找到已安装的命令行工具'));
    let buffer = '', bytes = 0, done = false, next = 1;
    const timer = setTimeout(() => finish(fail('额度查询超时，请稍后再试')), 15000);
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
      resolve(result);
    }
    function complete(windows) {
      finish(windows.length ? { windows, asOf: new Date().toISOString() } : fail('未返回可用的订阅额度'));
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
    child.on('error', () => finish(fail()));
    child.stdin?.on('error', () => finish(fail()));
    child.stdout.on('error', () => finish(fail()));
    child.stdout.setEncoding('utf8').on('data', chunk => {
      if (done) return;
      bytes += Buffer.byteLength(chunk);
      if (bytes > 1024 * 1024) return finish(fail('额度响应过大'));
      buffer += chunk;
      if (!rpc) return;
      const lines = buffer.split('\n');
      buffer = lines.pop();
      try { for (const line of lines) read(line); } catch { finish(fail()); }
    });
    child.once('close', code => {
      if (done) return;
      if (code !== 0) return finish(fail());
      try {
        if (!rpc) return complete(agyWindows(JSON.parse(buffer)));
        read(buffer);
      } catch { /* Never echo CLI output. */ }
      finish(fail());
    });
    if (rpc) {
      try { send({ id: 1, method: 'initialize', params: { clientInfo: { name: 'plugin_crew_quota', version: '1.0.1' } } }); }
      catch { finish(fail()); }
    }
  });
}

async function codex(start = launch) { return query('codex', start); }
async function agy(start = launch) { return query('agy', start); }
module.exports = { codex, agy };
