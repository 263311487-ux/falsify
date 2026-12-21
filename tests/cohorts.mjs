import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { analyzeCohorts } from '../bin/cohorts.mjs';
import { verifyRate, renderRate } from '../bin/lean-rate.mjs';

const zh = '搜索渠道旧版转化率为81/90，新版为10/10。推荐渠道旧版转化率为1/10，新版为18/90。新版总体转化率更高。';
const en = 'Search: old 81/90, new 10/10. Feed: old 1/10, new 18/90. Overall conversion was higher in the new version.';
const general = '每个渠道的转化率都提高了，总体转化率就一定提高。';
const fixed = '两个渠道的流量占比不变时，各渠道转化率都提高，总体转化率就一定提高。';
const tie = '甲渠道旧版转化率为2/3，新版为1/1。乙渠道旧版转化率为0/1，新版为1/3。新版总体转化率不变。';
const doubled = 'A: old 5/10, new 11/20. B: old 1/5, new 4/10. Overall conversion was higher in the new version.';
const reverse = 'A: old 10/10, new 81/90. B: old 18/90, new 1/10. Overall conversion was higher in the new version.';
const third = zh.replace('新版总体', '广告渠道旧版转化率为1/2，新版为2/2。新版总体');
const m = 10n ** 30n - 1n;
const huge = ['A','B','C','D','E','F'].map(label =>
  label + ': old ' + (m-2n) + '/' + (m-1n) + ', new ' + (m-1n) + '/' + m + '. '
).join('') + 'Overall conversion was unchanged in the new version.';
const real = process.argv.includes('--real');
const mock = (cmd, args, options) => {
  assert.deepEqual(args, ['--stdin']);
  assert.equal(options.shell, false);
  assert.match(options.input, /^import Init/);
  return { status: 0, stderr: '', stdout: "'falsify_checked' does not depend on any axioms\n" };
};
const check = input => {
  const r = verifyRate(input, real ? undefined : mock);
  assert.equal(r.checked, true, JSON.stringify(r));
  assert.match(r.audit, /does not depend on any axioms/);
  assert.doesNotMatch(r.source, /sorry|native_decide|^axiom |Search|Feed|搜索|推荐/m);
  assert.ok(renderRate(r).length);
  return r;
};

const cases = [
  [zh, 'refuted', true, 'down'],
  [en.replace('higher', 'lower'), 'proved', true, 'down'],
  [tie, 'proved', false, 'equal'],
  [tie.replace('不变', '更高'), 'refuted', false, 'equal'],
  [doubled, 'proved', false, 'up'],
  [reverse, 'proved', true, 'up'],
  [third, 'refuted', true, 'down'],
  [zh.replace('18/90', '9/90'), 'refuted', false, 'down'],
  [zh.replace('18/90', '0/90'), 'refuted', false, 'down'],
  [huge, 'refuted', false, 'up'],
];
const results = cases.map(([input, verdict, reversal, trend]) => {
  const r = check(input);
  assert.equal(r.verdict, verdict);
  assert.equal(r.reversal, reversal);
  assert.equal(r.pooled.trend, trend);
  assert.equal(r.source.includes('¬'), verdict === 'refuted');
  assert.equal(r.kind, 'cohorts');
  return r;
});
const first = results[0];
assert.deepEqual(first.groups, [
  { label: '搜索', old: '81/90', new: '10/10', trend: 'up' },
  { label: '推荐', old: '1/10', new: '18/90', trend: 'up' },
]);
assert.deepEqual(first.pooled, { old: '82/100', new: '28/100', trend: 'down' });
assert.equal(first.formula, '28/100 > 82/100');
assert.match(first.source, /81 \+ 1 = 82/);
assert.match(first.source, /¬ \(28 \* 100 > 82 \* 100\)/);
assert.match(renderRate(first), /辛普森/);
assert.doesNotMatch(renderRate(results[2]), /辛普森/);
assert.deepEqual(results[6].pooled, { old: '83/102', new: '30/102', trend: 'down' });
assert.equal(results[9].pooled.new, String(6n*(m-1n)) + '/' + String(6n*m));
assert.equal(analyzeCohorts(en.replace('81/90', '081/090')).groups[0].old, '81/90');

for (const input of [general, 'Higher conversion in every channel implies higher overall conversion.']) {
  const r = check(input);
  assert.equal(r.verdict, 'refuted');
  assert.equal(r.kind, 'cohort-counterexample');
  assert.match(renderRate(r), /反例总体|Counterexample overall/);
  assert.doesNotMatch(renderRate(r), /实际总体|实际变化|Observed overall|Observed change/);
  assert.equal(r.reversal, true);
  assert.deepEqual(r.groups.map(g => g.trend), ['up', 'up']);
  assert.deepEqual(r.pooled, { old: '6/11', new: '5/11', trend: 'down' });
  assert.match(r.source, /¬ \(∀ a b c d e f g h : Nat/);
}
for (const input of [fixed, 'With two channels and unchanged traffic shares, higher conversion in both implies higher overall conversion.']) {
  const r = check(input);
  assert.equal(r.kind, 'fixed-mix');
  assert.equal(r.verdict, 'proved');
  assert.equal(r.source, readFileSync(new URL('../docs/FixedMix.lean', import.meta.url), 'utf8'));
  assert.match(r.source, /0 < b → 0 < d → 0 < f → 0 < h →\s+a \* d < c \* b → e \* h < g \* f → b \* h = d \* f →\s+\(a \+ e\) \* \(d \+ h\) < \(c \+ g\) \* \(b \+ f\)/);
}

const invalid = [
  en.replace('Feed', 'SEARCH'), zh.replace('推荐', '搜索'), zh.replace('10/10', '0/0'),
  en.replace('1/10', '11/10'), zh.replace('81/90', '1'.repeat(31) + '/90'),
  zh.replace('10/10', '100%'), en.replace('1/10', '-1/10'), en.replace('Feed', 'Overall'),
  zh.split('。').slice(1).join('。'), huge.replace('Overall', 'G: old 1/2, new 2/3. Overall'),
  en + ' This proves causation.', zh + '所以必须上线。', general.replace('。','？'),
  fixed.replace('不变', '变化'), en.replace('higher', 'not higher'), en + '\n#eval 2',
  zh.replace('转化率', '失败率'), zh.replace('更高', '很可能更高'), ' '.repeat(1537) + zh,
];
for (const input of invalid) {
  const r = verifyRate(input, () => assert.fail('unexpected call for ' + input));
  assert.equal(r.checked, false);
  assert.equal(r.verdict, 'deferred');
  assert.equal(r.source, undefined);
}
for (const input of [zh, general, fixed]) {
  for (const failure of [{ error: { code: 'ENOENT' } }, { status: 1 },
    { status: 0, stderr: '', stdout: "'falsify_checked' depends on axioms: [sorryAx]" }]) {
    const r = verifyRate(input, () => failure);
    assert.equal(r.verdict, 'deferred');
    assert.equal(r.checked, false);
    for (const key of ['candidate', 'groups', 'pooled', 'reversal', 'evidence']) assert.ok(!(key in r));
    assert.doesNotMatch(renderRate(r), /辛普森|已证明|已反驳/);
  }
}
const cli = fileURLToPath(new URL('../bin/falsify-skill.mjs', import.meta.url));
const run = (input, env = process.env) => spawnSync(process.execPath, [cli, '--lean', '--json'],
  { input, env, encoding: 'utf8', timeout: 20000 });
const missing = run(zh, { ...process.env, FALSIFY_LEAN: cli + '.missing' });
assert.equal(missing.status, 2);
assert.equal(JSON.parse(missing.stdout).reason, 'lean-unavailable');
if (real) {
  const viaCli = run(zh);
  assert.equal(viaCli.status, 0, viaCli.stderr || viaCli.stdout);
  assert.deepEqual(JSON.parse(viaCli.stdout), first);
  // Changing just one sum must invalidate the proof even when the final inequality is untouched.
  const tampered = spawnSync(process.env.FALSIFY_LEAN || 'lean', ['--stdin'], {
    input: first.source.replace('81 + 1 = 82', '81 + 1 = 83'), encoding: 'utf8', timeout: 15000,
  });
  assert.equal(tampered.status, 1);
  assert.match(tampered.stdout, /error/);
}
console.log('PASS', cases.length + 4, 'cohort checks,', invalid.length, 'deferrals, CLI and failure paths.',
  real ? 'Real Lean and corrupted sum control.' : 'Simulated process only.');
