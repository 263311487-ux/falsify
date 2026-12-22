import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { scanReport, renderScan } from '../bin/scan.mjs';
import { checkReport } from '../bin/report.mjs';
import { verifyDisplay } from '../bin/lean-rate.mjs';

const file = name => fileURLToPath(new URL('../docs/gaps/'+name,import.meta.url));
const read = name => readFileSync(file(name),'utf8').replace(/\r\n/g,'\n');
const draft = read('draft.md'), previous = read('previous.md'), reviewed = read('reviewed.md');
const extract = read('extract.csv'), partial = read('partial.csv'), complete = read('complete.csv');
const strict = (s,e,b,verify) => scanReport(s,verify,e,undefined,undefined,true,b);
const baseline = (s,b) => scanReport(s,undefined,undefined,undefined,undefined,false,b);
const pending = result => {
  assert.equal(result.status,'incomplete');
  assert.deepEqual(result.results,[]);
  assert.equal(result.summary.total,0);
  return result.gaps;
};
const notCalled = () => assert.fail('No Lean invocation until coverage is complete');
assert.equal(strict(draft,extract).status,'pass');
const missing = strict(draft,extract,previous,notCalled);
assert.deepEqual(pending(missing),[{reason:'missing-metric',id:'refunds',baselineLine:5}]);
assert.equal(missing.template,'metric,count,total\nrefunds,,');
assert.match(renderScan(missing,false),/1 issue · Arithmetic pending\nBaseline line 5 · refunds/);
assert.equal(strict(draft,complete,previous).template,undefined);
assert.deepEqual(pending(strict(draft,complete,previous)),[
  {reason:'missing-metric',id:'refunds',baselineLine:5,evidenceLine:4}
]);
assert.deepEqual(pending(strict(reviewed,partial,previous,notCalled)),[
  {reason:'missing-count',id:'activated',line:4,evidenceLine:3},
  {reason:'missing-total',id:'refunds',line:5,evidenceLine:4},
  {reason:'missing-counts',id:'retained',line:6,evidenceLine:5}
]);
assert.equal(strict(reviewed,complete,previous).summary.passed,4);
assert.equal(strict(reviewed.replace('refunds: 5%','refunds: 9%'),complete,previous).status,'fail');
assert.equal(strict(reviewed.replace('7/20','14/40'),complete,previous).status,'fail');
assert.equal(strict(reviewed,complete,previous.replace('9%','89%')).status,'pass');

const zh = '  - **注册率**：7/20（35%）。\r\n退款率：5%';
const table = '指标 | 占比\n---|---\n注册率|28%\n退款率|9%';
assert.equal(scanReport('注册率：7/20（35%）').status,'pass');
const empty = strict(zh,undefined,table);
assert.equal(empty.template,'指标,数量,总数\n注册率,,\n退款率,,');
assert.deepEqual(pending(empty).map(g=>g.reason),['source-required','source-required']);
assert.equal(scanReport(zh).template,empty.template);
assert.equal(strict(zh,empty.template,table).template,undefined);
assert.equal(strict(zh,empty.template.replace(',,',',7,20').replace(',,',',1,20'),table).status,'pass');
assert.equal(baseline('A: 2/4 (50%)\nB: 1/4 (25%)','A: 90%').status,'pass');
assert.equal(baseline('A: 50%','A: 1/2 (50%)').status,'incomplete');
for (const e of [undefined,'','metric,count,total','\n']) {
  assert.deepEqual(pending(strict('no rates',e,table)).map(g=>g.baselineLine),[3,4]);
}
const mix = strict('A: 5%\nB: 10%\nA: 5%\n25%','metric,count,total\nC,0,9\nB,1,','A: 60%\nC: 10%');
assert.deepEqual(pending(mix).map(g=>[g.reason,g.id]),[
  ['unknown-id','A'],['missing-total','B'],['duplicate-id','A'],['missing-id',undefined],['missing-metric','C']
]);
assert.equal(mix.gaps[2].firstLine,1);
assert.equal(mix.template,undefined);
for(const text of ['A: 101%','A: 1/0 (20%)','A: 2/1 (50%)','A: 1.2345678%','Metric|Rate\n---|---\nA|n/a']) {
  const invalid = strict(text);
  assert.equal(invalid.template,undefined);
  assert.ok(invalid.gaps.some(g=>!['source-required','unknown-id'].includes(g.reason)));
  assert.equal(baseline('A: 1/2 (50%)',text).reason,'baseline-invalid');
}
for (const e of ['metric\tcount\ttotal\nA\t1\t2\n\t\t','metric,count,total\nA,1,2\n,,',
  'metric,count,total\nA,1,0','metric,count,total\nA,2,1','metric,count,total\nA,1,"','A 1/2\nA 1/2']) {
  assert.equal(strict('A: 50%',e).status,'incomplete');
}
// A physical line of empty cells is a data row in both CSV and TSV.
// Whitespace without delimiters is still a blank line.
for (const delimiter of [',','\t']) {
  const counts = ['metric,count,total','A,1,2'].join('\r\n').replaceAll(',',delimiter);
  for (const run of [
    e => strict('A: 50%',e),
    e => checkReport('<!-- falsify[A]: 1/2 = 1/2 -->',undefined,e),
  ]) {
    assert.equal(run(counts+'\r\n  ').status,'pass');
    const damaged = run(counts+'\r\n '+delimiter+' '+delimiter);
    assert.equal(damaged.status,'incomplete');
    assert.equal(damaged.reason,'invalid-evidence');
    assert.equal(damaged.evidenceLine,3);
    assert.deepEqual(damaged.results,[]);
  }
}
assert.equal(strict('A: 0%','metric,count,total\nA,0,10').status,'pass');
assert.equal(checkReport('<!-- falsify[A]: 1/2 = 1/2 -->',undefined,'metric,count,total\nA,1,').reason,'invalid-evidence');
const limit = Array.from({length:100},(_,i)=>'m'+i+': 50%').join('\n');
assert.equal(baseline('',limit).gaps.length,100);
assert.equal(baseline('',limit+'\nlast: 50%').reason,'baseline-invalid');
assert.equal(baseline('',limit.padEnd(65536)).gaps.length,100);
assert.equal(baseline('',limit.padEnd(65535)+'中').reason,'baseline-too-large');
for(const b of ['plain','',null,{},'A: 50%\nA: 50%','25%','A: 1/0 (50%)','-bad: 50%']) {
  const r = baseline('A: 1/2 (50%)',b);
  assert.equal(r.status,'incomplete');
  assert.match(r.reason,/^baseline-/);
  assert.equal(r.template,undefined);
}
const pooled = (s,e,b) => scanReport(s,undefined,e,'total',undefined,true,b);
assert.equal(pooled('total: 20%','A 1/2\nB 1/8','total: 22%').status,'pass');
const all = 'total: 22%\nA: 60%\nB: 20%';
assert.deepEqual(pending(pooled('total: 20%','A 1/2\nB 1/8',all)).map(g=>g.evidenceLine),[1,2]);
assert.equal(pooled('total: 20%','metric,count,total\nA,1,2\nB,1,',all).status,'incomplete');
assert.equal(pooled('total: 20%','metric,count,total\nA,1,2\nB,1,').gaps[0].reason,'missing-total');
const records = {id:'id',outcome:'flag',group:'group'};
const raw = scanReport('A: 100%',undefined,'id,flag,group\nprivate1,1,A\nprivate2,0,B',undefined,records,true,'A: 3%\nB: 90%');
assert.deepEqual(pending(raw),[{id:'B',reason:'missing-metric',baselineLine:2,evidenceLine:3}]);
assert.doesNotMatch(JSON.stringify(raw),/private|template/);

const cli = fileURLToPath(new URL('../bin/falsify-skill.mjs',import.meta.url));
function run(args,status) {
  const r = spawnSync(process.execPath,[cli,...args],{encoding:'utf8',windowsHide:true,timeout:35000});
  if (r.error) throw r.error;
  assert.equal(r.status,status,r.stderr || r.stdout);
  return r;
}
const flags = ['--scan','--json','--require-evidence','--baseline',file('previous.md')];
const args = [...flags,'--file',file('draft.md'),'--evidence',file('extract.csv')];
assert.deepEqual(JSON.parse(run(args,2).stdout),strict(draft,extract,previous));
assert.equal(JSON.parse(run([...flags,'--file',file('reviewed.md'),'--evidence',file('complete.csv')],0).stdout).summary.passed,4);
assert.equal(JSON.parse(run(['--scan','--json','--baseline',file('none.md'),'x: 10%'],2).stdout).reason,'baseline-unreadable');
for (const bad of [['--baseline'],['--require-evidence'],['--scan','--baseline','--json'],
  ['--check','--baseline','prior'],[...args,'--require-evidence'],[...args,'--baseline','prior']])
  assert.match(run(bad,1).stderr,/--/);
const real = process.argv.includes('--real');
if (real) {
  const ok = strict('A: 40%','A 2/5','A: 20%',verifyDisplay);
  assert.equal(ok.status,'pass');
  assert.equal(ok.results[0].evidence.proof.formula,'2/5 → 40%');
  assert.equal(JSON.parse(run([...args,'--lean'],2).stdout).results.length,0);
}
console.log('PASS evidence gaps, blank CSV, prior metrics, source line locations and CLI.'+(real?' Real Lean.':''));
