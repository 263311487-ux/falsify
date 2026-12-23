// Retrospective control on the same public cases as run.mjs. Both solvers
// receive both readings, even in the absence of a candidate forecast.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { discover as original } from '../solver-0.15.0.mjs';
import { discover } from '../../../bin/discover.mjs';

const read = name => JSON.parse(readFileSync(new URL(name,import.meta.url),'utf8'));
const sample = read('public.json'), hidden = read('hidden.json');
assert.equal(sample.length,20);
assert.equal(new Set(sample.map(c => c.id)).size,20);
assert.equal(Object.keys(hidden).length,20);

function predict(solve,expand,prefix,observe) {
  const n = prefix.length;
  const plan = {version:1,prefix,horizon:6,events:[]};
  const trace = [];
  let expandedAfter = null;
  function fit() {
    const state = solve(plan);
    if (!state.canExpand) return state;
    assert.equal(expandedAfter,null);
    assert.equal(state.remaining.length,0);
    expandedAfter = trace.length;
    plan.events.push({expand});
    const refit = solve(plan);
    assert.ok(refit.expanded);
    assert.equal(refit.confirmed,0);
    return refit;
  }
  const survivors = state => state.candidates.filter(h => state.remaining.includes(h.id));
  let state = fit();
  for (const index of [n+1,n+4]) {
    const forecasts = survivors(state).map(h => h.predictions[index]);
    const value = observe(index);
    trace.push({index,forecasts,value});
    plan.events.push({index,value,source:'fixture',control:'pass',independent:true});
    state = fit();
  }
  assert.deepEqual(state.history.filter(e => e.used).map(e => e.index),[n+1,n+4]);
  assert.deepEqual(state.sources,['fixture']);
  const groups = survivors(state);
  const pairs = groups.map(h => [h.predictions[n+5],h.predictions[n+6]]);
  const unanimous = new Set(pairs.map(pair => pair.join(','))).size === 1;
  assert.equal(state.confirmed,groups.length ? trace.length-(expandedAfter ?? 0) : 0);
  return {trace,status:state.status,expanded:state.expanded,expandedAfter,confirmed:state.confirmed,
    families:[...new Set(groups.map(h => h.family))],
    answer:unanimous && state.confirmed>0 ? pairs[0] : null};
}

const totals = {};
const rows = sample.map(({id,prefix}) => {
  const n = prefix.length;
  const {values} = hidden[id];
  assert.ok(n>=8 && n<=12 && values.length===n+6 && values.every(Number.isSafeInteger));
  assert.deepEqual(values.slice(0,n),prefix);
  const observe = index => {
    assert.ok(index===n+1 || index===n+4);
    return String(values[index-1]);
  };
  const baseline = predict(original,true,prefix,observe);
  const adapt = predict(discover,'adapt',prefix,observe);
  const exposure = r => r.trace.map(({index,value}) => [index,value]);
  assert.deepEqual(exposure(baseline),exposure(adapt));
  const target = values.slice(-2).map(String);
  for (const [arm,r] of Object.entries({baseline,adapt})) {
    const tally = totals[arm] ??= {correct:0,wrong:0,defer:0,queries:0,expansions:0};
    r.verdict = !r.answer ? 'defer' : r.answer.join(',')===target.join(',') ? 'correct' : 'wrong';
    tally[r.verdict]++;
    tally.queries += r.trace.length;
    tally.expansions += Number(r.expanded);
  }
  return {id,baseline,adapt,target};
});
for (const tally of Object.values(totals)) {
  assert.equal(tally.queries,2*sample.length);
  assert.equal(tally.correct+tally.wrong+tally.defer,sample.length);
}
const changed = rows.filter(r => r.baseline.verdict!==r.adapt.verdict).map(r => r.id);
const improved = totals.adapt.correct>totals.baseline.correct && totals.adapt.wrong<=totals.baseline.wrong;
console.log(JSON.stringify({retrospective:true,offsets:[1,4],totals,improved,changed,rows},null,2));
