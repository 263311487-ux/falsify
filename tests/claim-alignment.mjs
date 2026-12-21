import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { align, verifyStatement, renderStatement } from '../bin/claim-alignment.mjs';

const rows = JSON.parse(readFileSync(new URL('../evals/alignment.json', import.meta.url), 'utf8'));
const real = process.argv.includes('--real');
const accepted = r => ['proved', 'refuted'].includes(r.expected);
const expected = { matched: 0, mismatch: 0, unsupported: 0 };
const mock = () => ({ status: 0, stderr: '', stdout: "'falsify_checked' does not depend on any axioms\n" });
for (const row of rows) {
  const { id, statement, translation } = row;
  const shouldCheck = accepted(row);
  let calls = 0;
  const check = real && shouldCheck ? undefined : (...args) => {
    calls++;
    return mock(...args);
  };
  const r = verifyStatement(statement, translation, check);
  assert.equal(r.checked, shouldCheck, id + ' ' + JSON.stringify(r));
  assert.equal(r.verdict, shouldCheck ? row.expected : 'deferred', id);
  assert.equal(r.statement, statement);
  assert.equal(r.translation, translation);
  assert.ok(renderStatement(r).length);
  if (shouldCheck) {
    assert.equal(r.alignment, 'matched', id);
    if (!real) assert.equal(calls, 1);
    assert.ok(r.audit);
    assert.doesNotMatch(r.source, /failure|success|A:|B:|组/);
  } else {
    assert.equal(r.reason, row.expected, id);
    assert.equal(calls, 0, id);
    assert.equal(r.source, undefined, id);
  }
  expected[r.alignment]++;
}
assert.deepEqual(expected, { matched: 8, mismatch: 11, unsupported: 11 });
const { statement, translation } = rows[0];
const matched = verifyStatement(statement, translation, mock);
assert.equal(matched.formula, '8/800 < 10/1000');
assert.equal(matched.normalized, translation);
assert.equal(verifyStatement(rows[3].statement, rows[3].translation, mock).formula, '11/40 > 12/50');
assert.equal(align(statement, 'failure(B:10/1000) > failure(A:8/800)').alignment, 'matched');
assert.deepEqual(align(statement, rows[13].translation).differences, ['left.total']);
assert.deepEqual(align(statement, rows[8].translation).differences, ['operator']);
assert.deepEqual(align(statement, rows[14].translation).differences, ['left.event']);
for (const bad of ['', 'x'.repeat(1000), translation + '\n#eval 1', 'failure(A:8/800) < failure(B:10/1000) by decide']) {
  assert.equal(align(statement, bad).alignment, 'unsupported');
}
for (const bad of [statement.replace('低于', '未必低于'), statement.replace('低于', '低于或等于'),
  statement.replace('8/800', '8/8000万'), statement.replace('A组失败率低于', 'A组成功率低于'),
  statement.replace('低于B组', '低于A组'), statement.replace('8/800', '9'.repeat(31) + '/800')]) {
  assert.equal(align(bad, translation).alignment, 'unsupported');
}
// Verify the meaning of every relation at equality and on either side of it.
const outcomes = [
  ['低于', 'lower than', '<', [true, false, false]],
  ['不高于', 'at most', '<=', [true, true, false]],
  ['等于', 'equal to', '=', [false, true, false]],
  ['不低于', 'at least', '>=', [false, true, true]],
  ['高于', 'higher than', '>', [false, false, true]],
];
for (const [zh, en, symbol, truth] of outcomes) {
  for (const n of [0, 1, 2]) {
    const expr = 'failure(A:' + n + '/2) ' + symbol + ' failure(B:1/2)';
    const sentences = [
      'B组失败率为1/2，A组失败率为' + n + '/2。A组失败率' + zh + 'B组。',
      'Group A failure rate was ' + n + '/2. Group B failure rate was 1/2. Group A failure rate was ' + en + ' group B.',
    ];
    for (const sentence of sentences) {
      const r = verifyStatement(sentence, expr, mock);
      assert.equal(r.verdict, truth[n] ? 'proved' : 'refuted', sentence);
      for (const [, , other] of outcomes) {
        if (other !== symbol) assert.equal(align(sentence, expr.replace(symbol, other)).alignment, 'mismatch');
      }
    }
  }
}
const missing = verifyStatement(statement, translation, () => ({ error: { code: 'ENOENT' } }));
assert.equal(missing.alignment, 'matched');
assert.equal(missing.checked, false);
assert.equal(missing.verdict, 'deferred');
assert.equal(missing.reason, 'lean-unavailable');

const cli = fileURLToPath(new URL('../bin/falsify-skill.mjs', import.meta.url));
function run(args, input = '') {
  return spawnSync(process.execPath, [cli, ...args], { input, encoding: 'utf8', timeout: 20000 });
}
const blocked = run(['--lean','--against',statement,'--json',rows[8].translation]);
assert.equal(blocked.status, 2);
assert.equal(JSON.parse(blocked.stdout).reason, 'mismatch');
assert.match(run(['--lean','--against',statement,rows[13].translation]).stdout, /分母/);
for (const args of [['--against',statement,translation], ['--lean','--against'],
  ['--lean','--against','--install'], ['--lean','--against',statement,'--against',statement,translation],
  ['--install','--against',statement], ['--lean','--against','',translation]]) {
  assert.equal(run(args).status, 1, JSON.stringify(args));
}
if (real) {
  const r = run(['--json','--against',statement,'--lean'], translation);
  assert.equal(r.status, 0, r.stderr || r.stdout);
  assert.equal(JSON.parse(r.stdout).verdict, 'refuted');
}
console.log('PASS alignment', JSON.stringify(expected), real ? 'Real Lean on matched records.' : 'Simulated Lean only.');
