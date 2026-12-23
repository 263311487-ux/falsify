// Run with Node.js 16+ from the repository. Simulated readings only.
// This reuses the released preview's unmodified scorer, questions and review.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { explore } from '../bin/explore.mjs';
import { questions, observationForm, sealPlan, scoreTrial } from '../bin/trial.mjs';

const file = n => JSON.parse(readFileSync(new URL('../docs/trial/'+n+'.json',import.meta.url),'utf8'));
const plan = file('alarm');
const review = file('alarm-review');
assert.deepEqual(sealPlan(plan),file('alarm-seal'));
const sheet = questions(plan);
const decide = t => t >= 80 ? 'fail' : 'pass'; // fail means the alarm sounded
const displayed = sheet.rows.map(r=>Number.parseInt(r.input,10));
assert.deepEqual(displayed,[79,80,81]);

// Hold the entire visible trace fixed. Vary the relation between the
// displayed reading and the physical temperature in the simulation.
function simulate(offset) {
  const trace = observationForm(sheet);
  const events = displayed.map((reading,i)=>{
    const temperature = reading-offset;
    const actual = decide(reading);
    trace.rows[i].actual = actual;
    return {temperature,reading,alarm:actual==='fail',missed:temperature>=80 && actual==='pass'};
  });
  const report=scoreTrial(plan,trace,review);
  return {offset,events,report};
}
const a = simulate(0), b = simulate(-2);
assert.deepEqual(a.report,b.report);
assert.equal(a.report.summary.matched,3);
assert.equal(a.report.status,'pass');
assert.deepEqual([a,b].map(x=>x.events.filter(r=>r.missed).length),[0,1]);

const example = name => JSON.parse(readFileSync(new URL('../docs/explore/'+name+'.json',import.meta.url)));
const alarm = example('alarm');
const check = (...observations) => explore({ ...alarm, observations });
const observe = (test,value,control='pass') => ({test,value,control});
const attempts = {
  sameRecord: check(observe('reread',[79,79])),
  below: check(observe('reference',[78.8,79.2])),
  missed: check(example('independent')),
  coarse: check(example('ambiguous')),
  noReading: check(observe('reference',null)),
  unreliable: check(observe('reference',[81,81],'fail')),
  outside: check(example('unexpected')),
  withdrawn: check(example('independent'), {withdraw:'probe'}),
  fresh: explore({...example('fresh'), observations:[example('heldout')]})
};
for (const key of ['sameRecord','coarse','noReading','unreliable']) {
  assert.deepEqual(attempts[key].remaining, ['accurate','low']);
  assert.equal(attempts[key].next,key === 'sameRecord' ? 'reference' : 'repeat');
}
assert.deepEqual(attempts.below.remaining,['accurate']);
assert.deepEqual(attempts.missed.remaining,['low']);
assert.deepEqual(attempts.missed.dependencies,['probe']);
assert.equal(attempts.outside.status,'conflict');
assert.equal(attempts.below.target.decision,'below');
assert.equal(attempts.coarse.target.decision,'unknown');
assert.equal(attempts.outside.target.decision,'reached');
assert.equal(attempts.withdrawn.target.decision,'unknown');
assert.deepEqual(attempts.withdrawn.remaining,['accurate','low']);
assert.deepEqual(attempts.fresh.remaining,['persistent']);
assert.deepEqual(attempts.fresh.dependencies,['lab']);
if (process.argv.includes('--json')) {
  console.log(JSON.stringify({simulation:true,matchingReports:true,worlds:[a,b],attempts},null,2));
} else {
  console.log('PASS identical 3/3 alarm reports, opposite threshold answers, independent probe, failed controls and revised simulation');
}
