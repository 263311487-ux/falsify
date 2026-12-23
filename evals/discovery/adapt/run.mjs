// Paired exact forecasting. Withhold two targets. No metadata in the solver.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { discover } from '../../../bin/discover.mjs';
import { chooseObservation } from '../../../bin/discover-choice.mjs';

const read = name => readFileSync(new URL(name,import.meta.url),'utf8').replace(/\r\n/g,'\n');
const design = JSON.parse(read('design.json'));
for (const [name,digest] of Object.entries(design.hashes))
  assert.equal(createHash('sha256').update(read(name)).digest('hex'),digest,name);

function predict(prefix,expand,observe) {
  const n = prefix.length;
  const plan = {version:1,prefix,horizon:6,events:[]};
  const trace = [];
  let state = discover(plan);
  for (;;) {
    if (state.canExpand) {
      plan.events.push({expand});
      state = discover(plan);
    }
    const groups = state.candidates.filter(h => state.remaining.includes(h.id));
    const index = chooseObservation(state,n+4,true);
    if (index === null || trace.length === 2) {
      const pairs = groups.map(h => [h.predictions[n+5],h.predictions[n+6]]);
      const unanimous = new Set(pairs.map(pair=>pair.join(','))).size===1;
      return {trace,status:state.status,expanded:state.expanded,confirmed:state.confirmed,
        families:[...new Set(groups.map(h=>h.family))],
        answer:unanimous && state.confirmed>0 ? pairs[0] : null};
    }
    const forecasts = groups.map(h=>h.predictions[index]);
    const value = observe(index);
    trace.push({index,forecasts,value});
    plan.events.push({index,value,source:'fixture',control:'pass',independent:true});
    state=discover(plan);
  }
}

const sample=JSON.parse(read('public.json')), hidden=JSON.parse(read('hidden.json'));
assert.equal(sample.length,20);
assert.equal(new Set(sample.map(c=>c.id)).size,20);
assert.equal(Object.keys(hidden).length,20);
const totals={};
const rows=sample.map(({id,prefix})=>{
  const n=prefix.length;
  const {values}=hidden[id];
  assert.ok(n>=8 && n<=12 && values.length===n+6 && values.every(Number.isSafeInteger));
  assert.deepEqual(values.slice(0,n),prefix);
  const observe=index=>{
    assert.ok(index>n && index<=n+4);
    return String(values[index-1]);
  };
  const baseline=predict(prefix,true,observe), adapt=predict(prefix,'adapt',observe);
  const target=values.slice(-2).map(String);
  for (const [arm,r] of Object.entries({baseline,adapt})) {
    const tally=totals[arm] ??= {correct:0,wrong:0,defer:0,queries:0,expansions:0};
    r.verdict=!r.answer?'defer':r.answer.join(',')===target.join(',')?'correct':'wrong';
    tally[r.verdict]++;
    tally.queries+=r.trace.length;
    tally.expansions+=Number(r.expanded);
  }
  return {id,baseline,adapt,target};
});
const changed=rows.filter(r=>r.baseline.verdict!==r.adapt.verdict).map(r=>r.id);
const improved=totals.adapt.correct>totals.baseline.correct && totals.adapt.wrong<=totals.baseline.wrong;
console.log(JSON.stringify({totals,improved,changed,rows},null,2));
