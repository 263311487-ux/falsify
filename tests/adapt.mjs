import assert from 'node:assert/strict';
import { discover, forecastIncrements } from '../bin/discover.mjs';

const adapt = {expand:'adapt'};
const widen = {expand:true};
const observe = (index,value,source) => ({index,value,source,independent:true,control:'pass'});
const run = (prefix,...events) => discover({version:1,prefix,horizon:8,events});

// The tenth point challenges the original family. Using it to revise the
// representation cannot also count as a successful test of that revision.
const prefix = [3,5,7,9,11,13,15,17,19];
const change = observe(10,22,'fit');
const later = observe(12,28,'later');
const replay = (...events) => run(prefix,...events);
assert.equal(replay(change).status,'conflict');
assert.equal(replay(change,widen).status,'unsupported');
const revision = replay(change,adapt);
assert.deepEqual([revision.status,revision.expanded,revision.adapted],['narrowed',true,true]);
assert.equal(revision.prior.status,'conflict');
assert.deepEqual([revision.fitThrough,revision.confirmed,revision.next],[10,0,11]);
assert.deepEqual(revision.dependencies,['fit']);
assert.deepEqual(revision.refitSources,['fit']);
assert.equal(revision.candidates[0].predictions[10],undefined);
assert.equal(revision.candidates[0].predictions[11],'25');
assert.equal(revision.candidates[0].aliases.length,1);
for (const events of [[adapt],[change,adapt,widen],[change,widen,adapt],
  [change,{expand:'other'}],[change,adapt,change]])
  assert.throws(() => replay(...events));

// Sparse prior data may eliminate rules but never fill a gap or serve as a retest.
const sparse = replay(later,change,adapt);
assert.deepEqual([sparse.fitThrough,sparse.next,sparse.confirmed],[10,11,0]);
assert.deepEqual(sparse.refitSources,['later','fit']);
assert.deepEqual(sparse.dependencies,['fit']);
assert.equal(replay(later,adapt).fitThrough,9);
assert.equal(replay({...later,value:27},change,adapt).status,'conflict');
const checked = replay(change,adapt,later);
assert.deepEqual([checked.confirmed,checked.sources],[1,['fit','later']]);
assert.equal(replay(change,adapt,later,{withdraw:'later'}).confirmed,0);
const revoked = replay(change,adapt,later,{withdraw:'fit'});
assert.deepEqual([revoked.expanded,revoked.adapted,revoked.confirmed],[false,false,0]);
assert.equal(revoked.history[1].reason,'invalid-expansion');
assert.equal(revoked.status,'conflict');
assert.deepEqual(revoked.sources,['later']);
assert.equal(replay(change,adapt,{...later,control:'fail',source:'fit'}).adapted,false);
for (const [override,reason] of [
  [{control:'fail'},'failed-control'], [{control:'unknown'},'unknown-control'],
  [{independent:false},'shared-source'], [{value:null},'missing'],
]) {
  assert.throws(() => replay({...change,...override},adapt));
  const r = replay(change,adapt,{...later,...override});
  assert.deepEqual(r.remaining,revision.remaining);
  assert.deepEqual([r.history[2].reason,r.confirmed],[reason,0]);
}

// Step and digit-width are a single vote until the horizon crosses 99.
const training = [...prefix,22];
const short = forecastIncrements(training,99);
assert.equal(short.length,1);
assert.equal(short[0].aliases.length,1);
assert.equal(short[0].predictions[99],'289');
assert.equal(short[0].predictions[100],undefined);
const long = forecastIncrements(training,1000);
assert.equal(long.length,2);
const step = long.find(h => h.formula.includes('I('));
const digits = long.find(h => h.formula.includes('digits('));
for (let n=11;n<=99;n++) {
  assert.equal(step.predictions[n],short[0].predictions[n]);
  assert.equal(digits.predictions[n],short[0].predictions[n]);
}
assert.deepEqual([step.predictions[100],digits.predictions[100]],['292','293']);
assert.deepEqual([step.predictions[1000],digits.predictions[1000]],['2992','3894']);
for (const [data,end] of [[prefix,9],[prefix,10.5],[prefix,1001],[[1,2],4],
  [[1,2,1e9+1],4],[[1,,3],4],[Array(17).fill(1),18]])
  assert.throws(() => forecastIncrements(data,end));

// Require two full cycles, then test a negative change at the correct phase.
const cycle = [1,3,2,6,8,7,11];
assert.deepEqual(forecastIncrements(cycle.slice(0,-1),10),[]);
assert.deepEqual(forecastIncrements([...cycle,14],10),[]);
const repeated = run(cycle,adapt,observe(9,12,'meter'));
const survivor = repeated.candidates.find(h => h.family==='increments');
assert.deepEqual(repeated.remaining,[survivor.id]);
assert.deepEqual(Object.values(survivor.predictions),['13','12','16','18','17','21','23','22']);
assert.deepEqual(repeated.dependencies,['meter']);
assert.equal(repeated.confirmed,1);

// A partial last step can be a hard cap or a reduced slope, in either direction.
for (const sign of [1,-1]) {
  const capped = [0,7,14,21,28,30].map(x => sign*x);
  const r = run(capped,adapt,observe(7,30*sign,'meter'));
  const cap = r.candidates.find(h => h.family==='saturation');
  assert.deepEqual(Object.values(cap.predictions),Array(8).fill(String(sign*30)));
  assert.equal(r.candidates.find(h => h.family==='increments').predictions[7],String(32*sign));
  assert.deepEqual(r.remaining,[cap.id]);
}

// Independent oracle: all intermediate products here are small exact integers.
// Cover negative non-integral quotients and both directions of rounding.
let tested = 0;
for (const round of [Math.floor,Math.ceil]) for (const start of [-27,27])
  for (let q=2;q<=10;q++) for (let p=1;p<2*q;p++) {
    const data = [start];
    while (data.length<17) data.push(round(data[data.length-1]*p/q));
    const seed = data.slice(0,9);
    if (!run(seed).canExpand) continue;
    const forecasts = run(seed,adapt).candidates.map(h => Object.values(h.predictions));
    assert.ok(forecasts.some(row => row.every((x,i) => x===String(data[9+i])) && row.length===8),
      [round.name,start,p,q].join(' '));
    tested++;
  }
assert.ok(tested>300);
console.log('Adaptation verified: held-out evidence, withdrawal, steps, cycles, caps and '+tested+' signed rounding cases.');
