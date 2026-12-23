// One decision per case. Do not pass a hidden value to the solver before
// choosing its index. The last two positions are reserved for scoring.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { discover } from '../../bin/discover.mjs';

const read = name => readFileSync(new URL(name,import.meta.url),'utf8').replace(/\r\n/g,'\n');
const design = JSON.parse(read('design.json'));
for (const [file,expected] of Object.entries(design.hashes)) {
  assert.equal(createHash('sha256').update(read(file)).digest('hex'),expected,file);
}
const cases = JSON.parse(read('public.json'));
const hidden = JSON.parse(read('hidden.json'));
assert.equal(cases.length,12);
assert.equal(new Set(cases.map(c => c.id)).size,12);

function trial(prefix,arm,observe) {
  const n = prefix.length;
  const plan = {version:1,prefix,horizon:6,events:[]};
  const trace = [];
  let state = discover(plan);
  for (let used=0; ; ) {
    if (state.canExpand) {
      trace.push({expand:true,previous:state.status});
      plan.events.push({expand:true});
      state = discover(plan);
    }
    if (!state.remaining.length || used===2) break;
    const ranked = state.ranking.filter(r => r.index<=n+4);
    const index = arm==='active' ? ranked[0].index : n+used+1;
    const forecasts = state.candidates.filter(h => state.remaining.includes(h.id))
      .map(h => h.predictions[index]);
    const value = observe(index);
    trace.push({index,forecasts,value});
    plan.events.push({index,value,source:'fixture',control:'pass',independent:true});
    state = discover(plan);
    used++;
  }
  const remaining = state.candidates.filter(h => state.remaining.includes(h.id));
  const forecasts = remaining.map(h => [h.predictions[n+5],h.predictions[n+6]]);
  const unique = new Set(forecasts.map(pair => pair.join(',')));
  return {trace,status:state.status,groups:remaining.length,expanded:state.expanded,
    answer:unique.size===1 ? forecasts[0] : null};
}

const totals = {};
const rows = cases.map(({id,prefix}) => {
  const {values} = hidden[id];
  const n = prefix.length;
  assert.equal(values.length,n+6);
  assert.deepEqual(values.slice(0,n),prefix);
  assert.ok(values.every(Number.isSafeInteger));
  const observe = index => {
    assert.ok(index>n && index<=n+4);
    return String(values[index-1]);
  };
  const arms = {active:trial(prefix,'active',observe),earliest:trial(prefix,'earliest',observe)};
  const target = values.slice(-2).map(String);
  for (const [arm,r] of Object.entries(arms)) {
    const tally = totals[arm] ??= {correct:0,wrong:0,defer:0,queries:0,expansions:0};
    r.verdict = !r.answer ? 'defer' : r.answer.join(',')===target.join(',') ? 'correct' : 'wrong';
    tally[r.verdict]++;
    tally.queries += r.trace.filter(e => e.index).length;
    tally.expansions += Number(r.expanded);
  }
  return {id,...arms,target};
});
const paired = {gained:0,lost:0,tied:0,differentQueries:0};
for (const r of rows) {
  const delta = Number(r.active.verdict==='correct') - Number(r.earliest.verdict==='correct');
  paired[delta>0?'gained':delta<0?'lost':'tied']++;
  if (r.active.trace.map(e => e.index).join()!==r.earliest.trace.map(e => e.index).join()) paired.differentQueries++;
}
const report = {cases:rows.length,totals,paired,improved:paired.gained>paired.lost,rows};
if (process.argv.includes('--json')) console.log(JSON.stringify(report,null,2));
else console.log('Discovery · held-out pairs · ' + JSON.stringify({totals,paired}));
