import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { verifyRate, renderRate } from '../bin/lean-rate.mjs';

const actual = '搜索渠道旧版转化率为81/90，新版为10/10。推荐渠道旧版转化率为1/10，新版为18/90。新版总体转化率更高。';
const old = '搜索渠道旧版转化率为81/90，新版为10/10。推荐渠道旧版转化率为1/10，新版为18/90。按旧版渠道占比重算，新版总体转化率更高。';
const current = 'Search: old 81/90, new 10/10. Feed: old 1/10, new 18/90. At new traffic shares, overall conversion was higher in the new version.';
const sensitive = '搜索渠道旧版转化率为4/8，新版为2/2。推荐渠道旧版转化率为1/2，新版为0/8。新版总体转化率更高。';
const sensitiveEn = 'Search: old 4/8, new 2/2. Feed: old 1/2, new 0/8. Overall conversion was higher in the new version.';
const atOld = sensitive.replace('新版总体', '按旧版渠道占比重算，新版总体');
const atNew = sensitiveEn.replace('Overall', 'At new traffic shares, overall');
const tie = 'A: old 1/2, new 3/3. B: old 1/2, new 0/1. At old traffic shares, overall conversion was unchanged in the new version.';
const zeroMix = 'A: old 3/4, new 1/4. B: old 1/4, new 6/8. At old traffic shares, overall conversion was lower in the new version.';
const unchanged = 'A: old 1/4, new 2/8. B: old 3/4, new 3/4. At new traffic shares, overall conversion was unchanged in the new version.';
const m = 10n**30n - 1n;
const large = [...'ABCDEF'].map((label,i) => {
  const a = m - 10n*BigInt(i);
  return label + ': old ' + (a-2n) + '/' + (a-1n) + ', new ' + (a-1n) + '/' + a + '. ';
}).join('') + 'At old traffic shares, overall conversion was higher in the new version.';
const cases = [
  [actual, 'actual', 'down', 'refuted'], [old, 'old', 'up', 'proved'], [current, 'new', 'up', 'proved'],
  [old.replace('更高', '更低'), 'old', 'up', 'refuted'],
  [atOld, 'old', 'up', 'proved'], [atNew, 'new', 'down', 'refuted'],
  [atNew.replace('higher', 'lower'), 'new', 'down', 'proved'],
  [tie, 'old', 'equal', 'proved'], [tie.replace('unchanged', 'higher'), 'old', 'equal', 'refuted'],
  [unchanged, 'new', 'equal', 'proved'], [large, 'old', 'up', 'proved'],
  [zeroMix, 'old', 'equal', 'refuted'],
];
const real = process.argv.includes('--real');
const mock = () => ({ status: 0, stderr: '', stdout: "'falsify_checked' does not depend on any axioms\n" });
const results = cases.map(([input, weighting, trend, verdict]) => {
  const r = verifyRate(input, real ? undefined : mock);
  assert.equal(r.checked, true, input + ' ' + r.reason);
  assert.equal(r.weighting, weighting);
  assert.equal(r.comparison.trend, trend);
  assert.equal(r.verdict, verdict);
  assert.equal(r.source.includes('¬'), verdict === 'refuted');
  assert.doesNotMatch(r.source, /sorry|native_decide|^axiom |Search|Feed|搜索|推荐/m);
  assert.match(r.source, /same total \(add within mix\)/);
  assert.doesNotMatch(renderRate(r), /undefined|NaN|Infinity/);
  return r;
});
const [pooled, oldWeights, newWeights, , good, bad, , tied, , flat, tiny, sensitiveTie] = results;
assert.deepEqual(pooled.decomposition, {
  newAtOldShares: '23/25', oldAtNewShares: '9/50', within: '1/10', mix: '-16/25', total: '-27/50',
});
for (const r of [oldWeights, newWeights]) {
  assert.deepEqual(r.decomposition, pooled.decomposition);
  assert.equal(r.reversal, true);
  assert.equal(r.sensitivity.differs, false);
  assert.equal(r.pooled.trend, 'down');
}
assert.equal(oldWeights.formula, '23/25 > 82/100');
assert.equal(newWeights.formula, '28/100 > 9/50');
assert.match(renderRate(oldWeights), /渠道内 \+10  流量结构 −64  合计 −54/);
assert.match(renderRate(newWeights), /New rates at old shares 92%/);
assert.deepEqual(good.sensitivity, { atOldShares: 'up', atNewShares: 'down', differs: true });
assert.deepEqual(good.sensitivity, bad.sensitivity);
assert.equal(good.decomposition.within, '0/1');
assert.equal(good.decomposition.mix, '-3/10');
assert.match(renderRate(good), /趋势随参照占比而变/);
assert.match(renderRate(bad), /reference mix matters/);
assert.match(bad.source, /¬ \(newRate\.1 \* oldAtNew\.2 > oldAtNew\.1 \* newRate\.2\)/);
assert.deepEqual(tied.sensitivity, { atOldShares: 'equal', atNewShares: 'up', differs: true });
assert.equal(flat.decomposition.within, '0/1');
assert.equal(flat.decomposition.total, '-1/12');
assert.equal(flat.sensitivity.differs, false);
assert.equal(sensitiveTie.decomposition.mix, '0/1');
assert.deepEqual(sensitiveTie.sensitivity, { atOldShares: 'equal', atNewShares: 'up', differs: true });
assert.equal(tiny.decomposition.within.startsWith('0/'), false);
assert.match(renderRate(tiny), /Within channels \(0, 0\.01\)/);

const invalid = [
  old.replace('旧版渠道占比', '平均渠道占比'), old.replace('旧版渠道占比', '旧版或新版渠道占比'),
  old.replace('按旧版', '不按旧版'), old + '所以是改版的功劳。', current.replace('new traffic', 'arbitrary traffic'),
  current.replace('At new', 'At old traffic shares, at new'), current + ' This was caused by the release.',
  current.replace('1/10', '0/0'), current.replace('Feed:', 'Search:'),
];
for (const text of invalid) {
  const r = verifyRate(text, () => assert.fail('Unsupported input reached Lean'));
  assert.equal(r.verdict, 'deferred');
  assert.equal(r.source, undefined);
}
for (const failure of [{ error: { code: 'ENOENT' } }, { status: 1 }, { ...mock(), stderr: 'warning' }]) {
  const r = verifyRate(atOld, () => failure);
  assert.equal(r.verdict, 'deferred');
  assert.equal(r.weighting, 'old');
  assert.doesNotMatch(renderRate(r), /undefined|实际变化分解|趋势随参照占比而变/);
  for (const key of ['decomposition','sensitivity','comparison','pooled']) assert.ok(!(key in r));
}

if (real) {
  const lean = process.env.FALSIFY_LEAN || 'lean';
  const file = fileURLToPath(new URL('../docs/RateDecomposition.lean', import.meta.url));
  const law = spawnSync(lean, [file], { encoding: 'utf8', timeout: 60000 });
  assert.equal(law.status, 0, law.stderr || law.stdout);
  assert.equal(law.stderr, '');
  const lines = law.stdout.trim().split(/\r?\n/);
  assert.ok(lines.every(s => s.endsWith('does not depend on any axioms')), law.stdout);
  for (const name of ['decomposition','reversal','channel'])
    assert.ok(lines.includes("'RateDecomposition." + name + "' does not depend on any axioms"));
  // Even offsetting errors that preserve the total must fail, as must a wrong reference mix.
  const corrupt = [
    pooled.source.replace('within : Rate := (1,10)', 'within : Rate := (11,100)')
      .replace('mix : Rate := (-16,25)', 'mix : Rate := (-65,100)'),
    pooled.source.replace('newAtOld : Rate := (23,25)', 'newAtOld : Rate := (22,25)'),
    good.source.replace('newAtOld.1 * oldRate.2 > oldRate.1 * newAtOld.2',
      'newRate.1 * oldAtNew.2 > oldAtNew.1 * newRate.2'),
  ];
  for (const input of corrupt) {
    const result = spawnSync(lean, ['--stdin'], { input, encoding: 'utf8', timeout: 15000 });
    assert.equal(result.status, 1, result.stderr || 'Incorrect certificate accepted');
    assert.match(result.stdout, /error/);
  }
}
console.log('PASS', cases.length, 'decomposition checks,', invalid.length, 'deferrals.',
  real ? 'Real Lean, three identities and three corrupted certificates.' : 'Simulated process only.');
