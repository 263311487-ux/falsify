// Post hoc check on the first study, plus a longer-pattern stress set.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { designMeasurement } from '../../bin/measure.mjs';
import { initial, inside, stress, longer, read, lock, score } from './measure-core.mjs';

function follow(target) {
  const base=lock(target,null);
  if (!base.rule || base.prediction!==base.actual) return {target,before:'defer',fixed:'defer',matched:'defer'};
  // Preserve exactly the initial choice, without refitting on validation.
  const records=initial.map(trace=>({trace,value:read(target,trace)})).concat(base.readings);
  const plan={version:1,alphabet:'AB',records,events:[],challenge:[]};
  const proposed=designMeasurement(plan);
  assert.deepEqual(proposed.prior.candidates,[base.rule]);
  const fixed=['AAAAAAAA','AAAAAAAB'];
  const matched=proposed.challenge.traces;
  const trials=[fixed,matched].map(traces=>traces.map(trace=>({trace,prediction:read(base.rule,trace)})));
  for (const trial of trials) for (const row of trial) row.value=read(target,row.trace);
  plan.challenge=trials[1].map(({trace,value})=>({trace,value,control:'pass'}));
  const result=designMeasurement(plan);
  assert.ok(trials[1].every(row=>row.prediction===result.challenge.prediction));
  const before=score(target,base).outcome;
  const outcome=trial=>trial.every(r=>r.prediction===r.value)?before:'defer';
  assert.equal(result.status==='challenge-matched',outcome(trials[1])!== 'defer');
  return {target,before,fixed:outcome(trials[0]),matched:outcome(trials[1]),
    rule:base.rule,split:result.challenge.split,trials};
}

const cases={family:inside.map(follow),triples:stress.map(follow),quadruples:longer.map(follow)};
const summary={};
for (const [key,rows] of Object.entries(cases)) {
  const counts={};
  for (const arm of ['before','fixed','matched'])
    counts[arm]=['correct','wrong','defer'].map(outcome=>rows.filter(r=>r[arm]===outcome).length);
  counts.split=rows.filter(r=>r.split).length;
  summary[key]=counts;
}
if (process.argv.includes('--check')) {
  const text=readFileSync(new URL('./blind-pairs.md',import.meta.url),'utf8').replace(/\r\n/g,'\n');
  assert.equal(createHash('sha256').update(text.split('## Results')[0]).digest('hex'),
    'fb0d1310c671a92958199b0982230f25df081217fe4db83e4be897dca82b7bdc');
  assert.deepEqual(summary,{
    family:{before:[232,0,0],fixed:[232,0,0],matched:[232,0,0],split:0},
    triples:{before:[0,84,124],fixed:[0,60,148],matched:[0,0,208],split:84},
    quadruples:{before:[0,312,104],fixed:[0,264,152],matched:[0,144,272],split:144}
  });
  const missed=cases.quadruples.find(r=>r.target==='+AAAA+A');
  assert.equal(missed.fixed,'defer');
  assert.equal(missed.matched,'wrong');
  console.log('PASS matched-pair checks on single, pair, triple and quadruple counts');
} else console.log(JSON.stringify(process.argv.includes('--json') ? {summary,cases} : summary,null,2));
