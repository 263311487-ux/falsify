// Retrospective, question-based selection. Preserve all four answers per question,
// including out-of-range values and precision outside the scanner's grammar.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { scanReport } from '../bin/scan.mjs';

const records = JSON.parse(readFileSync(new URL('../docs/cases/percentages.json', import.meta.url),'utf8'));
const fields = ['6b_finetuning','6b_verification','175b_finetuning','175b_verification'];

function extract(bytes) {
  assert.equal(createHash('sha256').update(bytes).digest('hex'),
    '4bc62db838f8418365d51c627bd66294cbdca9fb7f01519cb13f0dce8c51580b');
  const lines=bytes.toString('utf8').trimEnd().split('\n');
  assert.equal(lines.length,1319);
  const selected=[];
  const answer = solution => {
    const m = /^A: (\d+(?:\.\d+)?)$/.exec(solution.trimEnd().split('\n').pop());
    assert.ok(m,'Expected one numeric final answer');
    return m[1];
  };
  for (const [i,line] of lines.entries()) {
    const q=JSON.parse(line);
    if (!/what percent/i.test(q.question) || /[%$]/.test(q.question)) continue;
    const answers = fields.map(field => ({
      field, value:answer(q[field].solution), correct:q[field].is_correct,
    }));
    selected.push({ line:i+1, question:q.question, reference:answer(q.ground_truth), answers });
  }
  return selected;
}

const args = process.argv.slice(2);
if (args.length) {
  assert.ok(args.length===2 && args[0]==='--source','Expected --source PATH');
  assert.deepEqual(extract(readFileSync(args[1])),records);
  console.log('PASS pinned source, question filter and all four final answers per item.');
}

// Hand-derived counts. These are inputs to the checker, never derived from the
// model answer. Only #459 and #729 use the new group-sum mode.
const counts = new Map([
  [141,  [[20-12-4,20]]],
  [394,  [[90,4*60+2*60+90]]],
  [459,  [[3,8],[4,12]]],
  [474,  [[2*6,10*12]]],
  [729,  [[15,15+40],[45,45+50]]],
  [773,  [[(7+5-3)*2/3,7+5]]],
  [891,  [[(100-25)/3,100]]],
  [1000, [[2,2*2+4]]],
  [1180, [[4+(4+7),30]]],
  [1236, [[50*3*24,6000]]],
  [1240, [[80*15/5,8*60]]],
]);
assert.deepEqual(records.map(record=>record.line),[...counts.keys()]);
const litters=readFileSync(new URL('../docs/cases/litters.csv',import.meta.url),'utf8');
assert.equal(scanReport('spotted: 15%',undefined,litters,'spotted').status,'fail');
assert.equal(scanReport('spotted: 35%',undefined,litters,'spotted').status,'pass');
const results=[];
for (const {line,reference,answers} of records) {
  assert.deepEqual(answers.map(a=>a.field),fields);
  const parts=counts.get(line);
  const pool=parts.length>1?'overall':undefined;
  const evidence=parts.map(([a,b],i)=>(pool?'group'+i:'overall')+' '+a+'/'+b).join('\n');
  const check=value=>scanReport('overall: '+value+'%',undefined,evidence,pool);
  assert.equal(check(reference).status,'pass');
  for (const {field,value,correct} of answers) {
    const result=check(value);
    const [row]=result.results;
    assert.equal(result.results.length,1);
    assert.equal(correct,Number(reference)===Number(value));
    const reason=Number(value)>100?'invalid-percent':(value.split('.')[1]?.length>6?'precision':undefined);
    assert.equal(row.reason,reason);
    assert.equal(result.status,reason?'incomplete':correct?'pass':'fail');
    if (!reason) {
      assert.equal(parseFloat(row.evidence.expectedPercent),Number(reference));
      assert.equal(Boolean(row.evidence.pool),Boolean(pool));
    }
    results.push({line,field,value,reference,correct,pooled:Boolean(pool),status:result.status,reason});
  }
}
const summarize = rows => ['pass','fail','incomplete'].map(status=>rows.filter(r=>r.status===status).length);
assert.deepEqual(summarize(results.filter(r=>r.correct)),[9,0,0]);
assert.deepEqual(summarize(results.filter(r=>!r.correct)),[0,30,5]);
assert.deepEqual(summarize(results.filter(r=>r.pooled)),[1,7,0]);
console.log('PASS 44 saved answers to 11 GSM8K questions with hand-derived counts. No model calls.');
console.table([true,false].map(correct=>{
  const rows=results.filter(row=>row.correct===correct);
  const [pass,fail,incomplete]=summarize(rows);
  return {sourceLabel:correct?'correct':'incorrect',answers:rows.length,pass,fail,incomplete};
}));
console.log('Groups only (#459 and #729): 1 pass and 7 flags. See docs/cases/percentages.md for limits.');
console.table(results.filter(r=>r.reason).map(({line,field,value,reason})=>({line,field,value,reason})));
