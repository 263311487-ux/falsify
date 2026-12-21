// Public development set. Distinguish arithmetic, unsupported inputs and execution failures.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { verifyRate } from '../bin/lean-rate.mjs';

const { inputs, expected, unaided } = JSON.parse(
  readFileSync(new URL('./rate-cases.json', import.meta.url), 'utf8'));
assert.equal(inputs.length, 12);
assert.equal(expected.length, inputs.length);
assert.equal(unaided.length, inputs.length);
const started = performance.now();
const rows = inputs.map((input, i) => {
  const r = verifyRate(input);
  const label = r.checked ? (r.verdict === 'proved' ? 'T' : 'F') :
    ['unsupported-claim', 'zero-denominator', 'events-exceed-total'].includes(r.reason) ? 'U' : 'ERROR';
  return { input, expected: expected[i], unaided: unaided[i], label, checked: r.checked, reason: r.reason };
});
const elapsedMs = Math.round(performance.now() - started);
const gained = rows.filter(r => r.unaided !== r.expected && r.label === r.expected).length;
const lost = rows.filter(r => r.unaided === r.expected && r.label !== r.expected && r.label !== 'ERROR').length;
const errors = rows.filter(r => r.label === 'ERROR').length;
const checked = rows.filter(r => r.checked).length;
console.table(rows);
console.log('Rate benchmark', JSON.stringify({ scheduled: rows.length, checked, gained, lost, errors, elapsedMs }));
assert.equal(errors, 0);
assert.equal(checked, 9);
assert.deepEqual(rows.map(r => r.label), expected);
