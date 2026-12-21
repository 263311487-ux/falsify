#!/usr/bin/env node
// Single-arm development benchmark. Only --dry-run and --help are offline.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { CallError, completion, evaluate, options, parseSuite, summarize } from './adherence.mjs';

const dir = path.dirname(fileURLToPath(import.meta.url));
const read = name => fs.readFileSync(path.join(dir, name), 'utf8');
const hash = input => createHash('sha256').update(input).digest('hex');

async function call(model, system, user, judging) {
  const key = process.env.DEEPSEEK_API_KEY;
  const reasoner = model.includes('reasoner');
  const body = {
    model, stream: false, max_tokens: judging ? (reasoner ? 4000 : 600) : (reasoner ? 8000 : 2400),
    messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
  };
  if (!reasoner) body.temperature = judging ? 0 : 0.3;
  const res = await fetch('https://api.deepseek.com/chat/completions', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(180_000),
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new CallError(`HTTP ${res.status}`);
  return completion(await res.json(), key);
}

async function main(args) {
  if (args.length === 1 && args[0] === '--help') {
    console.log('node evals/run_evals.mjs [--dry-run] [--model NAME] [--judge-model NAME] [--limit 1..28] [--repeat 1|3|5|7|9] [--out NEW.md]');
    console.log('Live runs require Node 18+, DEEPSEEK_API_KEY and may incur charges. Unscored cases exit 2.');
    return;
  }
  const opts = options(args);
  const { model, judge, limit, repeat, dryRun } = opts;
  const skill = read('../SKILL.md'), rubric = read('rubric.md'), cases = read('cases.md');
  const suite = parseSuite(cases, rubric, skill);
  const modes = {};
  for (const item of suite) modes[item.mode] = (modes[item.mode] || 0) + 1;
  console.log(`Validated ${suite.length} cases, skill and rubric. ${JSON.stringify(modes)}`);
  console.log(`Planned calls: ${limit} generations (${model}) + ${limit * repeat} judgments (${judge})`);
  if (dryRun) return console.log('Dry run only. No calls, scores or files.');
  if (Number(process.versions.node.split('.')[0]) < 18 || typeof fetch !== 'function') {
    throw Error('Live runs require Node 18+ with fetch');
  }
  if (!process.env.DEEPSEEK_API_KEY?.trim()) throw Error('DEEPSEEK_API_KEY required');

  const started = new Date().toISOString();
  const out = opts.out || path.join(process.cwd(), 'falsify-runs', `${model}-${started.replace(/[:.]/g, '-')}.md`);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  // Reserve before spending model calls. Journal each completed case as one JSON line.
  const fd = fs.openSync(out, 'wx', 0o600);
  const write = line => fs.writeFileSync(fd, line + '\n', 'utf8');
  const rows = [];
  try {
    console.log(`Report: ${out}`);
    write(`# Protocol adherence · ${started}

${model} evaluated by ${judge}. Planned cases: ${limit}. Judge repeats per case: ${repeat}.
This measures protocol adherence only. A missing final summary indicates an interrupted run.

SHA-256 of skill, rubric and cases respectively

    ${hash(skill)}
    ${hash(rubric)}
    ${hash(cases)}

## Case records
`);
    for (const item of suite.slice(0, limit)) {
      const row = await evaluate(item, opts, { skill, rubric }, call);
      rows.push(row);
      const verdict = row.pass === null ? 'UNSCORED' : row.pass ? 'PASS' : 'FAIL';
      const label = `${row.id}. ${row.title} (${row.mode}) — ${verdict}${row.stage0 ? ' · Stage 0' : ''}`;
      console.log(label);
      write(`### ${label}\n\n    ${JSON.stringify(row)}\n`);
    }
    const { passed, failed, unscored, deferred, mean } = summarize(rows);
    const summary = `Pass ${passed} · Fail ${failed} · Unscored ${unscored} · Stage 0 ${deferred} · Non-deferred Depth mean ${mean}`;
    write(`## Final summary — ${unscored ? 'incomplete' : 'complete'}\n\n${summary}`);
    console.log(summary);
    if (unscored) process.exitCode = 2;
  } finally {
    fs.closeSync(fd);
  }
}

main(process.argv.slice(2)).catch(error => {
  console.error(error.code === 'EEXIST' ? 'Report already exists. Choose a new --out path.' : error.message);
  process.exitCode = 1;
});
