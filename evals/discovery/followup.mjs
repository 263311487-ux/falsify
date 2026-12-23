// Second paired study. The same frozen solver and rules are used for both
// arms. The observer reveals at most two chosen positions. It never reveals
// either of the two scored positions until the answer is recorded.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { discover } from '../../bin/discover.mjs';
import { chooseObservation } from '../../bin/discover-choice.mjs';

const read = file => readFileSync(new URL(file,import.meta.url),'utf8').replace(/\r\n/g,'\n');
const design = JSON.parse(read('followup/design.json'));
for (const [name,hash] of Object.entries(design.hashes))
  assert.equal(createHash('sha256').update(read(name)).digest('hex'),hash,name);

function run(prefix,stress,query) {
  const n = prefix.length;
  const plan = {version:1,prefix,horizon:6,events:[]};
  const trace = [];
  for (;;) {
    let state = discover(plan);
    if (state.canExpand) {
      plan.events.push({expand:true});
      state = discover(plan);
    }
    const index = chooseObservation(state,n+4,stress);
    const groups = state.candidates.filter(h => state.remaining.includes(h.id));
    if (index === null || trace.length===2) {
      const pairs = groups.map(h => [h.predictions[n+5],h.predictions[n+6]]);
      const unique = new Set(pairs.map(p => p.join(',')));
      return {trace,expanded:state.expanded,status:state.status,answer:unique.size===1 ? pairs[0] : null};
    }
    const forecasts = groups.map(h => h.predictions[index]);
    const value = query(index);
    trace.push({index,forecasts,value});
    plan.events.push({index,value,source:'fixture',control:'pass',independent:true});
  }
}

function compare(path,count) {
  const cases = JSON.parse(read(path+'public.json'));
  const hidden = JSON.parse(read(path+'hidden.json'));
  assert.equal(cases.length,count);
  assert.equal(new Set(cases.map(r => r.id)).size,count);
  const totals = {}, paired = {gained:0,lost:0,tied:0,differentQueries:0};
  const rows = cases.map(({id,prefix}) => {
    const {values} = hidden[id];
    assert.equal(values.length,prefix.length+6);
    assert.ok(values.every(Number.isSafeInteger));
    assert.deepEqual(values.slice(0,prefix.length),prefix);
    const query = index => {
      assert.ok(index>prefix.length && index<=prefix.length+4);
      return String(values[index-1]);
    };
    const baseline = run(prefix,false,query), stress = run(prefix,true,query);
    const target = values.slice(-2).map(String);
    for (const [arm,r] of Object.entries({baseline,stress})) {
      r.verdict = !r.answer ? 'defer' : r.answer.join(',')===target.join(',') ? 'correct' : 'wrong';
      const tally = totals[arm] ??= {correct:0,wrong:0,defer:0,queries:0,expansions:0};
      tally[r.verdict]++;
      tally.queries += r.trace.length;
      tally.expansions += Number(r.expanded);
    }
    const delta = Number(stress.verdict==='correct') - Number(baseline.verdict==='correct');
    paired[delta>0?'gained':delta<0?'lost':'tied']++;
    if (stress.trace.map(e => e.index).join()!==baseline.trace.map(e => e.index).join()) paired.differentQueries++;
    return {id,baseline,stress,target};
  });
  return {totals,paired,improved:totals.stress.wrong<totals.baseline.wrong &&
    totals.stress.correct>=totals.baseline.correct,rows};
}
const replay = compare('',12);
const fresh = compare('followup/',20);
const report = {replay,fresh};
if (process.argv.includes('--json')) console.log(JSON.stringify(report,null,2));
else console.log('Paired retest',fresh.totals, fresh.paired, 'met criterion',fresh.improved);
