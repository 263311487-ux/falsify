// Finite comparison of adaptive and fixed probes. See measure.md for the design.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import {
  initial,probes,validation,scoring,combinations,inside,stress,read,lock,score
} from './measure-core.mjs';

// Search all batches before observing an individual target. Every answer is
// between -7 and +7 on traces of length <= 4, so each fits in one base-16 digit.
function selectBatch() {
  const predictions=inside.map(rule=>{
    const [a,b]=initial.map(t=>read(rule,t)+8);
    return {start:a*16+b,values:probes.map(t=>read(rule,t)+8)};
  });
  let checked=0,best;
  for (const [i,j,k] of combinations(probes.map((_,i)=>i),3)) {
    checked++;
    const groups=new Map();
    let largest=0,squares=0;
    for (const {start,values} of predictions) {
      const key=((start*16+values[i])*16+values[j])*16+values[k];
      const prev=groups.get(key)??0;
      groups.set(key,prev+1);
      squares+=2*prev+1;
      largest=Math.max(largest,prev+1);
    }
    if (!best || largest<best.largest || (largest===best.largest && squares<best.squares))
      best={largest,squares,traces:[probes[i],probes[j],probes[k]]};
  }
  assert.equal(checked,3276);
  return {checked,...best};
}

function study(targets,batch) {
  const schedules={shortlex:probes.slice(0,3),adaptive:null,batch};
  const totals={};
  for (const arm of Object.keys(schedules))
    totals[arm]={correct:0,wrong:0,defer:0,fallback:0};
  const paired={shortlex:{},batch:{}};
  const cases=targets.map(target=>{
    const row={target,initial:initial.map(t=>read(target,t))};
    for (const [arm,schedule] of Object.entries(schedules)) {
      const result=score(target,lock(target,schedule));
      row[arm]=result;
      totals[arm][result.outcome]++;
      totals[arm].fallback+=result.fallback;
    }
    for (const [arm,counts] of Object.entries(paired)) {
      const pair=row[arm].outcome+'->'+row.adaptive.outcome;
      counts[pair]=(counts[pair]??0)+1;
    }
    return row;
  });
  const {shortlex,adaptive}=totals;
  const improved=adaptive.correct>shortlex.correct && adaptive.wrong<=shortlex.wrong;
  return {summary:{subjects:cases.length,totals,paired,improved},cases};
}

assert.deepEqual([new Set(inside).size,new Set(stress).size,scoring.length],[232,208,95]);
const batch=selectBatch();
const family=study(inside,batch.traces);
const outside=study(stress,batch.traces);
const summary={batch,validation,family:family.summary,stress:outside.summary};
const detailed={summary,family:family.cases,stress:outside.cases};
if (process.argv.includes('--check')) {
  const text=readFileSync(new URL('./measure.md',import.meta.url),'utf8').replace(/\r\n/g,'\n');
  assert.equal(createHash('sha256').update(text.split('## Results')[0]).digest('hex'),
    'f8c3ba0a52e781e4041fa632d738377d83952744a14bb188ff66aa399780007e');
  assert.deepEqual(batch,{checked:3276,largest:1,squares:232,traces:['A','AA','BBB']});
  for (const [s,expected,improved] of [
    [summary.family,[[130,0,102],[232,0,0],[232,0,0]],true],
    [summary.stress,[[0,80,128],[0,84,124],[0,72,136]],false]
  ]) {
    assert.deepEqual(['shortlex','adaptive','batch'].map(arm=>{
      const {correct,wrong,defer}=s.totals[arm];
      return [correct,wrong,defer];
    }),expected);
    assert.equal(s.improved,improved);
  }
  assert.deepEqual(summary.stress.paired.shortlex,{
    'defer->defer':112,'wrong->wrong':68,'defer->wrong':16,'wrong->defer':12
  });
  const failure=detailed.stress.find(r=>r.target==='+BBB+BB');
  assert.equal(failure.shortlex.outcome,'defer');
  assert.equal(failure.batch.outcome,'defer');
  assert.equal(failure.adaptive.rule,'+BB');
  assert.deepEqual(failure.adaptive.witness,{trace:'AABBB',forecast:2,value:3});
  console.log('PASS three schedules on 232 in-family and 208 stress cases, including a false survivor');
} else console.log(JSON.stringify(process.argv.includes('--json') ? detailed : summary,null,2));
