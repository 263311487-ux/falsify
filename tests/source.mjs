import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { scanReport, renderScan } from '../bin/scan.mjs';
import { checkReport } from '../bin/report.mjs';
import { verifyDisplay } from '../bin/lean-rate.mjs';

const path = name => fileURLToPath(new URL('../' + name, import.meta.url));
const scan = (text, evidence) => scanReport(text, undefined, evidence);
const csv = 'metric,count,total\nsignup,7,20';
const claim = 'signup: 35%';
const table = '指标 | 百分比\n:---|---:\n注册率 | 35％';
const mixed = '\uFEFF# Publication\r\n\r\n- **注册率**：35 ％。\r* Monthly active: 60.0%.\n+ visits_2: 0%';
const source = '\uFEFF\n"TOTAL","Metric","events"\r\n\r\n"2,000","Monthly active","1,201"\n20,注册率,7\n08,visits_2,00';
const report = scan(mixed,source);
assert.deepEqual(report.summary, { total: 3, passed: 2, failed: 1, skipped: 0 });
assert.deepEqual(report.results.map(r=>[r.line,r.id,r.percent,r.expectedPercent,r.evidence.evidenceLine]),[
  [3,'注册率','35%','35%',5], [4,'Monthly active','60.0%','60.1%',4], [5,'visits_2','0%','0%',6],
]);
for (const r of report.results) {
  assert.equal(r.kind,'source');
  assert.equal(r.formula,r.evidence.formula);
  assert.equal(r.status,r.evidence.status);
  assert.ok(!('arithmetic' in r || 'match' in r.evidence || 'observed' in r.evidence || 'proof' in r));
}
assert.match(renderScan(report,true), /计数行 4 · 1201\/2000 → 60.1%/);
assert.match(renderScan(report,false), /Source line 4 · 1201\/2000 → 60.1%/);
assert.equal(scan(table,'项目\t分母\t分子\n注册率\t20\t7').status,'pass');
assert.equal(scan(table,'注册率\t7/20').status,'pass');
assert.equal(scan('月活 A: 50%','月活 A 1/2').status,'pass');
assert.equal(scan('metric|rate\n---|---\nsignup|35%',csv).status,'pass');
const long = '甲'+'x'.repeat(47);
assert.equal(scan('**'+long+'**: 35%',long+' 7/20').status,'pass');
assert.equal(scan(claim).results[0].reason,'source-required');
assert.equal(scan(table).status,'incomplete');
assert.equal(scan('signup: 100.01%',csv).results[0].reason,'invalid-percent');
assert.equal(scan('signup: 35.0000000%',csv).results[0].reason,'precision');
assert.equal(scan('signup: 35.000000%',csv).status,'pass');
for (const bad of ['signup: -35%','signup: ~35%','signup: 35%. More text','signup: 35% / 20%',
  'signup: 35%%','signup: 35% (7/20) and more','signup: 7/20 = 35% (1/2)',
  'signup: 7/20 (35%) and 7/20 (35%)', '35%', 'signup - 35%', 'signup: 35.0.0%',
  'metric|rate\n---|--\nsignup|35%', table+'\n|']) {
  assert.equal(scan(bad,csv).status,'incomplete',bad);
}
for (const [text,counts,reason] of [
  [claim,'','empty-evidence'],[claim,'count,total,rate\n7,20,35','evidence-header'],
  [claim,'metric,id,total\nsignup,7,20','evidence-header'],
  [claim,csv+'\nsignup,7,20','duplicate-evidence'],[claim+'\n'+claim,csv,'duplicate-id'],
  [claim,csv+'\nother,1,2','unused-id'],[claim,csv.replace('signup','Signup'),'unknown-id'],
  [claim+'\n1/2 (50%)',csv,'missing-id'], [claim,csv+'一'.repeat(22000),'evidence-too-large'],
]) {
  const result = scan(text,counts);
  assert.deepEqual([result.status,result.reason,result.results.length],['incomplete',reason,0]);
}
for (const line of ['signup,7,', 'signup,7,20,','signup,7,20,extra','signup,7,2','signup,0,0','signup,7.0,20',
  'signup,-7,20','signup,1,1,000','signup,1,"1,00"','signup,7,"20','sign"up",7,20','"sign\nup",7,20',
  'signup,=7,20','signup,7,'+'9'.repeat(31),'signup 7/20','"sign""up",7,20','9signup,7,20',long+'X,7,20']) {
  const result = scan(claim,'\nmetric,count,total\n\n'+line);
  assert.deepEqual([result.reason,result.evidenceLine],['invalid-evidence',4],line);
}
const many = Array.from({length:101},(_,i)=>'m'+i);
const prod = n => many.slice(0,n).map(id=>id+': 50%').join('\n');
const counts = n => many.slice(0,n).map(id=>id+' 1/2').join('\n');
assert.equal(scan(prod(100),counts(100)).summary.passed,100);
assert.equal(scan(prod(100),counts(101)).reason,'too-many-assertions');
assert.equal(scanReport(prod(11),()=>assert.fail('limit'),counts(11)).reason,'too-many-assertions');

// Exact counts still matter even when the two displayed percentages agree.
const visible = '  - **signup**: 14/40 (35%).';
for (const [text,e] of [[visible,csv],['signup: 35% (14/40)',csv],
  ['指标 | 分子 | 分母 | 比例\n---|---|---|---\n注册率|14|40|35%', '注册率 7/20']]) {
  const [row] = scan(text,e).results;
  assert.deepEqual([row.status,row.arithmetic,row.evidence.status,row.evidence.match],['fail','pass','pass',false]);
}
assert.equal(scan(visible,csv).results[0].column,visible.indexOf('14/')+1);
assert.equal(scan('signup: 7/20 = 35%\nnext: 50%',csv+'\nnext,1,2').status,'pass');
assert.equal(checkReport('<!-- falsify[signup]: 7/20 = 35/100 -->', undefined, csv).status,'pass');
assert.equal(scanReport(claim, f=>({ checked:true,formula:f,verdict:'refuted' }),csv).status,'incomplete');

const cli = path('bin/falsify-skill.mjs');
const file = name => path('docs/admissions/'+name);
function run(name, code, lean = false, real = false) {
  const args = [cli,'--scan','--json','--file',file(name),'--evidence',file('counts.csv')];
  if (lean) args.push('--lean');
  const p = spawnSync(process.execPath,args,{ windowsHide:true, encoding:'utf8', timeout:110000,
    env: real ? process.env : { ...process.env, FALSIFY_LEAN: cli+'.missing' } });
  if (p.error) throw p.error;
  assert.equal(p.status,code,p.stderr || p.stdout.slice(0,500));
  const result = JSON.parse(p.stdout);
  assert.equal(result.status,['pass','fail','incomplete'][code]);
  return result;
}
const draft = run('draft.md',1);
assert.deepEqual(draft.summary,{total:7,passed:6,failed:1,skipped:0});
const [wrong] = draft.results.filter(r => r.status==='fail');
assert.deepEqual([wrong.line,wrong.evidence.evidenceLine,wrong.percent,wrong.expectedPercent],[11,8,'38.1%','38.8%']);
assert.equal(run('revised.md',0).summary.passed,7);
assert.equal(run('draft.md',2,true).results[0].reason,'lean-unavailable');
const real = process.argv.includes('--real');
if (real) {
  const ties = scanReport('ok: 3.13%\nlow: 3.12%',verifyDisplay,'metric,count,total\nok,1,32\nlow,1,32');
  assert.deepEqual(ties.results.map(r=>r.status),['pass','fail']);
  const replay = run('draft.md',1,true,true);
  for (const row of [...ties.results,...replay.results]) {
    assert.equal(row.evidence.proof.checked,true);
    assert.equal(row.evidence.proof.verdict,row.status==='pass'?'proved':'refuted');
    assert.match(row.evidence.proof.source, /#print axioms falsify_checked/);
    assert.ok(!('proof' in row));
  }
}
console.log('PASS named percentages, CSV/TSV, count identity, admissions and CLI.'+(real?' Real Lean.':''));
