// Check the shared browser/CLI demonstration with an independent byte
// count. The inputs are constructed and use a known boundary.
import assert from 'node:assert/strict';
import { discover } from '../bin/discover.mjs';
import { runBytes } from '../bin/discover-bytes.mjs';

const report = runBytes(discover);
const {cycling,ascending,revision} = report;
assert.equal(report.contrast,100);
assert.match(report.formulas[0],/I\(n≥10\)/);
assert.match(report.formulas[1],/digits/);
for (const scenario of [cycling,ascending]) {
  const {plan,rule,trials,state} = scenario;
  const measured = n => Buffer.byteLength(JSON.stringify(
    Array.from({length:n}, (_,i) => scenario === ascending ? i+1 : (i%9)+1)), 'utf8');
  assert.deepEqual(plan.prefix,[3,5,7,9,11]);
  assert.deepEqual(state.sources,['local-json']);
  for (const {index,predicted,observed} of trials) {
    assert.equal(predicted,rule.predictions[index]);
    assert.equal(observed,String(measured(index)));
  }
  assert.deepEqual(discover(plan),state);
}
assert.deepEqual(ascending.rule.predictions, cycling.rule.predictions);
assert.equal(cycling.state.confirmed, 8);
assert.equal(cycling.state.status, 'narrowed');
assert.ok(cycling.trials.every(t => t.predicted === t.observed));
assert.deepEqual(ascending.trials.slice(0,4), cycling.trials.slice(0,4));
assert.deepEqual(ascending.trials.map(t => t.index), [6,7,8,9,10]);
assert.deepEqual(ascending.trials[4], {index:10, predicted:'21', observed:'22', status:'conflict'});
assert.equal(ascending.state.expanded, true);
assert.equal(ascending.state.status, 'unsupported');
assert.equal(ascending.state.confirmed, 0);
assert.equal(ascending.state.next, null);
assert.deepEqual(revision.map(r => r.index),[11,12,13,99,100,101]);
assert.deepEqual(revision.map(r => r.observed),[25,28,31,289,293,297]);
for (const r of revision) {
  assert.equal(r.observed, Buffer.byteLength(JSON.stringify(Array.from({length:r.index}, (_,i) => i+1))));
  assert.equal(r.digits,r.observed);
  assert.equal(r.patch===r.observed,r.index<100);
}
if (process.argv.includes('--json')) {
  console.log(JSON.stringify({runtime:process.version,...report},null,2));
} else {
  console.log('PASS local JSON bytes. Cycling 1..9 matched 8/8. Ascending IDs matched four, then at 10 gave 22 vs 21.');
  console.log('At 100 the patch predicted 292 bytes. The width rule predicted 293 and measured 293.');
}
