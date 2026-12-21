import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { verifyRate, renderRate } from '../bin/lean-rate.mjs';

const zh = '搜索渠道旧版转化率为1/4，新版为3/4。推荐渠道旧版转化率为2/4，新版为1/4。假设两版搜索渠道占比均为1/3，新版总体转化率更高。';
const en = 'Search: old 1/4, new 3/4. Feed: old 2/4, new 1/4. At a common Search share of 1/3, overall conversion was higher in the new version.';
const all = '搜索渠道旧版转化率为1/4，新版为3/4。推荐渠道旧版转化率为2/4，新版为1/4。无论两版采用哪种相同的渠道占比，新版总体转化率都更高。';
const allEn = 'Search: old 1/4, new 3/4. Feed: old 2/4, new 1/4. At every common traffic mix, overall conversion was higher in the new version.';
const alwaysUp = '搜索渠道旧版转化率为81/90，新版为10/10。推荐渠道旧版转化率为1/10，新版为18/90。无论两版采用哪种相同的渠道占比，新版总体转化率都更高。';
const scale = 10n ** 399n;
const near = step => en.replace('1/3', (scale + step) + '/' + (3n*scale));
const real = process.argv.includes('--real');
const mock = () => ({ status: 0, stderr: '', stdout: "'falsify_checked' does not depend on any axioms\n" });
let supported = 0;

function check(input, verdict) {
  const r = verifyRate(input, real ? undefined : mock);
  assert.equal(r.checked, true, input + ' ' + r.reason);
  assert.equal(r.verdict, verdict, input);
  assert.match(r.source, /theorem falsify_checked :[\s\S]+∀ x y : Nat/);
  assert.doesNotMatch(r.source, /sorry|native_decide|^axiom |Search|Feed|搜索|推荐/m);
  assert.doesNotMatch(renderRate(r), /undefined|NaN|Infinity/);
  assert.equal(r.source.includes('¬'), verdict === 'refuted');
  supported++;
  return r;
}

const third = check(zh, 'refuted');
assert.deepEqual(third.threshold, { label: '搜索', cut: '1/3', constant: null, below: 'down', at: 'equal', above: 'up' });
assert.deepEqual(third.comparison, { old: '5/12', new: '5/12', trend: 'equal' });
assert.equal(third.pooled.trend, 'up');
assert.equal(third.sensitivity.differs, false);
assert.equal(third.weighting, 'custom');
assert.match(renderRate(third), /假设两版搜索渠道占比均为1\/3/);
assert.match(third.source, /↔ x \* 3 = \(x \+ y\) \* 1/);
const mirror = check(en.replace('Search share of 1/3', 'FEED share of 4/6').replace('higher', 'unchanged'), 'proved');
assert.deepEqual(mirror.comparison, third.comparison);
assert.deepEqual(mirror.share, { label: 'Feed', value: '2/3' });
assert.equal(mirror.threshold.label, 'Search');
assert.equal(mirror.threshold.cut, '1/3');
assert.equal(check(near(-1n), 'refuted').comparison.trend, 'down');
assert.equal(check(near(1n), 'proved').comparison.trend, 'up');
assert.equal(check(en.replace('1/3', '0/1').replace('higher', 'lower'), 'proved').comparison.new, '1/4');
assert.equal(check(en.replace('1/3', '1/1'), 'proved').comparison.new, '3/4');

const failed = check(all, 'refuted');
assert.equal(failed.weighting, 'all');
assert.equal(failed.comparison, undefined);
assert.deepEqual(failed.counterexample, { share: third.share, comparison: third.comparison });
assert.match(failed.source, /¬ \(∀ x y : Nat, 0 < x \+ y →/);
assert.match(renderRate(failed), /反例 · 搜索占比 1\/3/);
const yes = check(alwaysUp, 'proved');
assert.equal(yes.counterexample, undefined);
assert.equal(yes.threshold.constant, 'up');
assert.equal(yes.reversal, true);
assert.equal(yes.pooled.trend, 'down');
assert.equal(check(allEn.replace('higher','unchanged'), 'refuted').counterexample.share.value, '1/2');
const half = check(allEn.replace('3/4','2/4').replace('higher','unchanged'), 'refuted');
assert.equal(half.threshold.cut, '1/2');
assert.equal(half.counterexample.share.value, '1/3');

// Exercise both orientations, both endpoint ties and all three constant outcomes.
const directions = { up: 'higher', down: 'lower', equal: 'unchanged' };
const rate = { up: 2, down: 0, equal: 1 };
for (const first of Object.keys(rate)) for (const second of Object.keys(rate)) {
  const text = 'A: old 1/2, new ' + rate[first] + '/2. B: old 1/2, new ' + rate[second] +
    '/2. At every common traffic mix, overall conversion was ' + directions[first] + ' in the new version.';
  const r = check(text, first === second ? 'proved' : 'refuted');
  const t = r.threshold;
  if (first === second) {
    assert.equal(t.constant, first);
    assert.equal(t.cut, null);
  } else {
    assert.equal(t.cut, first === 'equal' ? '1/1' : second === 'equal' ? '0/1' : '1/2');
    assert.equal(t.below, second === 'equal' ? null : second);
    assert.equal(t.above, first === 'equal' ? null : first);
    assert.notEqual(r.counterexample.comparison.trend, first);
  }
}
const zero = check(allEn.replace('1/4, new 3/4', '1/4, new 2/4').replace('2/4, new 1/4','2/4, new 2/4'), 'refuted');
assert.equal(zero.counterexample.share.value, '0/1');
const one = check(allEn.replace('1/4, new 3/4','1/4, new 1/4').replace('2/4, new 1/4','2/4, new 3/4'), 'refuted');
assert.equal(one.counterexample.share.value, '1/1');
const invalid = [
  zh.replace('假设',''), zh.replace('1/3','1/0'), zh.replace('1/3','4/3'), zh.replace('1/3','-1/3'),
  zh.replace('1/3','33%'), zh.replace('1/3','1/' + '1'.repeat(401)), zh.replace('两版搜索','两版广告'),
  zh.replace('，新版总体','，按旧版渠道占比重算，新版总体'), en.replace('Search share', 'Unknown share'),
  en.replace('At a', 'Ads: old 1/2, new 1/2. At a'), allEn.replace('At every', 'Feed: old 1/2, new 2/3. At every'),
  allEn.replace('every', 'almost every'), all.replace('都更高','可能都更高'), en + ' Because the patch worked.',
];
for (const input of invalid) {
  const r = verifyRate(input, () => assert.fail('Unsupported text reached Lean'));
  assert.equal(r.checked, false);
  assert.equal(r.verdict, 'deferred');
  assert.equal(r.source, undefined);
}
for (const input of [zh, all]) {
  for (const fault of [{ error: { code: 'ENOENT' } }, { status: 1 }, { ...mock(), stderr: 'warning' }]) {
    const r = verifyRate(input, () => fault);
    assert.equal(r.verdict, 'deferred');
    for (const key of ['threshold','counterexample','comparison','decomposition']) assert.ok(!(key in r));
    assert.doesNotMatch(renderRate(r), /undefined|反例|已证明|已反驳/);
  }
}
if (real) {
  const cli = fileURLToPath(new URL('../bin/falsify-skill.mjs', import.meta.url));
  const run = spawnSync(process.execPath, [cli, '--lean', '--json'], { input: all, encoding: 'utf8', timeout: 20000 });
  assert.equal(run.status, 0, run.stderr);
  assert.deepEqual(JSON.parse(run.stdout), failed);
  const corrupt = [
    [third, '↔ x * 3 = (x + y) * 1', '↔ x * 3 = (x + y) * 2'],
    [third, 'after : Rate := (5,12)', 'after : Rate := (6,12)'],
    [failed, 'rule 1 2 (by decide)', 'rule 2 1 (by decide)'],
  ];
  for (const [report, original, changed] of corrupt) {
    assert.ok(report.source.includes(original));
    const r = spawnSync(process.env.FALSIFY_LEAN || 'lean', ['--stdin'], {
      input: report.source.replace(original, changed), timeout: 15000, encoding: 'utf8',
    });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stdout, /error/);
  }
}
console.log('PASS', supported, 'threshold checks,', invalid.length, 'deferrals.',
  real ? 'Real Lean, CLI and three corrupted proofs.' : 'Simulated process only.');
