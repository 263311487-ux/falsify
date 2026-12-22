import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { auditPlan, evaluateControls, runAudit, challengeCounts, renderAudit, shortcutTrial } from '../bin/audit.mjs';
import { scanReport } from '../bin/scan.mjs';

const path = name => fileURLToPath(new URL('../'+name,import.meta.url));
const read = name => readFileSync(path('docs/audit/'+name),'utf8');
const report = runAudit();
assert.deepEqual(report, runAudit());
assert.equal(report.scope,'built-in');
assert.equal(report.status,'pass');
assert.equal(report.controls.length,48);
assert.deepEqual(report.summary,{ detected:21,missed:0,accepted:21,falseAlarm:0,abstained:6,
  overreach:0,unresolved:0,unavailable:0 });
assert.equal(report.broadClaim,'refuted');
assert.equal(report.probes.wording.status,'incomplete');
const [,digits,words] = report.probes.wording.controls;
assert.equal(digits.classification,'detected');
assert.equal(digits.input.replace('20%','a fifth'),words.input);
assert.equal(words.classification,'unresolved');
assert.equal(words.reason,'unsupported');
assert.deepEqual(report.controls.filter(c => c.expected === 'incomplete').map(c => c.reason),
  ['inference','inference','inference','zero-denominator','ambiguous','missing-total']);
for (const event of [0,1,8,99,100]) {
  for (const factor of [2,3,100]) {
    const { trials } = challengeCounts(event,100,factor);
    assert.deepEqual(trials.map(r=>r.controls.map(c=>c.classification)),
      [['accepted','missed'],['accepted','detected'],['accepted','missed']]);
    assert.deepEqual(trials.map(r=>r.status),['fail','pass','fail']);
    const [original,changed] = trials[1].controls;
    assert.equal(original.evidence,changed.evidence);
    assert.equal(changed.input,'rate: '+(event*factor)+'/'+(100*factor)+' ('+event+'%)');
    assert.equal(trials[0].controls[1].evidence,undefined);
    assert.notEqual(trials[2].controls[1].evidence,changed.evidence);
  }
}
assert.equal(challengeCounts(1,3,2).trials[0].controls[0].input,'rate: 1/3 (33.333333%)');
for (const args of [[0,0,2],[10,1,2],[1,2,1],[1,2,3.3],[-1,2,3],[1,1000001,2],[0,2,101],['1',2,2]])
  assert.throws(()=>challengeCounts(...args));

// A checker accepting everything, rejecting everything, refusing everything
// or failing to run must never look like a competent method.
const plan = auditPlan();
const dummy = response => Object.fromEntries(['check','scan','review'].map(name=>[name,response]));
const fake = status => dummy(() => ({status,results:[status === 'incomplete' ?
  {status:'skipped',reason:'unsupported'} : {status}]}));
for (const status of ['pass','fail','incomplete']) {
  const audit = evaluateControls(plan,fake(status));
  assert.equal(audit.status,status === 'incomplete' ? 'incomplete' : 'fail');
  assert.equal(audit.summary.missed,status === 'pass' ? 21 : 0);
  assert.equal(audit.summary.falseAlarm,status === 'fail' ? 21 : 0);
  assert.equal(audit.summary.overreach,status === 'incomplete' ? 0 : 6);
  if (status === 'incomplete') {
    assert.equal(audit.summary.unresolved,48);
    assert.equal(audit.summary.abstained,0);
    assert.equal(audit.summary.detected,0);
  }
}
for (const broken of [() => { throw Error('PRIVATE'); }, () => undefined, () => ({}),
  () => ({ status:'pass',results:[{}] }), () => ({ status:'pass',results:[{status:'fail'}] }),
  () => ({ status:'fail',results:[{status:'pass'}] }), () => ({ status:'pass',results:[{status:'skipped',reason:'unknown'}] }),
  () => ({ status:'pass',results:[] }), () => ({status:'incomplete',results:[]})]) {
  const result = evaluateControls(plan,dummy(broken));
  assert.equal(result.status,'incomplete');
  assert.equal(result.summary.unavailable,48);
  assert.doesNotMatch(JSON.stringify(result),/PRIVATE/);
}
// The original suite was too easy. A method that never calculates passed it.
assert.deepEqual(report.probes.discrimination,{
  firstSize:27,initial:'pass',current:'fail',missed:9,falseAlarm:12,wrong:plan.slice(27).map(r=>r.id),
});
const fresh = JSON.parse(read('contrast.json'));
assert.equal(fresh.length,12);
assert.equal(createHash('sha256').update(JSON.stringify(fresh)).digest('hex'),
  '0a43e843c8d3a5724b351c437e067c56cd76fcd0cb883c0324dfe968e76d7cc4');
assert.equal(runAudit(fresh).status,'pass');
const shallow = shortcutTrial(fresh);
assert.equal(shallow.summary.missed,2);
assert.equal(shallow.summary.falseAlarm,4);
assert.equal(shallow.status,'fail');
const sent = [];
evaluateControls(plan,dummy((...args)=>{sent.push(args);return null;}));
assert.deepEqual(sent,plan.map(r=>[r.input,r.evidence]));
const one = plan[0];
const incomplete = evaluateControls([one]);
assert.equal(incomplete.status,'incomplete');
assert.deepEqual(incomplete.missing,[{checker:'check',expected:'fail'}]);
for (const bad of [null,42,{},[],[null],Array(101).fill(one),[one,one],[one,{...one,id:'copy'}],
  ...[{id:'bad\nname'}, {checker:'constructor'}, {checker:'__proto__'}, {observed:'pass'}, {checker:'recorded'},
    {expectedReason:'ambiguous'}, {checker:'recorded',method:'m',expected:'incomplete',expectedReason:'foo'},
    {expected:'incomplete',expectedReason:[]}, {checker:'review',evidence:'line'}, {input:''}, {expected:'skip'}, {script:'x'}].map(p=>[{ ...one,...p }])])
  assert.throws(()=>runAudit(bad));
const recorded = JSON.parse(read('alarm.json'));
const trial = runAudit(recorded);
assert.equal(trial.status,'fail');
assert.equal(trial.summary.missed,1);
assert.equal(trial.summary.accepted,2);
assert.equal(trial.summary.unavailable,1);
assert.equal(trial.summary.detected,1);
assert.equal(trial.summary.unresolved,0);
assert.match(renderAudit(trial),/No external test was run/);
const otherMethod = runAudit([recorded[0],recorded[3]]);
assert.equal(otherMethod.status,'incomplete');
assert.equal(otherMethod.missing.length,2);
const pending = runAudit(recorded.slice(2));
assert.equal(pending.status,'incomplete');
assert.equal(pending.summary.unavailable,1);
assert.equal(pending.summary.abstained,0);
const controls = JSON.parse(read('controls.json'));
assert.equal(runAudit(controls).status,'pass');
const wrongReason = runAudit([...controls.slice(0,2),{...controls[2],input:'No percentages here.'}]);
assert.equal(wrongReason.status,'incomplete');
assert.equal(wrongReason.summary.unresolved,1);
assert.equal(wrongReason.summary.abstained,0);
assert.match(renderAudit(wrongReason),/expected incomplete \(ambiguous\) · observed incomplete \(no-percentages\)/);

// Labels and observed first outcomes are frozen together. Neither is passed to the scanner.
const sets = [
  ['expressions.json','firstRevision',18,'pass',7,1,'ba8e0d23d9cafb5788dd9a74af5a87f91f4f3cdff5d53e02307707116e272cc0'],
  ['transfer.json','secondRevision',18,'pass',8,2,'1a6789431185cddc0f6abc0d9bb98843515bb0dbbbdd572e5eea6749031fe2fb'],
  ['retest.json','thirdRevision',15,'fail',5,0,'01e64fa470169d167b540cc4d8082759e1715d544f1f5baf9a826a90be8c941e'],
];
const used = new Set();
for (const [file,revision,size,erroneous,baseline,first,digest] of sets) {
  const expressions = JSON.parse(read(file));
  assert.equal(expressions.length,size);
  assert.equal(createHash('sha256').update(JSON.stringify(expressions)).digest('hex'),digest);
  for (const [key,n] of [['before',baseline],[revision,first]]) {
    const missed = expressions.filter(r => r[key] !== r.expected);
    assert.equal(missed.length,n);
    assert.ok(missed.every(r=>r[key] === erroneous && r.expected === 'incomplete'));
  }
  for (const {input,expected} of expressions) {
    assert.ok(!used.has(input));
    used.add(input);
    assert.equal(scanReport(input).status,expected,input);
  }
}

assert.equal(used.size,51);

function cli(args,exit,input) {
  const p = spawnSync(process.execPath,[path('bin/falsify-skill.mjs'),'--audit',...args],
    { encoding:'utf8',timeout:10000,input });
  assert.equal(p.status,exit,p.stderr || p.stdout);
  return p;
}
assert.match(cli([],0).stdout,/REFUTED/);
assert.deepEqual(JSON.parse(cli(['--json'],0).stdout),report);
assert.deepEqual(JSON.parse(cli(['--file',path('docs/audit/alarm.json'),'--json'],1).stdout),trial);
assert.equal(JSON.parse(cli(['--json','--file',path('docs/audit/pending.json')],2).stdout).summary.unavailable,1);
assert.deepEqual(JSON.parse(cli(['--json'],1,read('alarm.json')).stdout),trial);
assert.equal(JSON.parse(cli(['--json'],2,read('pending.json')).stdout).scope,'custom');
for (const invalid of [' ', '[]', 'null', Buffer.from([255]), read('controls.json')+' '.repeat(65536)]) {
  assert.equal(cli([],1,invalid).stdout,'');
}
assert.match(cli(['--help'],0).stdout,/--audit/);
for (const flags of [['--scan'],['--review'],['--check'],['--lean'],['--version'],['--audit'],['--install'],
  ['--demo'],['--evidence','e.csv'],['--file'],['--file',path('docs/audit/absent.json')],
  ['--file',path('package.json')],['--file',path('SKILL.md')],['--json','--json'],['--id','x'],['text']]) {
  const r=cli(flags,1);
  assert.equal(r.stdout,'');
  assert.ok(r.stderr);
}
console.log('PASS generated controls, counterexamples, broken methods, external observations, 51 expression regressions and audit CLI');
