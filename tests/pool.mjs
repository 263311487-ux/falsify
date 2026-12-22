import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { scanReport, renderScan } from '../bin/scan.mjs';
import { verifyDisplay } from '../bin/lean-rate.mjs';

const file = s => fileURLToPath(new URL('../'+s,import.meta.url));
const read = s => readFileSync(file(s),'utf8');
const scan = (text,counts,pool='overall') => scanReport(text,undefined,counts,pool);
const draft = read('docs/admissions/draft.md');
const revised = read('docs/admissions/revised.md');
const counts = read('docs/admissions/counts.csv');
const wrong = read('docs/admissions/wrong-total.csv');
const groups = read('docs/admissions/departments.csv');
assert.equal(wrong,counts.replace('1755,4526','1725,4526'));
assert.equal(groups,counts.slice(0,counts.indexOf('overall,')));
assert.equal(scanReport(draft,undefined,wrong).summary.passed,7);
for (const [text,source,display,match] of [
  [draft,wrong,'fail',false], [draft,counts,'fail',true],
  [revised,wrong,'pass',false], [revised,counts,'pass',true], [revised,groups,'pass',undefined],
]) {
  const result = scan(text,source);
  const valid = display==='pass' && match!==false;
  assert.equal(result.status,valid?'pass':'fail');
  assert.deepEqual(result.summary,{total:7,passed:valid?7:6,failed:valid?0:1,skipped:0});
  const row = result.results[6], e = row.evidence;
  assert.deepEqual([row.line,row.kind,row.status,e.status,e.expected,e.expectedPercent,e.pool.match],
    [11,'source',result.status,display,'1755/4526','38.8%',match]);
  assert.equal(e.pool.parts.length,6);
  assert.deepEqual(e.pool.parts.map(p=>p.evidenceLine),[2,3,4,5,6,7]);
  assert.equal(e.evidenceLine,match===undefined?undefined:8);
  assert.equal(e.pool.supplied,match===undefined?undefined:match?'1755/4526':'1725/4526');
  for (const zh of [true,false]) {
    const output = renderScan(result,zh);
    assert.match(output,/1755\/4526/);
    assert.doesNotMatch(output,/undefined/);
    if (match===false) assert.match(output,/1725\/4526/);
  }
}

const parts = 'A 1/2\nB 1/8';
const total = 'overall: 20%';
const evidence = parts+'\noverall 2/10';
assert.equal(scan(total,parts).status,'pass');
assert.equal(scan('overall: 0%','A 0/9\nB 0/6').status,'pass');
assert.equal(scan('overall: 100%','A 1/1\nB 2/2').status,'pass');
assert.equal(scan('总 计：20%','分子\t项目\t分母\n1\t甲\t2\n1\t乙\t8','总 计').status,'pass');
assert.equal(scan('Metric|Rate\n---|---\noverall|20%',parts).status,'pass');
assert.equal(scan('overall: 20.0%',parts+'\noverall 1/5').status,'fail');
assert.equal(scan('A: 50%\nB: 13%\n'+total,evidence).status,'pass');
assert.equal(scan('A: 51%\nB: 13%\n'+total,evidence).status,'fail');
for (const [reportCount,exportCount] of [['2/10','1/5'],['1/5','2/10'],['1/5','1/5'],['2/10','2/10']]) {
  const report='Metric|Count|Total|Rate\n---|---|---|---\noverall|'+reportCount.replace('/','|')+'|20%';
  const row=scan(report,parts+'\noverall '+exportCount).results[0];
  assert.equal(row.arithmetic,'pass');
  assert.equal(row.evidence.match,reportCount==='2/10');
  assert.equal(row.evidence.pool.match,exportCount==='2/10');
  assert.equal(row.status,reportCount===exportCount && exportCount==='2/10'?'pass':'fail');
}
for (const [report,source,name,reason] of [
  [total,undefined,'overall','pool-evidence'],[total,'A 1/5','overall','pool-groups'],
  [total,'A 1/5\noverall 1/5','overall','pool-groups'],[total,parts,'Overall','pool-missing'],
  [total,parts,'','pool-name'],[total,parts,42,'pool-name'],[total,parts,'bad%','pool-name'],
  [total,parts+'\nB 2/8','overall','duplicate-evidence'],[total,parts+'\nC 1/0','overall','invalid-evidence'],
  [total+'\n'+total,evidence,'overall','duplicate-id'],[total+'\nA: 50%',parts,'overall','unused-id'],
  [total+'\nC: 50%',parts,'overall','unknown-id'],['1/5 (20%)',parts,'overall','missing-id'],
  ['A: 50%\nB: 12.5%',parts,'overall','pool-missing'],
]) {
  const result=scan(report,source,name);
  assert.deepEqual([result.status,result.reason,result.results.length],['incomplete',reason,0]);
}
// A differently formatted total must never be silently added as a group.
for (const name of ['Overall','OVERALL','over_all','OVER ALL','over-all']) {
  for (const prior of [parts,evidence]) {
    const result = scan('overall: 35%',prior+'\n'+name+' 5/10');
    assert.equal(result.status,'incomplete');
    assert.equal(result.reason,'pool-conflict');
    assert.equal(result.evidenceLine,prior===parts?3:4);
  }
}
const max='9'.repeat(30);
const large='A '+max+'/'+max+'\nB '+max+'/'+max;
const sum=(2n*BigInt(max)).toString();
assert.equal(scan('overall: 100%',large).results[0].evidence.expected,sum+'/'+sum);
const many=Array.from({length:11},(_,i)=>'a'+i+' 1/2').join('\n');
assert.equal(scanReport(total,()=>assert.fail('lean should be bounded'),many,'overall').reason,'pool-limit');
const ignored=f=>({checked:true,formula:f,verdict:'proved'});
assert.equal(scanReport(total,ignored,parts,'overall').status,'incomplete');
for (const bad of [{parts:[]},{parts:[{expected:'1/2'},{expected:'1/3\n#eval 4'}]},
  {parts:[{expected:'1/2'},{expected:'1/8'}],supplied:'0/0'}]) {
  assert.equal(verifyDisplay('2/10 → 20%',()=>assert.fail('invalid proof input'),bad).checked,false);
}

const cli=file('bin/falsify-skill.mjs');
const args=['--scan','--pool','overall','--evidence',file('docs/admissions/wrong-total.csv'),'--json'];
function run(options,code,real=false) {
  const result=spawnSync(process.execPath,[cli,...options],{encoding:'utf8',windowsHide:true,timeout:60000,
    env:real?process.env:{...process.env,FALSIFY_LEAN:cli+'.missing'}});
  if (result.error) throw result.error;
  assert.equal(result.status,code,result.stderr || result.stdout.slice(0,500));
  return result;
}
assert.equal(JSON.parse(run([...args,'--file',file('docs/admissions/draft.md')],1).stdout).summary.failed,1);
assert.equal(JSON.parse(run([...args,'overall: 38.8%'],1).stdout).results[0].evidence.pool.match,false);
assert.equal(JSON.parse(run([...args,'--lean','overall: 38.8%'],2).stdout).results[0].reason,'lean-unavailable');
for (const options of [['--pool'],['--pool','overall'],['--check','--pool','X'],['--scan','--pool','X'],
  [...args,'--pool','overall'],[...args,'--demo']]) assert.match(run(options,1).stderr,/--pool|--scan/);

const real=process.argv.includes('--real');
if (real) {
  const proof = JSON.parse(run([...args,'--lean','overall: 38.1%'],1,true).stdout).results[0].evidence.proof;
  assert.equal(proof.verdict,'refuted');
  assert.match(proof.source,/601 \+ 370 \+ 322 \+ 269 \+ 147 \+ 46/);
  assert.match(proof.source,/1725/);
  assert.doesNotMatch(proof.source,/sorry|native_decide|^axiom /m);
  const lean=process.env.FALSIFY_LEAN || 'lean';
  const replay=source=>spawnSync(lean,['--stdin'],{input:source,encoding:'utf8',timeout:20000,windowsHide:true});
  assert.equal(replay(proof.source).status,0);
  for (const [before,after] of [['601','602'],['933','934'],['1725','1755']])
    assert.equal(replay(proof.source.replace(before,after)).status,1);
  for (const [text,source,status] of [['overall: 100%',large,'pass'],[total,evidence,'pass'],
    ['overall: 1/5 (20%)',parts,'fail'],['overall: 2/10 (20%)',parts+'\noverall 1/5','fail']]) {
    const result=scanReport(text,verifyDisplay,source,'overall');
    assert.equal(result.status,status);
    assert.equal(result.results[0].evidence.proof.verdict,'proved');
  }
}
console.log('PASS pooled counts, strict coverage, arithmetic, source totals and CLI.'+(real?' Real Lean with corrupted sums.':''));
