import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { checkChange, checkChanges } from '../bin/change.mjs';

const cases = [
  ['28,000 -> 11,000 = 154.55%', 'fail', '-60.71%', true],
  ['8 → 17 = -52.94%', 'fail', '112.50%', true],
  ['3.75% -> 4.00% = 0.021%', 'fail', '6.667%', false, '0.25'],
  ['3.75% -> 4.00% = +6.67%', 'pass', '6.67%', false, '0.25'],
  ['3.70% -> 3.40% = -8.11%', 'pass', '-8.11%', false, '-0.3'],
  ['8 -> 17 = 113%', 'pass', '113%'],
  ['8 -> 7 = -12%', 'fail', '-13%'],
  ['3 -> 0 = -100.00%', 'pass', '-100.00%'],
  ['3 -> 0 = 0%', 'fail', '-100%'],
  ['1.0001% -> 1% = 0%', 'pass', '0%', false, '-0.0001'],
  ['1% -> 1.0% = -0.0%', 'pass', '0.0%', false, '0'],
  ['9007199254740993 -> 9007199254740992 = -0.000000000001%', 'fail', '0.000000000000%'],
];
for (const [input, status, expected, reversed = false, points] of cases) {
  const row = checkChange(input);
  assert.equal(row.status, status, input);
  assert.equal(row.expected, expected, input);
  assert.equal(!!row.reversed, reversed, input);
  assert.equal(row.points, points, input);
  assert.equal(checkChange(input.split('=')[0] + '= ' + expected).status, 'pass');
}
for (const input of ['0 -> 1 = 0%', '0.00% -> 0% = 0%'])
  assert.equal(checkChange(input).reason, 'zero-base');
for (const input of ['3% -> 4 = 33%', '4 -> 3% = -25%'])
  assert.equal(checkChange(input).reason, 'change-units');
for (const input of ['1->2 = 100', '1->2 = 100pp', '1->2 = 100% extra', '1->2 = 100% = 100%',
  '1->2 = 100.0000000000000%', '1->2 = ' + '9'.repeat(45) + '%', '1->2 = + 100%',
  '1e2 -> 0 = -100%', '-1 -> 0 = -100%', '1 -> -1 = -200%', '1 -> (1) = 0%',
  '1,00 -> 200 = 100%', '1,,000 -> 2,000 = 100%', '1,0000 -> 2 = 0%', '1 -> 2 = 1,00%',
  '3 -> 4 = 33%\n', '1\n-> 2 = 100%', '1.0000000000000 -> 1 = 0%',
  '1 -> ' + '9'.repeat(31) + ' = 1%', '1 -> 1 = 0%\0', '1 -> 1 = 0% + 50%'])
  assert.equal(checkChange(input).reason, 'change-format', input);

const mixed = checkChanges('\uFEFF成本：8 → 17 = -52.94%\r\n\r\nTax Fees: 28,000 -> 11,000 = -60.71%\nno data');
assert.equal(mixed.status, 'incomplete');
assert.deepEqual(mixed.summary, { total: 3, passed: 1, failed: 1, skipped: 1 });
assert.deepEqual(mixed.results.map(r => [r.line, r.id]), [[1, '成本'], [3, 'Tax Fees'], [4, undefined]]);
assert.equal(checkChanges(' \n').status, 'incomplete');
assert.equal(checkChanges('1 -> 2 = 100%\n'.repeat(100)).status, 'pass');
assert.equal(checkChanges('1 -> 2 = 100%\n'.repeat(101)).status, 'incomplete');
assert.equal(checkChanges(' '.repeat(65536) + '1').reason, 'document-too-large');
assert.equal(checkChanges(Buffer.from([0xff])).reason, 'invalid-utf8');
assert.equal(checkChanges('Claim 25%: 1 -> 2 = 100%').status, 'incomplete');

const path = file => fileURLToPath(new URL('../' + file, import.meta.url));
function run(args, status, input = '') {
  const r = spawnSync(process.execPath, [path('bin/falsify-skill.mjs'), '--change', ...args], { input, encoding: 'utf8' });
  assert.equal(r.status, status, r.stderr || r.stdout);
  return r;
}
assert.match(run(['--help'], 0).stdout, /--change "28,000/);
assert.match(run(['税费：28,000 -> 11,000 = 154.55%'], 1).stdout, /-60.71%.*反向/);
assert.match(run([], 0, '3.75% -> 4.00% = 6.67%').stdout, /0.25 percentage points/);
assert.match(run(['0 -> 10 = 0%'], 2).stdout, /base/);
assert.equal(JSON.parse(run(['--json', '--file', path('docs/finance/draft.txt')], 1).stdout).summary.failed, 3);
assert.equal(JSON.parse(run(['--json', '--file', path('docs/finance/revised.txt')], 0).stdout).summary.passed, 3);
assert.equal(JSON.parse(run(['--json', '--file', path('docs/finance/missing.txt')], 2).stdout).reason, 'document-unreadable');
for (const flags of [['--lean'], ['--check'], ['--scan'], ['--install'], ['--demo'], ['--baseline','x'],
  ['--evidence','x'], ['--pool','x'], ['--require-evidence'], ['--change'], ['--version'], ['--file','x','1->2=100%']]) {
  const r = run(flags, 1);
  assert.equal(r.stdout, '');
  assert.ok(r.stderr);
}
console.log('PASS signed changes, point differences, order hints, strict syntax and CLI');
