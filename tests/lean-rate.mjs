import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { formalize, verifyRate, renderRate } from '../bin/lean-rate.mjs';

const cases = [
  ['8/800 低于 10/1000', '8/800 < 10/1000', 'refuted'],
  ['8/800 is equal to 10/1000', '8/800 = 10/1000', 'proved'],
  ['11/40 is higher than 12/50', '11/40 > 12/50', 'proved'],
  ['12/50 高于 11/40', '12/50 > 11/40', 'refuted'],
  ['02/06 严格低于 3/9', '2/6 < 3/9', 'refuted'],
  ['3/9 is at least 2/6', '3/9 ≥ 2/6', 'proved'],
  ['0/17 不高于 0/31', '0/17 ≤ 0/31', 'proved'],
  ['81/90 <= 1/10', '81/90 ≤ 1/10', 'refuted'],
  ['0/1>=1/1', '0/1 ≥ 1/1', 'refuted'],
  ['1/3 = 2/7', '1/3 = 2/7', 'refuted'],
  ['9007199254740992/9007199254740993 < 9007199254740993/9007199254740994',
    '9007199254740992/9007199254740993 < 9007199254740993/9007199254740994', 'proved'],
  ['次数更少就意味着发生率更低', 'fewer events imply a lower rate', 'refuted'],
  ['fewer events imply a lower rate', 'fewer events imply a lower rate', 'refuted'],
];
const unknown = [
  '7 < 8/100', '0/0 < 1/20', '7/5 > 4/6', '1/2 < 1/0', '3/10 比 2/10 更好',
  'The patch caused failures to fall from 10/100 to 8/100', '1/3 = 1/3\n#eval 2',
  '1/2 > 1/3 because I said so', '1.5/3 = 1/2', '-1/2 < 1/2', '2/4 = 1/2?',
  '1'.repeat(31) + '/10 < 1/2', 'x'.repeat(257),
];
for (const input of unknown) {
  let called = false;
  const r = verifyRate(input, () => { called = true; });
  assert.equal(called, false);
  assert.equal(r.verdict, 'deferred');
  assert.equal(r.checked, false);
  assert.equal(r.source, undefined);
}

const real = process.argv.includes('--real');
if (real) {
  const v = spawnSync(process.env.FALSIFY_LEAN || 'lean', ['--version'], { encoding: 'utf8', timeout: 15000 });
  assert.equal(v.status, 0, 'Lean 4 required for --real');
  console.log(v.stdout.trim());
  const demo = fileURLToPath(new URL('../docs/ObservedRates.lean', import.meta.url));
  const check = spawnSync(process.env.FALSIFY_LEAN || 'lean', [demo], { encoding: 'utf8', timeout: 30000 });
  assert.equal(check.status, 0, check.stderr || check.stdout);
  assert.equal(check.stdout.match(/does not depend on any axioms/g)?.length, 2);
}

const clean = { status: 0, stdout: "'falsify_checked' does not depend on any axioms\n", stderr: '' };
for (const [input, formula, expected] of cases) {
  const result = verifyRate(input, real ? undefined : (cmd, args, options) => {
    assert.deepEqual(args, ['--stdin']);
    assert.equal(options.shell, false);
    assert.equal(options.input, formalize(input).source);
    assert.doesNotMatch(options.input, /sorry|native_decide|^axiom /m);
    return clean;
  });
  assert.equal(result.formula, formula);
  assert.equal(result.verdict, expected, JSON.stringify(result));
  assert.equal(result.checked, true);
  assert.equal(result.source.includes('¬'), expected === 'refuted');
  assert.ok(renderRate(result).length > 0);
  if (real) console.log(result.verdict, result.formula, result.witness || '', result.audit);
}
const big = formalize(cases[10][0]).crossProducts;
assert.equal(BigInt(big.right) - BigInt(big.left), 1n);
assert.match(formalize(cases[11][0]).source, /¬ \(∀/);
for (const bad of [{ error: { code: 'ENOENT' } }, { error: { code: 'ETIMEDOUT' } },
  { status: 1 }, { status: null, signal: 'SIGTERM' }, { stdout: '' },
  { stdout: "'falsify_checked' depends on axioms: [sorryAx]" }, { stderr: 'warning' }]) {
  for (const input of ['1/2 = 2/4', '1/2 < 2/4']) {
    const r = verifyRate(input, () => ({ ...clean, ...bad }));
    assert.equal(r.verdict, 'deferred');
    assert.equal(r.checked, false);
    assert.ok(!('candidate' in r));
  }
}

const cli = fileURLToPath(new URL('../bin/falsify-skill.mjs', import.meta.url));
const run = (args, input = '', env = process.env) =>
  spawnSync(process.execPath, [cli, ...args], { input, env, encoding: 'utf8', timeout: 20000 });
const missing = run(['--lean', '--json'], '8/800 < 10/1000', { ...process.env, FALSIFY_LEAN: cli + '.missing' });
assert.equal(missing.status, 2);
assert.equal(JSON.parse(missing.stdout).reason, 'lean-unavailable');
assert.equal(run(['--lean', '--install']).status, 1);
assert.equal(run(['--lean', '--demo']).status, 1);
assert.equal(run(['--lean', '0/0 < 1/2']).status, 2);
if (real) {
  const viaCli = run(['--json', '--lean', '1/2 is lower than 2/4']);
  assert.equal(viaCli.status, 0, viaCli.stderr || viaCli.stdout);
  assert.equal(JSON.parse(viaCli.stdout).verdict, 'refuted');
  const invalid = spawnSync(process.env.FALSIFY_LEAN || 'lean', ['--stdin'], {
    input: 'import Init\ntheorem bad : 1 < 1 := by decide\n', encoding: 'utf8', timeout: 15000,
  });
  assert.equal(invalid.status, 1, 'Negative control must fail to compile');
}
console.log('PASS', cases.length, 'rate cases,', unknown.length, 'deferrals, CLI and failure paths.', real ? 'Real Lean.' : 'Simulated process only.');
