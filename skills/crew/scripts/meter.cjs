'use strict';

const { AsyncLocalStorage } = require('node:async_hooks');
const turns = new AsyncLocalStorage();
const count = n => Number.isSafeInteger(n) && n >= 0;

// Read only provider totals. An optional counter, if supplied, must agree
// with the other totals. In particular cache hits are part of input.
function normalize(id, usage) {
  if (!usage || typeof usage !== 'object' || Array.isArray(usage)) return null;
  const { input_tokens, output_tokens, prompt_tokens, completion_tokens, total_tokens,
    cached_input_tokens, prompt_cache_hit_tokens, prompt_cache_miss_tokens } = usage;
  const viaAgy = id === 'agy' || id === 'claude' || id === 'gpt';
  const input = viaAgy && input_tokens !== undefined ? input_tokens : prompt_tokens;
  const output = viaAgy && output_tokens !== undefined ? output_tokens : completion_tokens;
  if (!count(input) || !count(output) || !count(input + output) ||
      [input_tokens, prompt_tokens].some(n => n !== undefined && n !== input) ||
      [output_tokens, completion_tokens].some(n => n !== undefined && n !== output) ||
      total_tokens !== undefined && total_tokens !== input + output) return null;

  // AGY can report an independent cache read count larger than input on
  // Claude. In that case the hit breakdown is unknown, but its independently
  // consistent input + output = total is still useful. Never add cache twice.
  const cacheRead = viaAgy && count(usage.cache_read_tokens) && usage.cache_read_tokens <= input
    ? usage.cache_read_tokens : undefined;
  const hits = [cached_input_tokens, cacheRead,
    prompt_cache_hit_tokens, usage.prompt_tokens_details?.cached_tokens]
    .filter(n => n !== undefined);
  const cached = hits[0], miss = prompt_cache_miss_tokens;
  if (hits.some(n => !count(n) || n !== cached || n > input) ||
      miss !== undefined && (!count(miss) || miss > input || cached !== undefined && miss !== input - cached)) return null;
  const reasoning = usage.completion_tokens_details?.reasoning_tokens;
  if (reasoning !== undefined && (!count(reasoning) || reasoning > output)) return null;
  return cached === undefined ? { input, output } : { input, output, cached };
}

async function withMeter(id, fn) {
  const turn = { id, seen: false, usage: null };
  const value = await turns.run(turn, fn);
  return { value, usage: turn.usage };
}

// Capture before registering callbacks on streams or an HTTP server. The
// callback may be invoked in another async context. Never retain raw data.
function capture(id) {
  const turn = turns.getStore();
  if (!turn || turn.id !== id) return () => {};
  return usage => {
    const next = normalize(id, usage);
    const prior = turn.usage;
    if (!turn.seen) turn.usage = next;
    else if (!prior || !next || prior.input !== next.input || prior.output !== next.output ||
             prior.cached !== next.cached) turn.usage = null;
    turn.seen = true;
  };
}

module.exports = { withMeter, capture };
