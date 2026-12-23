import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { sealPlan, questions, sheetHash, reviewForm, observeTrial, scoreTrial } from '../bin/trial.mjs';

const plan = [
  {id:'original',checker:'scan',input:'rate: 2/8 (25%)',evidence:'rate 2/8',expected:'pass'},
  {id:'changed',checker:'scan',input:'rate: 4/16 (25%)',evidence:'rate 2/8',expected:'fail'},
  {id:'unknown',checker:'scan',input:'3/8 = 37.5%²',expected:'incomplete'},
];
const sheet = questions(plan);
assert.deepEqual(sheet,{version:1,rows:[
  {id:'q001',checker:'scan',input:'rate: 2/8 (25%)',evidence:'rate 2/8'},
  {id:'q002',checker:'scan',input:'rate: 4/16 (25%)',evidence:'rate 2/8'},
  {id:'q003',checker:'scan',input:'3/8 = 37.5%²'},
]});
const digest = createHash('sha256').update(JSON.stringify(sheet)).digest('hex');
assert.equal(sheetHash(sheet),digest);
const reordered = {rows:sheet.rows.map(({id,input,evidence,checker}) =>
  ({input,checker,id,...(evidence ? {evidence} : {})})),version:1};
assert.equal(sheetHash(reordered),digest);
assert.deepEqual(questions(plan.map((r,i) => ({...r,id:'leak'+i,expected:plan[2-i].expected}))),sheet);

const observed = observeTrial(sheet);
assert.deepEqual(observed,{version:1,sheetHash:digest,rows:[
  {id:'q001',actual:'pass'},{id:'q002',actual:'fail'},{id:'q003',actual:'incomplete'},
]});
const blank = reviewForm(sheet);
assert.deepEqual(blank,{version:1,sheetHash:digest,rows:sheet.rows.map(({id}) => ({id,expected:null,basis:''}))});
const review = {...blank,rows:[
  {id:'q001',expected:'pass',basis:'Two of eight.'},
  {id:'q002',expected:'fail',basis:'Both counts doubled.'},
  {id:'q003',expected:'incomplete',basis:'Exponent applies to the percentage.'},
]};
const score = (o=observed,r=review) => scoreTrial(plan,o,r);
const reverse = file => ({...file,rows:file.rows.slice().reverse()});
const tweak = (file,change,i=0) => ({...file,rows:file.rows.map((row,j)=>j===i ? {...row,...change} : row)});
const omit = file => ({...file,rows:file.rows.slice(1)});
const duplicate = file => tweak(file,{id:file.rows[1].id});
const result = score();
assert.equal(result.status,'pass');
assert.equal(result.sheetHash,digest);
assert.deepEqual(result.summary,{total:3,agreed:3,disputed:0,matched:3,missed:0,falseAlarm:0,
  overreach:0,unresolved:0,unavailable:0});
assert.deepEqual(result.rows[1],{id:'q002',sourceId:'changed',expected:'fail',review:'fail',
  actual:'fail',classification:'matched'});
assert.deepEqual(score(reverse(observed),reverse(review)),result);
assert.doesNotMatch(JSON.stringify(result),/doubled|rate 2/);

for (const [i,actual,classification] of [[0,'fail','falseAlarm'],[1,'pass','missed'],[2,'fail','overreach'],
  [2,'pass','overreach'],[0,'incomplete','unresolved'],[1,'incomplete','unresolved'],[2,'unavailable','unavailable']]) {
  const r = score(tweak(observed,{actual},i));
  assert.equal(r.status,['unresolved','unavailable'].includes(classification) ? 'incomplete' : 'fail');
  assert.equal(r.summary[classification],1);
  assert.equal(r.summary.matched,2);
  assert.equal(r.rows[i].classification,classification);
}
assert.deepEqual(score(omit(observed)),score(tweak(observed,{actual:'unavailable'})));
assert.equal(score({...observed,rows:[]}).summary.unavailable,3);
const dispute = tweak(review,{expected:'fail',basis:'Disagrees with the original count.'});
for (const actual of ['fail','pass','incomplete','unavailable']) {
  const r = score(tweak(observed,{actual}),dispute);
  assert.equal(r.status,'incomplete');
  assert.equal(r.rows[0].classification,'disputed');
  assert.deepEqual([r.summary.agreed,r.summary.disputed,r.summary.matched],[2,1,2]);
}
assert.equal(score(tweak(observed,{actual:'pass'},1),dispute).status,'fail');

for (const bad of [null,[],plan.slice(0,1),[...plan,{id:'unpaired',checker:'check',input:'1/2 = 1/2',expected:'pass'}],
  [...plan,{...plan[0],id:'copy'}],[...plan,{...plan[2],id:'extra',checker:'recorded',method:'old'}],
  [plan[0],plan[1],{...plan[2],expectedReason:'ambiguous'}]])
  assert.throws(()=>questions(bad));
for (const bad of [null,plan,{...sheet,version:2},{...sheet,expected:'pass'},duplicate(sheet),reverse(sheet),
  tweak(sheet,{input:''}),tweak(sheet,{checker:'recorded'}),tweak(sheet,{id:'hint'}),tweak(sheet,{anything:true}),
  tweak(sheet,{expected:'pass'}),tweak(sheet,{expectedReason:'ambiguous'}),tweak(sheet,{observed:'fail'})]) {
  assert.throws(()=>observeTrial(bad));
  assert.throws(()=>reviewForm(bad));
}
for (const file of [review,observed]) {
  for (const bad of [null,duplicate(file),{...file,version:2},{...file,other:'x'},tweak(file,{id:'q999'}),
    tweak(file,{wrong:1}),{...file,sheetHash:digest.toUpperCase()},{...file,rows:[...file.rows,...file.rows]}])
    assert.throws(()=>file===review ? score(observed,bad) : score(bad));
}
for (const bad of [blank,omit(review),tweak(review,{basis:' '}),tweak(review,{basis:'x'.repeat(257)}),
  tweak(review,{expected:'unavailable'}),tweak(review,{actual:'pass'})])
  assert.throws(()=>score(observed,bad));
for (const bad of [tweak(observed,{actual:'error'}),tweak(observed,{expected:'pass'})])
  assert.throws(()=>score(bad));
assert.throws(()=>scoreTrial([{...plan[0],evidence:'rate 1/4'},...plan.slice(1)],observed,review));

const local = ['check','review'].flatMap((checker,i) => ['pass','fail'].map((expected,k) => ({
  id:'case'+i+k,checker,expected,input:i ?
    'Last week 10 of 100 requests failed. This week 8 of 100 requests failed. Failures fell by '+(k ? 30 : 20)+'%.' :
    (k ? '1/2 < 2/4' : '1/2 = 2/4'),
})));
assert.deepEqual(observeTrial(questions(local)).rows.map(r=>r.actual),local.map(r=>r.expected));
console.log('PASS trial isolation, independent review, partial observations, disputes and sheet identity');

// Compare archived plan and review to the original per-batch files. Preserve
// the authors' actual line breaks when reconstructing their sealed bytes.
const file = name => new URL('../docs/trial/'+name+'.json',import.meta.url);
const json = name => JSON.parse(readFileSync(file(name),'utf8'));
const actualPlan = json('plan'), checked = json('review'), history = json('history');
const hash = text => createHash('sha256').update(text).digest('hex');
const lines = rows => '['+rows.join(',\n')+']\n';
const reviewLine = ({id,expected,basis}) => '{"id": '+JSON.stringify(id)+', "expected": '+
  JSON.stringify(expected)+', "basis": '+JSON.stringify(basis)+'}';
assert.equal(hash(JSON.stringify(history)),'5e2fa438854adc31e5265c620165de3997ab5907cd75a053d01cd95471f0ccfe');
assert.equal(history.sheetHash,sheetHash(questions(actualPlan)));
for (const group of history.groups) {
  const batch = actualPlan.filter(r=>r.id.startsWith(group.id));
  assert.equal(batch.length,18);
  const labels = batch.map(r=>({...checked.rows[actualPlan.indexOf(r)],id:r.id}));
  const text = group.id === 'c' ? JSON.stringify(batch,null,2)+'\n' : lines(batch.map(r=>JSON.stringify(r)));
  assert.equal(hash(text),group.authorSHA256);
  assert.equal(hash(lines(labels.map(reviewLine))),group.reviewSHA256);
}
const old = name => ({version:1,sheetHash:history.sheetHash,rows:
  history.runs[name].outcomes.map((actual,i)=>({id:checked.rows[i].id,actual}))});
for (const [name,n] of [['baseline',7],['revision',1],['second',0]]) {
  const r = scoreTrial(actualPlan,old(name),checked);
  assert.deepEqual([r.summary.overreach,r.summary.matched,r.summary.disputed],[n,90-n,0]);
}
const probe = json('probes');
assert.deepEqual(observeTrial(questions(probe)).rows.map(r=>r.actual),probe.map(r=>r.expected));
const cli = fileURLToPath(new URL('../bin/falsify-skill.mjs',import.meta.url));
function run(args,code=0,input='') {
  const child = spawnSync(process.execPath,[cli,'--trial',...args],{input,encoding:'utf8',timeout:20000});
  assert.equal(child.status,code,child.stderr || child.stdout);
  if (child.stderr) {
    assert.equal(child.stdout,'');
    assert.equal(code,1);
    return child.stderr;
  }
  return child.stdout;
}
const path = name => fileURLToPath(file(name));
assert.match(run(['--help']),/--trial score/);
assert.match(run([]),/7 → 0/);
const demo = JSON.parse(run(['--json']));
assert.equal(demo.status,'pass');
assert.equal(demo.summary.matched,90);
assert.equal(demo.baseline.overreach,7);
const prepared = run(['questions',path('plan')]);
assert.deepEqual(JSON.parse(prepared),questions(actualPlan));
assert.deepEqual(JSON.parse(run(['form','-'],0,prepared)),reviewForm(questions(actualPlan)));
const saved = run(['observe','-'],0,prepared);
const seal = JSON.parse(run(['seal',path('plan')]));
assert.deepEqual(seal,sealPlan(actualPlan));
assert.notEqual(seal.planHash,sealPlan(tweakPlan()).planHash);
function tweakPlan() {
  return actualPlan.map((r,i)=>i===0 ? {...r,expected:'fail'} : r);
}
assert.deepEqual(questions(tweakPlan()),questions(actualPlan));
const scoreArgs = ['score',path('plan'),path('seal'),'-',path('review')];
assert.deepEqual(json('seal'),seal);
assert.equal(JSON.parse(run(scoreArgs,0,saved)).status,'pass');
assert.equal(JSON.parse(run(scoreArgs,1,JSON.stringify(old('baseline')))).summary.overreach,7);
assert.equal(JSON.parse(run(scoreArgs,2,JSON.stringify(omit(old('second'))))).summary.unavailable,1);
assert.match(run(['score','-',path('seal'),path('review'),path('review')],1,JSON.stringify(tweakPlan())),/seal/);
for (const args of [['observe','-'],['questions',path('review')],['score','-','-','-','-'],
  ['observe',path('plan')],['score'],['--install'],['observe',path('plan'),'--json']])
  assert.ok(run(args,1));
console.log('PASS archived inputs, sealed answers and end-to-end trial CLI');

// A simulated alarm should sound at 80°C and above. Changing the method
// invalidates old observations. A form alone has no evidential weight.
const alarm = json('alarm');
const anonymous = run(['questions',path('alarm')]);
assert.deepEqual(JSON.parse(anonymous),questions(alarm));
const trace = JSON.parse(run(['record','-'],0,anonymous));
assert.ok(trace.rows.every(r=>r.actual==='unavailable'));
assert.match(run(['observe','-'],1,anonymous),/record/);
assert.match(run(['record','-'],1,prepared),/observe/);
const referee = json('alarm-review');
const empty = scoreTrial(alarm,trace,referee);
assert.equal(empty.external,true);
assert.equal(empty.summary.unavailable,3);
assert.equal(empty.status,'incomplete');
const failed = json('alarm-observed');
const failure = scoreTrial(alarm,failed,referee);
assert.equal(failure.summary.missed,1);
assert.equal(failure.summary.unavailable,1);
assert.equal(failure.status,'fail');
const recordedArgs = ['score',path('alarm'),path('alarm-seal'),path('alarm-observed'),path('alarm-review')];
assert.deepEqual(JSON.parse(run(recordedArgs,1)),failure);
assert.equal(scoreTrial(alarm,tweak(failed,{actual:'fail'},1),referee).status,'incomplete');
assert.throws(()=>scoreTrial(alarm.map(r=>({...r,method:'runB'})),trace,referee));
assert.throws(()=>questions([{...alarm[0],observed:'fail'},...alarm.slice(1)]));
assert.throws(()=>questions(alarm.map((r,i)=>i ? r : {...r,method:'other'})));
assert.throws(()=>questions([...alarm,...plan]));
console.log('PASS simulated external observations, missing readings and run separation');
