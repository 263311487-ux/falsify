import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { checkReport } from '../bin/report.mjs';

const cli = fileURLToPath(new URL('../bin/falsify-skill.mjs', import.meta.url));
const real = process.argv.includes('--real');
const missing = { ...process.env, FALSIFY_LEAN: cli + '.missing' };
const mark = input => '<!-- falsify: ' + input + ' -->';

function run(input, flags, code, env = missing) {
  const result = spawnSync(process.execPath, [cli, '--check', ...flags], {
    input, env, encoding: 'utf8', timeout: 40000, windowsHide: true,
  });
  if (result.error) throw result.error;
  assert.equal(result.status, code, result.stderr || result.stdout.slice(0, 800));
  return result.stdout;
}

function check(input, status, lean = false, env = missing) {
  const flags = lean ? ['--lean', '--json'] : ['--json'];
  const code = { pass: 0, fail: 1, incomplete: 2 }[status];
  const report = JSON.parse(run(input, flags, code, env));
  assert.equal(report.engine, lean ? 'lean' : 'exact');
  assert.equal(report.status, status);
  assert.ok(Array.isArray(report.results));
  for (const row of report.results) {
    assert.ok(Number.isInteger(row.line) && row.line > 0);
    assert.equal(typeof row.input, 'string');
    assert.ok(['pass', 'fail', 'skipped'].includes(row.status));
    if (row.status === 'skipped') assert.ok(row.reason);
    if (!lean || row.status === 'skipped') {
      assert.ok(!('proof' in row));
    } else {
      assert.equal(row.proof.checked, true);
      assert.equal(row.proof.verdict, row.status === 'pass' ? 'proved' : 'refuted');
      assert.match(row.proof.source, /#print axioms falsify_checked/);
      assert.doesNotMatch(row.proof.source, /sorry|native_decide|^axiom /m);
    }
  }
  return report;
}

function counts(report, passed, failed, skipped) {
  const total = passed + failed + skipped;
  assert.deepEqual(report.summary, { total, passed, failed, skipped });
  assert.equal(report.results.length, total);
}

const tie = '8/800 < 10/1000';
const wrongProof = checkReport(tie, () => ({ checked: true, formula: tie, verdict: 'proved' }));
assert.equal(wrongProof.status, 'incomplete');
assert.equal(wrongProof.results[0].reason, 'proof-mismatch');
const adjacent = checkReport('\uFEFF<!--FALSIFY : 1/2 = 2/4-->\rTitle\r<!-- falsify: 0/1 ≤ 0/2 -->');
assert.deepEqual(adjacent.results.map(row => [row.line, row.status]), [[1,'pass'],[3,'pass']]);
assert.equal(checkReport('<!-- falsify:' + ' '.repeat(64000)).status, 'incomplete');
const plain = check(tie, 'fail');
counts(plain, 0, 1, 0);
assert.equal(plain.results[0].line, 1);
assert.equal(plain.results[0].input, tie);
assert.equal(plain.results[0].formula, tie);
assert.equal(plain.results[0].actual, '=');
assert.equal(plain.results[0].status, 'fail');
assert.ok(run('11/40 is higher than 12/50', [], 0).trim());

// Two valid 30-digit rates whose exact cross products differ by one.
const m = 10n ** 30n - 1n;
const close = (m - 2n) + '/' + (m - 1n) + ' < ' + (m - 1n) + '/' + m;
const cases = [
  [close, 'pass', '<'],
  ['02/06 严格低于 3/9', 'fail', '='],
  ['0/1 is at most 0/31', 'pass', '='],
  ['11/40 高于 12/50', 'pass', '>'],
  ['1/3>=2/5', 'fail', '<'],
  ['8/800 = 10/1000', 'pass', '='],
];
const markdown = [
  '', '# Weekly report', '8/800 < 10/1000', '```md',
  ...cases.map(([input]) => ' \t' + mark(input) + '\t '),
  '```', '<!-- unrelated -->', '',
].join('\r\n');
const mixed = check(markdown, 'fail');
counts(mixed, 4, 2, 0);
assert.deepEqual(mixed.results.map(r => [r.line, r.input, r.status, r.actual]),
  cases.map(([input, status, actual], i) => [i + 5, input, status, actual]));
assert.equal(mixed.results[1].formula, '2/6 < 3/9');

// Unsupported and malformed lines must stay visible, even next to a failed claim.
const invalid = [
  ...['0/0 = 0/1', '1/1 < 2/1', '0/1 < 1/' + '9'.repeat(31),
    'fewer events imply a lower rate', '次数更少就意味着发生率更低',
    'A: old 1/4, new 3/4. B: old 2/4, new 1/4. Overall conversion was higher in the new version.',
    'failure(A:8/800) < failure(B:10/1000)', 'the patch caused a drop'].map(mark),
  '<!-- falsify 1/2 = 1/2 -->', '<!-- falsify: 1/2 = 1/2', '<!-- falsify: -->',
  'prefix ' + mark(tie), mark(tie) + ' suffix', mark(tie) + ' ' + mark(tie),
];
const incomplete = check([mark(tie), ...invalid, mark(close)].join('\n'), 'incomplete');
counts(incomplete, 1, 1, invalid.length);
assert.deepEqual(incomplete.results.map(r => r.status), ['fail', ...invalid.map(() => 'skipped'), 'pass']);
assert.deepEqual(incomplete.results.map(r => r.line), incomplete.results.map((_, i) => i + 1));

for (const input of ['', 'The conversion rate improved.']) check(input, 'incomplete');

// Both limits are inclusive. Non-ASCII prose counts by UTF-8 bytes.
const hundred = (mark('1/2 = 2/4') + '\n').repeat(100);
const exactLimit = hundred + '报告' + 'x'.repeat(65536 - Buffer.byteLength(hundred + '报告'));
counts(check(exactLimit, 'pass'), 100, 0, 0);
check(exactLimit + 'x', 'incomplete');
check(hundred + mark('1/2 = 2/4'), 'incomplete');

// At the Lean limit, all ten comparisons reach the missing executable.
// Beyond it, rejection must be independent of the local Lean installation.
const ten = (mark(tie) + '\n').repeat(10);
const unavailable = check(ten, 'incomplete', true);
counts(unavailable, 0, 0, 10);
assert.ok(unavailable.results.every(r => r.reason === 'lean-unavailable'));
const overLimit = check(ten + mark(tie), 'incomplete', true);
assert.ok(overLimit.results.every(r => r.reason !== 'lean-unavailable'));

// Point both home variables at a regular file so a regression cannot install a skill.
const isolated = { ...missing, HOME: cli, USERPROFILE: cli };
for (const flags of [['--install'], ['--demo'], ['--lean', '--against', 'Group A']]) {
  run(tie, flags, 1, isolated);
}

if (real) {
  const checked = check([mark(close), mark(tie)].join('\n'), 'fail', true, process.env);
  counts(checked, 1, 1, 0);
  assert.deepEqual(checked.results.map(r => [r.status, r.actual]), [['pass', '<'], ['fail', '=']]);
}
console.log('PASS report checks, Markdown markers, limits, exit codes and missing Lean.' +
  (real ? ' Real Lean proofs checked.' : ''));
