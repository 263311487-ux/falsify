import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { scanReport, renderScan } from '../bin/scan.mjs';
import { verifyDisplay } from '../bin/lean-rate.mjs';

const path = name => fileURLToPath(new URL('../' + name, import.meta.url));
const read = name => readFileSync(path(name), 'utf8').replace(/\r\n/g, '\n');
const real = process.argv.includes('--real');
const scan = (s,e) => scanReport(s, undefined, e);
const cli = path('bin/falsify-skill.mjs');
const env = { ...process.env, FALSIFY_LEAN: cli + '.missing' };
function run(input, options, code, useLean = false) {
  const r = spawnSync(process.execPath, [cli, '--scan', '--json', ...options],
    { input, windowsHide: true, env: useLean ? process.env : env, timeout: 85000, encoding: 'utf8' });
  if (r.error) throw r.error;
  assert.equal(r.status, code, r.stderr || r.stdout.slice(0,1000));
  if (r.stderr) { assert.equal(code,1); assert.equal(r.stdout,''); return; }
  const report = JSON.parse(r.stdout);
  assert.equal(report.mode,'scan');
  assert.equal(report.status,['pass','fail','incomplete'][code]);
  return report;
}

const scaled = '4 cars / 20 cars * 100% = 25%';
const checked = scan('The proportion is ' + scaled);
assert.equal(checked.status,'fail');
assert.equal(checked.results.length,1);
assert.deepEqual([checked.results[0].input,checked.results[0].kind,checked.results[0].expectedPercent],
  [scaled,'scaled','20%']);
for (const input of ['7/20 x 100% = 35%.','4 cars / 20 cars × 100% = 20%',
  '1/32*100%=3.13%', '1,000/2,000 × 100% = 50%','25/75 x 100% = 33%'])
  assert.equal(scan(input).status,'pass',input);
assert.equal(scan('Cars: '+scaled, 'Cars 4/20').results[0].evidence.match, true);
assert.equal(scan('Cars: '+scaled, 'Cars 5/20').results[0].evidence.match, false);
const partial = scan('Multiply by 100% to get ' + scaled);
assert.equal(partial.status,'incomplete');
assert.deepEqual(partial.summary,{total:2, passed:0, failed:1, skipped:1});
for (const input of ['90 minutes / 100 hours * 100% = 90%', '1/3 hours * 100% = 33%',
  '3 hours / 4 * 100% = 75%', '1 s / 2 S * 100% = 50%', '1e2/4 x 100% = 50%',
  '1/2 x 100 = 50%', '1/2 x 10% = 50%', '1/2 x 100% = 50% + 1',
  '1/2 x 100% = 50% (1/3)', '1/2 x 100% = 50% (1 car / 3 cars)',
  '1/2 x 100% = 50% (1,000 cars / 3,000 cars)', '1/2 x 100% = 50%（1 car ／ 3 cars）',
  '1/2 x 100% = 50% (1 car out of 3 cars)', '1/2 x 100% = 50% + (1/3)',
  '1/2 x 100% = 50% x -2', '1/2 x 100% = 50% × .5', '1 m / 2 mx 100% = 50%',
  '2 cars * 1/2 x 100% = 50%', '2 cars x 1/2 x 100% = 50%',
  '1/2 x 100% = 50% x 2', '3 x 1/2 x 100% = 50%', '$1/2 x 100% = 50%',
  '1 234/400 x 100% = 59%', '2/3/4 x 100% = 75%', '-1/2 × 100% = 50%',
  '2/0 x 100% = 50%', '2/1 x 100% = 50%', '1.1/2 x 100% = 50%']) {
  const out = scanReport(input, () => assert.fail('Invalid scaled calculation sent to Lean: ' + input));
  assert.equal(out.status, 'incomplete', input);
}

assert.equal(scan('1/2 = 50% x 1/2 x 100% = 50%').status, 'incomplete');
const good = '1/2 (50%)';
const mixed = scan('\uFEFF# 周报\r\n旧 1/2 (50%)，新 1/3 = 35%。\r26 out of 28 (92.9%)');
assert.equal(mixed.status,'fail');
assert.deepEqual(mixed.results.map(r => [r.line,r.column,r.status,r.expectedPercent]), [
  [2,3,'pass','50%'],[2,15,'fail','33%'],[3,1,'pass','92.9%'],
]);
assert.match(renderScan(mixed, true),/应为 33%/);
assert.match(renderScan(mixed, false),/Expected 33%/);

for (const s of ['26/28（占 92.9％）','92.9%（26/28）','26 of 28 (92.9%)','2 out of 8 = 25%',
  '**3/4 ≈ 75%**', '1 / 32 = 3.13%', '1/200000000 = 0.000001%', '199/200 (100%)',
  '0/9 (0.0000%)','2,000/4,000 = 50%','100% (1,234 of 1,234)']) {
  assert.equal(scan(s).status,'pass',s);
}
assert.equal(scan('1/32 = 3.130%').results[0].expectedPercent,'3.125%');
assert.equal(scan('499999999999999999999999999/100000000000000000000000000000 = 1%').status,'fail');
assert.equal(scan('0/2 = 0.000001%').status,'fail');
assert.equal(scan('1/2 = 30%\n20%').status,'incomplete');
assert.equal(scan('1/2 = 30%\n20%').summary.failed,1);
for (const text of ['1/0 (0%)','3/2 (100%)','1/3 = 33.3333333%','-1/2 (50%)','1.5/10 (50%)',
  '1,200/400 (50%)','2026/01/02 (50%)','2026/ 1/2 (50%)','1/2 = 50%（1/3）','50% (1/2',
  '2/3 = 10.%','2/3 = １０％','42%','0/2 = 100.01%', '1/2(50%）','3/6 = 50%/year',
  '1/2 = 5e1%', '1/2 = 50%%','1/2 = 50.0.0%', '9'.repeat(31) + '/9 (100%)']) {
  assert.equal(scan(good+'\n'+text).status,'incomplete',text);
}
// Never validate a suffix of a number copied from a localized spreadsheet.
// In these examples the suffix alone would make the wrong percentage pass.
const truncated = ['\u00a0','\u202f','\u2009','\u2007','\u3000',' ', '\t', "'", '’', '， ']
  .map(separator => '订单量 1'+separator+'234/2,000 (11.7%)');
const conflicting = ['1/2','1/','1,000 /','1,000/2,000','1 of 2','1 OUT of 2','1,000 Of 2,000','1,000 out OF 2,000']
  .map(second => '1/3 = 33% （'+second+'）');
for (const input of [...truncated,...conflicting,'1．5/10 (50%)','退款率：- 1/2 (50%)','A: + 1/2 (50%)',
  'A: − 1/2 (50%)','1\u202f50% (1/2)','50% (1/2) (1 out of 3)','1/2（50％） (1,000/3,000)',
  '1/2 = 50% (1\u202f000 of 3\u202f000)','1/2 = 50% (１／３)','1/2 = 50% (−1/3)',
  '1/2 = 50% (1.000/3.000)','2 × 1/2 = 50%','2 * 1/2 = 50%','2 ÷ 1/2 (50%)',
  '1/2 = 50% / 3','1/2 = 50% = 3/4','1/2 = 50% + 10','1/2 = 50% > 2/3']) {
  const result = scanReport(input, () => assert.fail('Ambiguous expressions must not be sent to Lean'));
  assert.equal(result.status,'incomplete',input);
  assert.equal(result.results[0].reason,'ambiguous',input);
}
// A correct prefix says nothing about an expression with further operations.
// Even a wrong prefix should be deferred rather than reported as a mismatch.
const continued = ['2/4 = 50% ^ 2', '2/4 = 50%²', '2/4 = 50% of 80',
  '3/8 = 37.5% ** 2', '3/8 = 37.5%⁻¹', '3/8 = 37.5% ^ (-2)',
  '3/8 × 100% = 37.5% OF (16)', '3/8（37.5％）＾３', '37.5% (3/8) of $80',
  '2/5 = 40% divided by 3','2/5 = 40% cubed','2/5 = 40% 的三次方','1/2 = 50%乘以 3',
  '1/2 = 50% times two','1/2 = 50% multiplied by two','1/2 = 50% ✕ 2','1/2 = 50%乘以二',
  '1/2 = 50% of two thousand','1/2 = 50% times 10','1/2 = 50% raised to the power of 3','1/2 = 50% of (10 + 2)',
  '2 ^ 3/8 = 37.5%', '1/4 = 50% of .5', '12/25 = 48% of80',
  '12/25 = 48% of (−2)', '12/25 = 48% ** (-2)', '**12/25 = 48%** of 80'];
for (const input of continued) {
  const result = scanReport(input, () => assert.fail('Partial expression sent to Lean: '+input));
  assert.equal(result.status,'incomplete',input);
  assert.equal(result.results[0].reason,'ambiguous',input);
  assert.deepEqual(result.summary,{total:1, passed:0, failed:0, skipped:1},input);
}
assert.equal(run(continued.join('\n'),[],2).summary.skipped,continued.length);
for (const input of ['2/4 = 50% of visitors.', '3/8 = 37.5% of the 8 respondents.',
  '3/8 = 37.5% overall.', '**3/8 = 37.5%**', '3/8（37.5％）占比'])
  assert.equal(scan(input).status,'pass',input);

for (const prefix of ['- ', '  + ', '* ', '1. ', '本期：', '']) {
  const result = scan(prefix+'1/2 (50%)，新 1,000 OUT OF 2,000 = 50%');
  assert.equal(result.status,'pass',prefix);
  assert.equal(result.summary.passed,2);
}
assert.equal(scan('1/2 (50%) (1 of the samples)').status,'pass');
assert.equal(scan('1/2 (50%) (group A)').status,'pass');
assert.equal(scan('1/2 (50%) (2026 samples)').status,'pass');
assert.equal(scan('*1/2 = 50%* of paid users.').status,'pass');
assert.equal(scan('- **转化率**：1/2（50%）','转化率 1/2').status,'pass');
assert.equal(run(truncated[1]+'\n'+conflicting[5],[],2).summary.skipped,2);
// A trailing computation changes what the prefix asserts, even across a line.
for (const input of ['3/8 ≈ 37.5% ± 0.5%', '3/8 ≈ 37.5% ± 0.005', '3/8 = 37.5% × w',
  '13/20 ≈ 60% + b','√16/25 = 16%', 'sqrt(16/25 = 16%)','3/8 = 37.5%\n− 0.01',
  '3/8 = 37.5%\n/ 2', 'metric: 3/8 (37.5%)\n× 2','1/8 < 3/8 = 37.5%', '3/8 = 37.5% (± 0.05)']) {
  const report = scanReport(input, () => assert.fail('Partial arithmetic sent to Lean: '+input));
  assert.equal(report.results[0].reason,'ambiguous',input);
  assert.equal(report.status,'incomplete',input);
}
for (const input of ['Group A **3/8 = 37.5%**','3/8 = 37.5% <!-- approved -->',
  '3/8 = 37.5% <br>', '3/8 = 37.5% <https://example.com>', '> 3/8 = 37.5%',
  '3/8 = 37.5%\n- 1/4 = 25%', '3/8 = 37.5%\n**1/4 = 25%**']) {
  assert.equal(scan(input).status,'pass',input);
  assert.equal(scan(input.replace('37.5','36.5')).status,'fail',input);
}
const hundred = (good+'\n').repeat(100);
assert.equal(scan(hundred.padEnd(65536)).status,'pass');
assert.equal(scan(hundred.padEnd(65537)).reason,'document-too-large');
assert.equal(scan(hundred+good).reason,'too-many-assertions');
assert.equal(scanReport(hundred, () => { throw Error('late limit'); }).reason,'too-many-assertions');
assert.equal(scan('No results').reason,'no-percentages');
assert.equal(scan(Buffer.from([255])).reason,'invalid-utf8');
const header = '| Metric | Count | Total | Rate |\n| :--- | ---: | ---: | ---: |\n';
const table = header+'| blue | 15 | 150 | 10% |';
const evidence = 'blue 60/150';
const row = scan(table,evidence).results[0];
assert.equal(row.arithmetic,'pass');
assert.equal(row.status,'fail');
assert.equal(row.evidence.status,'fail');
assert.equal(row.evidence.expectedPercent,'40%');
assert.equal(scan(table).status,'pass');
assert.equal(scan(header+'blue | 2 | 5 | 40%', evidence).status,'fail');
assert.equal(scan(header+'中文 | 1,000 | 2,000 | 50%').status,'pass');
assert.equal(scan('指标|数量|总数|占比\n---|---|---|---\n注册|7|20|35%').status,'pass');
for (const invalid of ['| 1/2 = 90% |1|2|50%|','| b |1||50%|', '| b |1|2|50%|extra|','| b |1|2|50|']) {
  assert.equal(scan(table+'\n'+invalid).status,'incomplete',invalid);
}
assert.equal(scan(header+table).status,'incomplete');
assert.equal(scan(header).status,'incomplete');
assert.equal(scan(table.replace('---:', '--:')).status,'incomplete');
for (const [report, counts] of [[table+'\n'+good,evidence],[table+'\n'+table,evidence],
  [table,evidence+'\nunused 1/2'],[table,'Blue 60/150'],[table,''],[table,'blue 60/0'],
  [table.replace('blue','蓝色'),evidence],[table,evidence+'\n'+evidence]]) {
  assert.equal(scan(report,counts).status,'incomplete');
}
const fixed = read('docs/weekly-revised.md');
const counts = read('docs/weekly-counts.txt');
const example = read('docs/weekly.md');
assert.equal(scan(example).summary.failed,1);
assert.equal(scan(example,counts).summary.failed,2);
assert.equal(scan(fixed,counts).summary.passed,3);
assert.equal(scan(read('docs/cases/answers.md')).summary.failed,4);
assert.equal(scan(read('docs/cases/corrected.md')).summary.passed,20);
assert.doesNotMatch(renderScan(scan(header+'| \x1b[0m | 1 | 2 | 10% |'),false),/\x1b/);

assert.deepEqual(run(example,[],1),scan(example));
const args = ['--file',path('docs/weekly.md'),'--evidence',path('docs/weekly-counts.txt')];
assert.deepEqual(run('',args,1),scan(example,counts));
assert.equal(run(fixed,args.slice(2),0).summary.passed,3);
assert.equal(run('', ['--file',cli+'.missing'],2).reason,'document-unreadable');
assert.equal(run('', ['--file',path('docs')],2).reason,'document-unreadable');
assert.equal(run(Buffer.from([255]),[],2).reason,'invalid-utf8');
assert.equal(run(good,['--lean'],2).results[0].reason,'lean-unavailable');
for (const bad of [['--check'],['--file'],['--demo'],['--install'],['--against','x','--lean'],
  [...args,'extra'],[...args,'--file',cli]]) assert.equal(run('',bad,1),undefined);

const fake = (formula, verdict) => ({ checked:true, formula, verdict });
for (const verify of [() => fake('1/2 → 60%','proved'), f => fake(f,'refuted'),
  () => ({checked:'false'}), () => ({checked:false,reason:'lean-timeout'})]) {
  assert.equal(scanReport(good,verify).status,'incomplete');
}
assert.equal(scanReport(table,f=>fake(f,'proved'),evidence).status,'incomplete');
for (const input of ['1/0 → 0%', '1/2 → 101%', '1/2 → 50%\n#eval 2', '1/2 → 50.0000001%']) {
  assert.equal(verifyDisplay(input, () => { throw Error('unexpected Lean'); }).checked,false);
}
if (real) {
  const proof = run(scaled,['--lean'],1,true).results[0].proof;
  assert.equal(proof.verdict,'refuted');
  const replay = run('',[...args,'--lean'],1,true);
  const verdicts = replay.results.map(r => [r.proof.verdict,r.evidence.proof.verdict]);
  assert.deepEqual(verdicts,[['refuted','refuted'],['proved','refuted'],['proved','proved']]);
  const ties = run('1/32 (3.13%)\n1/32 (3.130%)',['--lean'],1,true);
  assert.deepEqual(ties.results.map(r=>r.proof.verdict),['proved','refuted']);
  for (const r of [...replay.results,...ties.results]) {
    assert.match(r.proof.source,/#print axioms falsify_checked/);
    assert.doesNotMatch(r.proof.source,/sorry|native_decide|^axiom /m);
  }
}
console.log('PASS scan rounding, prose, tables, evidence, file input and CLI.'+(real?' Real Lean.':''));
