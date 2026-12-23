import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const path = name => fileURLToPath(new URL('../evals/discovery/' + name, import.meta.url));
const lf = text => text.replace(/\r\n/g, '\n');
const read = name => lf(readFileSync(path(name), 'utf8'));
function replay(script, frozen) {
  const output = execFileSync(process.execPath, [path(script), '--json'], {encoding:'utf8'});
  assert.equal(lf(output), read(frozen), frozen);
  return JSON.parse(output);
}

// These two inputs were pinned after collection. The follow-up design hashes
// public.json and hidden.json in the original replay directory.
for (const [file, hash] of Object.entries({
  'followup/public.json':'47ebc3ea5a37ec0c659a00dfd21a436528636ced758cf2520da8fefe9680cd11',
  'followup/hidden.json':'c296c118f7a96c7ae4676aba137202400959a055e2cde0641ad5bf0c9c3ffa1e'
})) assert.equal(createHash('sha256').update(read(file)).digest('hex'), hash, file);

const first = replay('replay.mjs', 'first.json');
const {replay:control, fresh} = replay('followup.mjs', 'followup/first.json');
const original = {correct:8, wrong:1, defer:3, queries:21, expansions:4};
assert.deepEqual(first.totals, {active:original, earliest:original});
assert.deepEqual(first.paired, {gained:0, lost:0, tied:12, differentQueries:0});
assert.equal(first.improved, false);
assert.deepEqual(control.totals, {
  baseline:original, stress:{correct:8, wrong:0, defer:4, queries:21, expansions:5}
});
assert.deepEqual(fresh.totals, {
  baseline:{correct:6, wrong:2, defer:12, queries:31, expansions:13},
  stress:{correct:6, wrong:0, defer:14, queries:31, expansions:15}
});

// The same baseline must reproduce each earlier decision, even when the
// follow-up trace omits expansion markers and the candidate count.
for (const [i, {id, target, active}] of first.rows.entries()) {
  const {groups, trace, ...rest} = active;
  const row = control.rows[i];
  assert.equal(row.id, id);
  assert.deepEqual(row.target, target);
  assert.deepEqual(row.baseline, {...rest, trace:trace.filter(t => !t.expand)}, id);
}

for (const [report, dir, count] of [[control, '', 12], [fresh, 'followup/', 20]]) {
  assert.equal(report.improved, true);
  assert.deepEqual(report.paired, {gained:0, lost:0, tied:count, differentQueries:8});
  const cases = JSON.parse(read(dir+'public.json'));
  const hidden = JSON.parse(read(dir+'hidden.json'));
  if (dir) {
    const twins = cases.flatMap((a,i) => cases.slice(i+1)
      .filter(b => a.prefix.join()===b.prefix.join()).map(b => [a.id,b.id]));
    assert.deepEqual(twins,[['N02','N13'],['N04','N16'],['N07','N19'],['N10','N15']]);
    for (const [a,b] of twins) {
      assert.notDeepEqual(hidden[a].values.slice(-2),hidden[b].values.slice(-2));
      const left = report.rows.find(r => r.id===a), right = report.rows.find(r => r.id===b);
      for (const arm of ['baseline','stress']) {
        assert.equal(left[arm].trace[0]?.index,right[arm].trace[0]?.index);
        assert.deepEqual(left[arm].trace[0]?.forecasts,right[arm].trace[0]?.forecasts);
      }
    }
  }
  assert.equal(report.rows.length, count);
  for (const [i, {id, baseline, stress, target}] of report.rows.entries()) {
    assert.equal(id, cases[i].id);
    const n = cases[i].prefix.length;
    const {values} = hidden[id];
    assert.deepEqual(target, values.slice(-2).map(String));
    assert.deepEqual(stress.trace[0], baseline.trace[0], id);
    assert.equal(stress.trace.length, baseline.trace.length, id);
    assert.equal(stress.verdict, baseline.verdict === 'wrong' ? 'defer' : baseline.verdict, id);
    for (const {trace} of [baseline, stress]) {
      assert.ok(trace.length <= 2 && new Set(trace.map(t => t.index)).size === trace.length, id);
      for (const {index, value} of trace) {
        assert.ok(index > n && index <= n+4, id);
        assert.equal(value, String(values[index-1]), id);
      }
    }
  }
}
const initial = replay('adapt/run.mjs','adapt/first.json');
const matched = replay('adapt/matched.mjs','adapt/matched.json');
const indistinguishable = JSON.parse(read('adapt/hidden.json'));
const [left,right] = ['T05','T17'].map(id=>indistinguishable[id].values);
assert.deepEqual(left.slice(0,-2),right.slice(0,-2));
assert.notDeepEqual(left.slice(-2),right.slice(-2));
assert.equal(matched.retrospective,true);
assert.deepEqual(matched.offsets,[1,4]);
for (const r of [initial,matched]) {
  assert.deepEqual(r.changed,['T02','T04','T07','T08','T10','T12','T18']);
  assert.equal(r.improved,true);
  assert.deepEqual(r.totals.baseline,{correct:8,wrong:0,defer:12,queries:r===initial?19:40,expansions:13});
  assert.deepEqual(r.totals.adapt,{correct:15,wrong:0,defer:5,queries:r===initial?33:40,expansions:13});
  for (const row of r.rows) {
    for (const arm of [row.baseline,row.adapt]) {
      assert.ok(arm.trace.length<=2);
      if (arm.answer) assert.ok(arm.confirmed>0);
    }
    if (r.changed.includes(row.id)) assert.deepEqual([row.baseline.verdict,row.adapt.verdict],['defer','correct']);
    if (r===matched) assert.deepEqual(row.adapt.trace.map(t=>[t.index,t.value]),row.baseline.trace.map(t=>[t.index,t.value]));
  }
}
console.log('PASS three discovery studies and a matched exposure replay');
