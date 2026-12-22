import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { auditPlan, evaluateControls } from '../bin/audit.mjs';
import { mutationPlan, mutationStudy, candidatePair, renderMutations } from '../bin/mutate.mjs';

const path = name => fileURLToPath(new URL('../'+name,import.meta.url));
const fixture = (name,hash) => {
  const data = JSON.parse(readFileSync(path('docs/audit/'+name+'.json'),'utf8'));
  assert.equal(createHash('sha256').update(JSON.stringify(data)).digest('hex'),hash);
  return data;
};
const study = mutationStudy();
assert.equal(study.status,'pass');
assert.equal(study.baseline.controls.length,48);
assert.equal(study.before,1);
assert.equal(study.after,5);
assert.deepEqual(study.variants.map(v=>[v.id,v.steps,v.witness.classification]),[
  ['float',27,'falseAlarm'],['ties',4,'falseAlarm'],['source',0,'missed'],
  ['points',18,'falseAlarm'],['fifth',8,'missed'],
]);
assert.equal(study.additions.length,8);
const revised = mutationPlan(study);
assert.deepEqual(revised.slice(0,48),auditPlan());
assert.equal(revised.length,56);
assert.ok(revised.every(r=>!('actual' in r || 'classification' in r || 'reason' in r)));
const revisited = mutationStudy(revised);
assert.equal(revisited.before,5);
assert.equal(revisited.after,5);
assert.deepEqual(revisited.additions,[]);
assert.equal(revisited.baseline.status,'pass');
assert.deepEqual(revisited.baseline.summary,study.replay);
assert.deepEqual(mutationPlan(revisited),revised);
assert.equal(study.replay.accepted,25);
assert.equal(study.replay.detected,25);
assert.equal(study.replay.abstained,6);
for (const variant of study.variants) {
  const hit = revised.find(r => r.id === variant.witness.id);
  assert.equal(hit.input,variant.witness.input);
  assert.notEqual(hit.expected,variant.witness.actual);
  assert.equal(variant.replay,'exposed');
  for (let i=1; i<=32; i++) {
    const pair = candidatePair(variant.id,i);
    assert.deepEqual(pair.map(r=>r.expected),['pass','fail']);
    assert.equal(evaluateControls(pair).status,'pass');
  }
}
for (const [budget,n] of [[0,1],[1,1],[3,1],[4,2],[7,2],[8,3],[17,3],[18,4],[26,4],[27,5],[32,5]]) {
  const result = mutationStudy(undefined,budget);
  assert.equal(result.status,n===5?'pass':'incomplete');
  assert.equal(result.after,n);
  assert.equal(result.additions.length,2*(n-1));
  assert.ok(result.variants.every(v=>v.steps<=budget));
}
for (const n of [-1,1.5,33,'10',null,NaN]) {
  assert.throws(()=>mutationStudy(undefined,n));
  assert.throws(()=>candidatePair('float',n));
}
assert.throws(()=>candidatePair('other',2));
assert.throws(()=>candidatePair('float',0));
const prefix = 'Last week 10 of 100 requests failed. This week 8 of 100 requests failed. ';
const unsupported = ['Failures fell by 20%.','Failures fell by 30%.',
  'Failures fell by 20 percentage points.','Failures fell a fifth.'].map((suffix,i)=>({
  id:'unit'+i,checker:'review',input:prefix+suffix,expected:['pass','fail','incomplete','incomplete'][i],
}));
assert.equal(mutationStudy(unsupported,0).after,0);
assert.equal(mutationStudy(unsupported,1).status,'incomplete');
assert.ok(mutationStudy(unsupported,0).variants.every(v=>v.before === 'untested'));
const namedTies = [13,12].map((n,i)=>({id:'tie'+i,checker:'scan',input:'rate: 1/8 ('+n+'%)',
  expected:i?'fail':'pass',evidence:'rate 1/8'}));
assert.equal(mutationStudy(namedTies,0).variants.find(v=>v.id==='ties').before,'exposed');
assert.deepEqual(study.variants.map(v=>v.before),['survived','untested','exposed','untested','untested']);
assert.ok(study.variants.every(v=>v.replayExercises>=1));

// Keep the separate sets frozen. The 18 phrases are nine translated pairs.
const words = fixture('words','e9cbd57fc4a42cab77aad0c0405de4da40191292009b5ce329dd7f2c42f81efb');
const tested = evaluateControls(words);
assert.equal(tested.status,'pass');
assert.deepEqual([tested.summary.detected,tested.summary.accepted,tested.summary.abstained],[6,6,6]);
assert.deepEqual(tested.controls.filter(r=>r.reason).map(r=>r.reason),
  ['unsupported','unsupported','zero-base','zero-base','unsupported','unsupported']);
const holdout = fixture('holdout','c2089b666903a59111cdfa728f55857ba9c67bba833a299b20b0d4dd98f3aecd');
const separate = mutationStudy(holdout);
assert.equal(separate.baseline.controls.length,10);
assert.equal(separate.status,'pass');
assert.equal(separate.before,5);
assert.equal(separate.additions.length,0);
assert.ok(holdout.every(r=>revised.every(s=>r.input!==s.input)));

const comparison = auditPlan().slice(0,2);
assert.equal(mutationStudy(comparison).variants.length,1);
const invalid = mutationStudy([comparison[0],{...comparison[1],expected:'pass'}]);
assert.equal(invalid.reason,'baseline');
assert.equal(invalid.status,'fail');
assert.equal(invalid.variants.length,0);
assert.equal(mutationStudy([comparison[0]]).status,'incomplete');
const withDuplicate = [...comparison,candidatePair('float',27)[0]];
const unique = mutationStudy(withDuplicate);
assert.equal(unique.before,1);
assert.equal(unique.additions.length,0);
const collision = [{...comparison[0],id:'probe-float-27-1'},comparison[1]];
const renamed = mutationStudy(collision);
assert.equal(renamed.additions[1].id,'probe-float-27-1-1');
assert.equal(evaluateControls(mutationPlan(renamed)).status,'pass');

// If a plan is full, keep the candidate visible but do not credit the replay.
const full = Array.from({length:100},(_,i)=>({
  id:'id'+i,checker:'check',input:i+'/100 = '+(i+(i%2))+'/100',expected:i%2?'fail':'pass',
}));
const stuck = mutationStudy(full);
assert.equal(stuck.status,'incomplete');
assert.equal(stuck.after,0);
assert.equal(stuck.variants[0].after,'capacity');
assert.equal(stuck.variants[0].replay,'survived');
assert.equal(stuck.additions.length,0);
assert.match(renderMutations(stuck),/Plan full/);
const padded = comparison.map((r,i)=>i ? r : {...r,input:' '.repeat(65200)+r.input});
assert.ok(Buffer.byteLength(JSON.stringify(padded)) < 65536);
assert.equal(mutationStudy(padded).variants[0].after,'capacity');

function cli(args,code,input) {
  const r = spawnSync(process.execPath,[path('bin/falsify-skill.mjs'),...args],
    {encoding:'utf8',input,timeout:15000});
  assert.equal(r.status,code,r.error?.message || r.stderr || r.stdout);
  return r;
}
assert.match(cli(['--mutate','--help'],0).stdout,/--steps/);
assert.equal(cli(['--mutate'],0).stdout.trim(),renderMutations(study));
assert.deepEqual(JSON.parse(cli(['--mutate','--json'],0).stdout),study);
assert.deepEqual(JSON.parse(cli(['--mutate','--steps','1','--json'],2).stdout),mutationStudy(undefined,1));
const saved = cli(['--mutate','--plan'],0).stdout;
assert.deepEqual(JSON.parse(saved),revised);
assert.deepEqual(JSON.parse(cli(['--mutate','--json'],0,saved).stdout),revisited);
assert.equal(JSON.parse(cli(['--audit','--json'],0,saved).stdout).status,'pass');
assert.equal(JSON.parse(cli(['--mutate','--json','--file',path('docs/audit/holdout.json')],0).stdout).before,5);
const partial = cli(['--mutate','--plan','--steps','1'],2);
assert.equal(JSON.parse(partial.stdout).length,48);
assert.match(partial.stderr,/Partial plan/);
assert.equal(JSON.parse(cli(['--mutate','--steps','0','--file','-','--json'],0,saved).stdout).before,5);
for (const flag of ['--audit','--mutate']) {
  assert.match(cli([flag,'--file','-'],1,'').stderr,/nonempty audit plan/);
  assert.equal(cli([flag,'--file','-'],0,saved).stderr,'');
}
assert.equal(cli(['--mutate','--plan'],2,JSON.stringify(comparison.slice(0,1))).stdout,'');
for (const args of [['--steps','2'],['--plan'],['--mutate','--audit'],['--mutate','--mutate'],
  ['--mutate','--json','--plan'],['--mutate','--lean'],['--mutate','--check'],['--mutate','text'],
  ['--mutate','--steps','1','--steps','2'],['--mutate','--file',path('docs/audit/alarm.json')],
  ...['','01','-2','1.5','33','1e1','--json'].map(n=>['--mutate','--steps',n])]) {
  const r = cli(args,1);
  assert.ok(r.stderr);
  assert.equal(r.stdout,'');
}
console.log('PASS controlled faults, bounded search, export, fresh cases and replay');
