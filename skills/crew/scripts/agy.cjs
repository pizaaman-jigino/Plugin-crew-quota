'use strict';

const cp = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { capture } = require('./meter.cjs');

const cli=require('./availability.cjs');
const installed=()=>cli.installed('agy');
const available=()=>!!installed();
const environment=()=>cli.environment();
const settings = {
  toolPermission: 'strict', allowNonWorkspaceAccess: false, useG1Credits: false,
  permissions: { deny: ['command', 'unsandboxed', 'read_file', 'write_file', 'read_url',
    'execute_url', 'mcp'].map(name => name + '(*)') }
};
// Map a trusted tier to a fixed CLI argument. Never splice a task or raw model name into argv.
function modelFor(effort = 'standard',shortText=false) {
  if(shortText&&effort==='standard')return 'gemini-4-neon-low';
  switch (effort) {
    case 'standard': return 'gemini-4-neon-medium';
    case 'high': return 'gemini-4-neon-high';
    case 'deep': return 'gemini-4-carbon-high';
    default: throw new Error('AGY 任务档位无效');
  }
}

function claudeModelFor(effort = 'standard') {
  switch (effort) {
    case 'standard': return 'claude-sonnet-5-5-medium';
    case 'high': return 'claude-sonnet-5-5-high';
    case 'deep': return 'claude-opus-5-5-high';
    default: throw new Error('Claude 任务档位无效');
  }
}

function run(file, cwd, prompt, signal, model, id, onActivity, agent, onDiagnostics, beforeSend) {
  const trace=require('./agy-measure.cjs').tracker(model,agent,prompt,onDiagnostics);
  const record = capture(id);
  const args = [...(agent?['--agent',agent]:[]),'--no-server', '--mode', 'plan', '--model', model,
    '--sandbox', '--disable-slash-commands', '--settings', JSON.stringify(settings),
    '--input-format', 'stream-json', '--output-format', 'stream-json'];
  return new Promise((resolve, reject) => {
    const child = cp.spawn(file, args, {
      cwd, env: environment(), shell: false, windowsHide: true, stdio: ['pipe', 'pipe', 'ignore']
    });
    let size = 0, tail = '', answer, done = false;
    // Bound startup only. There is no timer on a submitted generation.
    const startup=setTimeout(()=>finish(false,'AGY_HANDSHAKE'),45000);
    startup.unref?.();
    function kill() {
      if (child.pid && child.exitCode == null) {
        try { child.kill('SIGKILL'); } catch { /* No other process is targeted. */ }
      }
    }
    function onExit() {
      fail();
      try { fs.rmdirSync(cwd); } catch { /* The process may still hold the directory open. */ }
    }
    function finish(ok, code='AGY_IO') {
      if (done) return;
      done = true;
      clearTimeout(startup);
      trace.finish();
      signal.removeEventListener('abort', fail);
      process.off('exit', onExit);
      if (ok && answer && !signal.aborted) return resolve(answer);
      kill();
      child.stdin.destroy();
      child.stdout.destroy();
      reject(Object.assign(Error('AGY'), { code }));
    }
    function fail() { finish(false); }
    function read(line) {
      if (!line.trim()) return;
      const event = JSON.parse(line);
      const step = event.step_update;
      if(event.event==='init'){
        try{
          trace.init(event);
          clearTimeout(startup);
          signal.throwIfAborted();beforeSend?.();signal.throwIfAborted();
          trace.markSent();
          child.stdin.end(JSON.stringify({event:'user',message:{content:prompt}})+'\n');
        }catch(e){return finish(false,e.code==='AGY_SELECTION'||e.code==='AGY_PERMISSION'?e.code:'AGY_HANDSHAKE')}
        return;
      }
      // An unexpected terminal event is still metered, even if we reject the reply.
      if(event.event==='result')record(event.result?.usage);
      try{trace.checkTurn(event)}catch(e){return finish(false,e.code||'AGY_FORMAT')}
      if (!event.event) return finish(false, 'AGY_FORMAT');
      if (/tool|permission/i.test(event.event) || step?.tool_name || /tool/i.test(step?.step_type))
        return finish(false, 'AGY_TOOL');
      if (/error/i.test(event.event) || step?.state === 'ERROR') return finish(false, 'AGY_RESULT');
      if (event.event !== 'result') {
        // Only notify the waiter. Never expose or persist a partial stream.
        if (event.event === 'step_update' && step) onActivity?.();
        return;
      }
      const result = event.result;
      if(result)trace.report(result);
      if (answer) return finish(false, 'AGY_FORMAT');
      if (result?.status !== 'SUCCESS') return finish(false, 'AGY_RESULT');
      if (typeof result.response !== 'string' || !result.response.trim()) return finish(false, 'AGY_EMPTY');
      answer = result.response.trim();
    }
    process.once('exit', onExit);
    signal.addEventListener('abort', fail, { once: true });
    child.on('error', fail);
    child.stdin.on('error', fail);
    child.stdout.on('error', fail);
    child.stdout.setEncoding('utf8').on('data', chunk => {
      if (done) return;
      size += Buffer.byteLength(chunk);
      if (size > 4 * 1024 * 1024) return finish(false, 'AGY_FORMAT');
      const lines = (tail + chunk).split('\n');
      tail = lines.pop();
      try { for (const line of lines) { read(line); if (done) break; } }
      catch { finish(false, 'AGY_FORMAT'); }
    });
    child.once('close', code => {
      if (done) return;
      try { read(tail); finish(code === 0, code === 0 ? 'AGY_EMPTY' : 'AGY_EXIT'); }
      catch { finish(false, 'AGY_FORMAT'); }
    });
    if (signal.aborted) return fail();
  });
}

async function askVia(id, prompt, { signal, timeoutMs, effort = 'standard', onActivity, shortText=false, creative=false, onDiagnostics, beforeSend } = {}) {
  require('./host.cjs').guard(id);
  const model = id === 'claude' ? claudeModelFor(effort) : modelFor(effort,shortText);
  if (typeof prompt !== 'string' || !prompt.trim()) throw new Error('AGY 需要文字问题');
  if (timeoutMs !== undefined && (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 2147483647))
    throw new Error('AGY 超时时间无效');
  let cwd, timer, file, agent;
  if((shortText||creative)&&(id!=='agy'||effort!=='standard'||shortText&&creative))throw Error('Invalid AGY profile');
  try { file = installed(); } catch { /* No paths in errors. */ }
  if (!file) throw new Error('未找到本机 AGY 程序');
  try {
    // No model deadline in crew. Only a trusted caller can opt into one.
    if (timeoutMs !== undefined) timer = AbortSignal.timeout(timeoutMs);
    const stop = timer && signal ? AbortSignal.any([timer, signal]) : signal ?? timer ?? new AbortController().signal;
    stop.throwIfAborted();
    const parent = fs.realpathSync.native(os.tmpdir());
    if (!path.isAbsolute(parent)||parent.startsWith('\\\\')) throw new Error();
    cwd = fs.mkdtempSync(path.join(parent, 'crew-agy-'));
    if(shortText||creative)agent=require('./brief-mode.cjs').stage(cwd,creative?'creative':'short-text');
    return await run(file, cwd, prompt, stop, model, id, onActivity, agent?.name, onDiagnostics, beforeSend);
  } catch (error) {
    if (signal?.aborted) throw new Error('AGY 已取消');
    if (timer?.aborted) throw Object.assign(new Error('AGY 等待超时'), {code:'AGY_TIMEOUT'});
    const code=['AGY_SELECTION','AGY_PERMISSION','AGY_HANDSHAKE','AGY_IO','AGY_FORMAT','AGY_TOOL','AGY_RESULT','AGY_EMPTY','AGY_EXIT'].includes(error?.code)
      ? error.code : 'AGY_IO';
    throw Object.assign(new Error('AGY 未返回有效答复，请检查登录、版本或额度'), {code});
  } finally {
    // Never recursively remove anything the CLI or another process left behind.
    agent?.clean();
    if (cwd) {
      for (const delay of [0, 50, 150, 300]) {
        if (delay) await new Promise(resolve => setTimeout(resolve, delay));
        try { fs.rmdirSync(cwd); break; }
        catch (error) { if (!['EBUSY', 'EPERM', 'EACCES'].includes(error.code)) break; }
      }
    }
  }
}

// A role can only be selected by the trusted roster, never via the task JSON.
const ask = (prompt, opts) => askVia('agy', prompt, opts);
const askClaude = (prompt, opts) => askVia('claude', prompt, opts);
module.exports = { ask, askClaude, available, modelFor, claudeModelFor };
