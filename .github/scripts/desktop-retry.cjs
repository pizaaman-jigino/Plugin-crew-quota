'use strict';

// Only read metadata. Never follow job-provided URLs, execute source branches,
// or infer a queue timeout from a long wait, a cancellation, or a capacity notice.
const platforms = ['windows-2025', 'macos-15', 'macos-15-intel'];
const unavailable = /^The job was not acquired by (?:a )?runner of type hosted even after multiple attempts\.?$/i;
const validId = value => /^[1-9]\d*$/.test(String(value)) && Number.isSafeInteger(Number(value));
const skip = reason => ({target: '', names: [], reason});

function unassigned(job) {
  return ['cancelled', 'failure', 'timed_out'].includes(job.conclusion) &&
    [0, null].includes(job.runner_id) && ['', null].includes(job.runner_name) &&
    Array.isArray(job.steps) && job.steps.length === 0;
}

async function inspect(repository, id, get) {
  if (!validId(id)) throw Error('Invalid run ID');
  const run = await get(`actions/runs/${id}`);
  if (run.id !== Number(id) || run.path !== '.github/workflows/verify.yml' ||
      run.event !== 'workflow_dispatch' || run.repository?.full_name !== repository ||
      run.head_repository?.full_name !== repository)
    return skip('Not this repository’s desktop verification');
  if (run.run_attempt !== 1 || run.status !== 'completed' ||
      !['failure', 'timed_out'].includes(run.conclusion))
    return skip('Not a failed first attempt');

  const {jobs, total_count} = await get(`actions/runs/${id}/attempts/1/jobs`);
  // The three independent matrix jobs have no downstream jobs. Fail closed
  // if the list is incomplete, or if the workflow changes shape.
  if (!Array.isArray(jobs) || jobs.length !== platforms.length || total_count !== jobs.length ||
      new Set(jobs.map(j => j.id)).size !== jobs.length ||
      !platforms.every(os => jobs.some(j => j.name === `Verify on ${os}`)) ||
      jobs.some(j => !validId(j.id) || j.run_id !== run.id || j.run_attempt !== 1 ||
        j.head_sha !== run.head_sha || j.status !== 'completed'))
    return skip('Unexpected or incomplete job list');

  const pending = jobs.filter(j => j.conclusion !== 'success');
  const retry = [];
  for (const job of pending.filter(unassigned)) {
    const check = job.check_run_url?.match(/\/check-runs\/([1-9]\d*)$/)?.[1];
    if (!validId(check)) continue;
    const annotations = await get(`check-runs/${check}/annotations?per_page=100`);
    if (!Array.isArray(annotations) || annotations.length >= 100) continue;
    const errors = annotations.filter(a => a.annotation_level === 'failure');
    if (errors.length === 1 && errors[0].path === '.github' &&
        unavailable.test(errors[0].message?.trim())) retry.push(job);
  }
  if (!retry.length) return skip('No confirmed hosted runner allocation failure');
  // The API supports a single job or all unsuccessful jobs, not an arbitrary subset.
  if (retry.length > 1 && retry.length !== pending.length)
    return skip('Mixed failures, review individually');
  return {
    target: retry.length === 1 ? String(retry[0].id) : 'failed',
    names: retry.map(j => j.name),
    reason: 'Hosted runner was never assigned'
  };
}

async function main() {
  const {GITHUB_REPOSITORY: repo, SOURCE_RUN: id, GITHUB_OUTPUT, GITHUB_STEP_SUMMARY} = process.env;
  const {execFileSync} = require('node:child_process');
  const {appendFileSync} = require('node:fs');
  const get = endpoint => JSON.parse(execFileSync('gh', ['api', `repos/${repo}/${endpoint}`], {encoding: 'utf8'}));
  const result = await inspect(repo, id, get);
  const title = process.env.GITHUB_EVENT_NAME === 'workflow_dispatch' ?
    '仅预览，不会重跑 · Dry run only' : '排队检查 · Runner check';
  const note = `### ${title}\n\nRun ${id} · ${result.reason}\n\n${result.names.join(', ') || '无需重试 · No retry'}\n`;
  console.log(note);
  appendFileSync(GITHUB_STEP_SUMMARY, note);
  appendFileSync(GITHUB_OUTPUT, `target=${result.target}\n`);
}

module.exports = {inspect};
if (require.main === module) main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
