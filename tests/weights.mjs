import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { verifyRate, renderRate } from '../bin/lean-rate.mjs';

const zh = '搜索渠道旧版转化率为2/10，新版为6/10。推荐渠道旧版转化率为4/10，新版为5/10。广告渠道旧版转化率为6/10，新版为5/10。两版采用相同的渠道占比且每个渠道占比至少为1/10时，新版总体转化率都更高。';
const en = 'Search: old 2/10, new 6/10. Feed: old 4/10, new 5/10. Ads: old 6/10, new 5/10. At every common traffic mix with each channel share at least 1/10, overall conversion was higher in the new version.';
const real = process.argv.includes('--real');
const mock = () => ({ status: 0, stderr: '', stdout: "'falsify_checked' does not depend on any axioms\n" });
let supported = 0;
function check(input, verdict) {
  const r = verifyRate(input, real ? undefined : mock);
  assert.equal(r.checked, true, input + ' ' + r.reason);
  assert.equal(r.verdict, verdict);
  assert.equal(r.weighting, 'all');
  assert.equal(r.floor, r.bounds.floor);
  assert.equal(r.comparison, undefined);
  assert.equal(r.threshold, undefined);
  assert.equal(r.source.includes('¬'), verdict === 'refuted');
  assert.match(r.source, /theorem falsify_checked :[\s\S]+∀ w0 w1[\s\S]+0 < W →/);
  assert.doesNotMatch(r.source, /sorry|native_decide|^axiom |Search|Feed|搜索|推荐/m);
  assert.doesNotMatch(renderRate(r), /undefined|NaN|Infinity/);
  assert.equal(r.counterexample !== undefined, verdict === 'refuted');
  assert.equal(JSON.stringify(r).includes('proofData'), false);
  supported++;
  return r;
}
const basic = check(zh, 'refuted');
assert.deepEqual(basic.counterexample, {
  weights: [{ label: '搜索', value: '1/10' }, { label: '推荐', value: '1/10' }, { label: '广告', value: '4/5' }],
  comparison: { old: '27/50', new: '51/100', trend: 'down' }, change: '-3/100',
});
assert.deepEqual(basic.counterexample, basic.bounds.minimum);
assert.equal(basic.bounds.maximum.change, '8/25');
assert.match(renderRate(basic), /反例 · .*54% → 51%/);
assert.equal(basic.pooled.trend, 'up');
assert.equal(check(en, 'refuted').source, basic.source);
const tie = check(zh.replace('1/10','1/7'), 'refuted');
assert.deepEqual(tie.counterexample.comparison, { old: '18/35', new: '18/35', trend: 'equal' });
assert.equal(tie.bounds.minimum.change, '0/1');
assert.equal(tie.bounds.maximum.change, '2/7');
const strict = check(en.replace('1/10','02/010'), 'proved');
assert.equal(strict.bounds.minimum.change, '1/25');
assert.equal(strict.bounds.maximum.change, '6/25');
assert.equal(strict.floor, '1/5');
const lower = check(en.replace('higher','lower'), 'refuted');
assert.deepEqual(lower.counterexample, lower.bounds.maximum);
const bare = check(en.replace(' with each channel share at least 1/10',''), 'refuted');
assert.equal(bare.floor, '0/1');
assert.equal(bare.bounds.minimum.change, '-1/10');
assert.equal(bare.bounds.maximum.change, '2/5');
assert.deepEqual(check(zh.replace('两版采用相同的渠道占比且每个渠道占比至少为1/10时','无论两版采用哪种相同的渠道占比'), 'refuted').source, bare.source);

// The maximum floor leaves a single feasible mix, even with conflicting trends.
const halves = 'A: old 4/8, new 2/2. B: old 1/2, new 0/8. ' +
  'At every common traffic mix with each channel share at least 1/2, overall conversion was unchanged in the new version.';
const fixed = check(halves, 'proved');
assert.deepEqual(fixed.bounds.minimum, fixed.bounds.maximum);
assert.ok(fixed.sensitivity.differs);
assert.match(renderRate(fixed), /without the floor/);
assert.equal(check(halves.replace('1/2, overall','0/9, overall'), 'refuted').floor, '0/1');
const same = check(zh.replace('1/10','1/3').replace('6/10。推荐','2/10。推荐').replace('更高','不变'), 'proved');
assert.equal(same.bounds.maximum.change, '0/1');
const end = en.slice(en.indexOf('At every'));
const flat = 'ABCD'.split('').map(c => c + ': old 1/3, new 3/9. ').join('');
assert.equal(check(flat + end.replace('higher','unchanged'), 'proved').bounds.minimum.change,'0/1');
const fall = 'ABCDE'.split('').map(c => c + ': old 2/3, new 1/2. ').join('');
assert.equal(check(fall + end.replace('higher','lower'), 'proved').bounds.maximum.change, '-1/6');
const m = 10n**30n - 1n;
const six = Array.from('ABCDEF',(s,i) => s + ': old ' + (m-30n) + '/' + (m-BigInt(i)) +
  ', new ' + (m-13n) + '/' + (m-6n-BigInt(i)) + '. ').join('');
assert.equal(check(six + end.replace('1/10','1/'+m), 'proved').bounds.minimum.comparison.trend, 'up');

// One unit on either side of a 400-digit rational tie must not round into a tie.
const unit = 10n**399n;
const near = step => zh.replace('1/10', (unit+step) + '/' + (7n*unit));
const below = check(near(-1n), 'refuted');
assert.equal(below.counterexample.comparison.trend, 'down');
assert.match(renderRate(below), /51.43% → 51.43% · 下降（显示值经舍入）/);
assert.match(renderRate(tie), /51.43% → 51.43% · 持平/);
assert.equal(check(near(1n), 'proved').bounds.minimum.comparison.trend, 'up');
const invalid = [
  [zh.replace('1/10','1/2'), 'infeasible-floor'], [en.replace('1/10','0/0'), 'invalid-floor'],
  [en.replace('1/10','1/'+'5'.repeat(401)), 'floor-too-long'],
  [zh.replace('1/10','1'.repeat(401)+'/3'), 'floor-too-long'],
  [en.replace('Ads','feed'), 'duplicate-channel'], [en.replace('2/10','12/10'), 'events-exceed-total'],
  [en.replace('2/10','1/0'), 'zero-denominator'], [six + 'G: old 1/2, new 2/2. ' + end],
  [zh.replace('1/10','10%')], [en.replace('1/10','-1/10')], [zh.replace('至少','至多')],
  [en.replace('each channel','Search')], [zh + '所以应上线。'], [en + '\n#check Nat'],
];
for (const [input, reason = 'unsupported-claim'] of invalid) {
  const r = verifyRate(input, () => assert.fail('Invalid input reached Lean'));
  assert.equal(r.verdict, 'deferred');
  assert.equal(r.reason, reason);
  assert.equal(r.source, undefined);
}
for (const failure of [{ error: { code: 'ENOENT' } }, { error: { code: 'ETIMEDOUT' } },
  { status: 1 }, { ...mock(), stderr: 'warning' }, { ...mock(), stdout: 'unverified' }]) {
  const r = verifyRate(zh, () => failure);
  assert.equal(r.verdict, 'deferred');
  for (const key of ['candidate', 'bounds', 'counterexample', 'groups', 'decomposition']) assert.ok(!(key in r));
  assert.match(renderRate(r), /至少占 1\/10/);
  assert.doesNotMatch(renderRate(r), /已证明|已反驳|反例|最小变化/);
}
if (real) {
  const example = fileURLToPath(new URL('../docs/ExampleFloor.lean', import.meta.url));
  const law = spawnSync(process.env.FALSIFY_LEAN || 'lean', [example], { encoding: 'utf8', timeout: 15000 });
  assert.equal(law.status, 0, law.stderr || law.stdout);
  assert.equal(law.stderr, '');
  assert.equal(law.stdout.trim(), basic.audit);
  const cli = fileURLToPath(new URL('../bin/falsify-skill.mjs', import.meta.url));
  const run = input => spawnSync(process.execPath, [cli,'--lean','--json'], { input, encoding: 'utf8', timeout: 20000 });
  assert.equal(run(invalid[0][0]).status, 2);
  const checked = run(zh);
  assert.equal(checked.status, 0);
  assert.deepEqual(JSON.parse(checked.stdout), basic);
  // Reject a wrong normalization, change, trend, universal bound or witness.
  const corrupt = [
    [strict, '(2 : Nat) * 5 = 1 * 10', '(2 : Nat) * 5 = 2 * 10'],
    [basic, '+ (-3) * (10 *', '+ (-2) * (10 *'],
    [basic, '(5100000 : Nat) < 5400000', '(5100000 : Nat) > 5400000'],
    [basic, 'W * 5100000 ≤', 'W * 5100001 ≤'],
    [basic, 'rule 1 1 8 (by decide)', 'rule 8 1 1 (by decide)'],
  ];
  for (const [report, original, changed] of corrupt) {
    assert.ok(report.source.includes(original), original);
    const r = spawnSync(process.env.FALSIFY_LEAN || 'lean', ['--stdin'], {
      input: report.source.replace(original, changed), timeout: 15000, encoding: 'utf8',
    });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stdout, /error/);
  }
}
console.log('PASS', supported, 'weight checks,', invalid.length, 'deferrals.',
  real ? 'Real Lean, all feasible floors for the demo, CLI and five corrupted proofs.' : 'Simulated process only.');
