// Retrospective check of the known limit in docs/scan.md. All measurements
// come from the same local CLI, separate from the prediction calculations.
import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { challenge, explore } from '../bin/explore.mjs';

const cli = fileURLToPath(new URL('../bin/falsify-skill.mjs', import.meta.url));
const plan = JSON.parse(readFileSync(new URL('../docs/explore/limit.json', import.meta.url), 'utf8'));
const limit = 65536;
const tooLarge = 'document-too-large';
const inputs = {
  'ascii-limit': ['A', limit],
  'ascii-over': ['A', limit + 1],
  emoji: ['😀', limit + 3],
  cjk: ['中', limit + 1]
};
const rate = '1/2 = 50%';
function report(heading, bytes) {
  const end = '\n' + rate;
  return heading + ' '.repeat(bytes - Buffer.byteLength(heading + end)) + end;
}
function lengths(text) {
  return { bytes: Buffer.byteLength(text), units: text.length, points: [...text].length };
}

// Check the declared contrasts against the generated inputs before observing
// the CLI. The challenge is a synthetic audit, never a source of observations.
assert.deepEqual(plan.observations, []);
for (const test of plan.tests) {
  const sizes = lengths(report(...inputs[test.id]));
  for (const { id } of plan.hypotheses)
    assert.deepEqual(test.predictions[id], [sizes[id] > limit ? tooLarge : 'pass'], test.id);
}
const audit = challenge(plan);
assert.deepEqual(audit.failures, []);
assert.ok(audit.pairs.every(pair => pair.separating.length > 0));

function scan(input) {
  const run = spawnSync(process.execPath, [cli, '--scan', '--json'], {
    input, encoding: 'utf8', timeout: 15000, windowsHide: true
  });
  if (run.error) throw run.error;
  const body = JSON.parse(run.stdout);
  let value = 'other';
  if (body.mode === 'scan' && run.status === 0 && body.status === 'pass' &&
      body.summary?.passed === 1 && body.results?.[0]?.input === rate) value = 'pass';
  if (body.mode === 'scan' && run.status === 2 && body.status === 'incomplete' &&
      body.reason === tooLarge) value = tooLarge;
  return { ...lengths(input), exit: run.status, status: body.status, reason: body.reason, value };
}

// Each control gets its own process and differs only in the number of spaces.
function measure(heading, bytes) {
  const control = scan(report(heading, limit - 1));
  const probe = scan(report(heading, bytes));
  return { heading, control, probe };
}
const observations = [];
const evaluate = () => explore({ ...plan, observations });
function observe(test) {
  const pair = measure(...inputs[test]);
  const control = pair.control.value === 'pass' ? 'pass' : 'fail';
  observations.push({ test, control, value: pair.probe.value });
  return { test, ...pair };
}
const starting = ['ascii-limit', 'ascii-over'].map(observe);
const initial = evaluate();
const steps = [];
let result = initial;
while (result.next) {
  const measurement = observe(result.next);
  result = evaluate();
  steps.push({ ...measurement, result });
}

// Keep this different heading out of the ranking and the fit.
const retest = [limit, limit + 1].map(bytes => measure('é🌊', bytes));
const scope = 'Retrospective check of a documented limit on one local CLI. No sealed trial or independent field evidence.';
if (process.argv.includes('--json')) {
  console.log(JSON.stringify({ scope, plan, audit, starting, initial, steps, observations, result, retest }, null, 2));
}

assert.deepEqual(starting.map(row => row.probe.value), ['pass', tooLarge]);
assert.deepEqual(initial.remaining, ['bytes', 'units', 'points']);
assert.deepEqual(steps.map(row => row.test), ['emoji', 'cjk']);
assert.deepEqual(steps[0].result.remaining, ['bytes', 'units']);
assert.equal(result.status, 'narrowed');
assert.deepEqual(result.remaining, ['bytes']);
assert.deepEqual(result.dependencies, ['scan']);
assert.ok([...starting, ...steps, ...retest].every(row => row.control.value === 'pass'));
assert.deepEqual(retest.map(row => row.probe.value), ['pass', tooLarge]);
if (!process.argv.includes('--json')) {
  console.log('PASS ASCII left all three models open. Emoji then Han text left UTF-8 bytes. New heading passed at 65536 and failed at 65537 bytes.');
  console.log(scope);
}
