import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { runSelfAudit, mutateCase, selectTest, normalizeVerdict } from '../bin/self-audit.mjs';
import { scanReport } from '../bin/scan.mjs';

const path = name => fileURLToPath(new URL('../' + name, import.meta.url));
const plan = JSON.parse(readFileSync(path('docs/audit/self-audit-1200-999.json'), 'utf8'));
const checker = (text, evidence) => scanReport(text, undefined, evidence).status;
const result = runSelfAudit({ ...plan, checker });
assert.equal(result.status, 'fail');
assert.equal(result.summary.accepted, 1);
assert.equal(result.summary.missedErrors, 1);
assert.equal(result.coverage, 0);
assert.deepEqual(result.blindSpots.map(row => [row.class, row.missed, row.coverage]), [['unbound-body-count', 1, 0]]);
assert.equal(checker('Signup: 8%', 'Signup 1200/15000'), 'pass');
assert.equal(checker('Signup 999 people\nSignup: 8%', 'Signup 1200/15000'), 'pass');
assert.equal(mutateCase('1200/15000 (8%)', 'count-substitution'), '1201/15000 (8%)');
assert.equal(mutateCase('Signup 1200 people\nSignup: 8%', 'unbound-body-count'), 'Signup 999 people\nSignup: 8%');
assert.equal(mutateCase('退款 123笔\n退款：12%', 'unbound-body-count'), '退款 999笔\n退款：12%');
assert.equal(mutateCase('Trials 300 events\nTrials: 8%', 'unbound-body-count'), 'Trials 999 events\nTrials: 8%');
const bilingual = JSON.parse(readFileSync(path('docs/audit/self-audit-bilingual.json'), 'utf8'));
const bilingualResult = runSelfAudit({ ...bilingual, checker: (text, evidence) => {
  const report = scanReport(text, undefined, evidence);
  return report.status === 'incomplete' ? 'abstain' : report.status;
} });
assert.deepEqual(bilingualResult.summary, { total: 12, cases: 3, mutations: 9,
  detectedErrors: 6, missedErrors: 3, falseAlarms: 0, accepted: 3,
  correctAbstentions: 0, overreach: 0, unavailable: 0, wrongVerdicts: 0,
  unresolved: 0, unchecked: 0 });
assert.equal(bilingualResult.coverage, 2 / 3);
assert.deepEqual(bilingualResult.blindSpots.map(row => [row.class, row.missed]), [['unbound-body-count', 3]]);
assert.equal(normalizeVerdict({ status: 'out_of_scope' }), 'out-of-scope');
assert.equal(normalizeVerdict({ status: 'deferred' }), 'abstain');
assert.equal(runSelfAudit({ cases: [{ id: 'case', text: 'x', expected: 'pass' }], mutations: [{ id: 'mutation', text: 'y', expected: 'fail' }], checker: () => 'abstain' }).status, 'incomplete');
const untypedMiss = runSelfAudit({ cases: [{ id: 'bad-control', text: 'x', expected: 'fail' }], mutations: [{ id: 'good-mutation', text: 'y', expected: 'fail', mutationType: 'known' }], checker: () => 'pass' });
assert.equal(untypedMiss.status, 'fail');
assert.equal(untypedMiss.summary.missedErrors, 2);
assert.equal(untypedMiss.coverage, 0);
const misplacedError = runSelfAudit({
  cases: [{ id: 'good-control', text: 'good', expected: 'pass' }, { id: 'error-in-cases', text: 'bad', expected: 'fail' }],
  mutations: [{ id: 'mutation-control', text: 'unchanged', expected: 'pass' }],
  checker: text => text === 'bad' ? 'fail' : 'pass',
});
assert.equal(misplacedError.status, 'incomplete');
assert.equal(misplacedError.summary.detectedErrors, 1);
assert.equal(misplacedError.coverage, 1);
const paired = {
  cases: [{ id: 'control', text: '1/2 (50%)', expected: 'pass' }],
  mutations: [{ id: 'fault', text: '1/2 (60%)', expected: 'fail', mutationType: 'percent-substitution', baseCase: 'control' }],
};
const seen = [];
const isolated = runSelfAudit({ ...paired, checker(...args) {
  seen.push(args);
  return args[0].includes('60%') ? 'fail' : 'pass';
} });
assert.deepEqual(seen, [...paired.cases, ...paired.mutations].map(row => [row.text, row.evidence]));
assert.equal(isolated.status, 'pass');
assert.equal(isolated.coverage, 1);
const unavailable = runSelfAudit({ ...paired, checker: text => {
  if (text.includes('60%')) throw Error('private checker exception');
  return 'pass';
} });
assert.equal(unavailable.status, 'incomplete');
assert.equal(unavailable.summary.unavailable, 1);
assert.equal(unavailable.coverage, 0);
assert.equal(unavailable.blindSpotRate, 0);
assert.doesNotMatch(JSON.stringify(unavailable), /private checker exception/);
const deferred = runSelfAudit({ ...paired, checker: text => text.includes('60%') ? 'abstain' : 'pass' });
assert.equal(deferred.status, 'incomplete');
assert.equal(deferred.summary.unresolved, 1);
assert.equal(deferred.coverage, 0);
assert.equal(deferred.summary.missedErrors, 0);
const alwaysReject = runSelfAudit({ ...paired, checker: () => 'fail' });
assert.equal(alwaysReject.coverage, 1);
assert.equal(alwaysReject.status, 'fail');
assert.equal(alwaysReject.summary.falseAlarms, 1);
const tooMany = Array.from({ length: 51 }, (_, i) => ({ ...paired.cases[0], id: 'c' + i }));
for (const cases of [tooMany, [{ ...paired.cases[0], baseCase: 'missing' }], [{ ...paired.cases[0], mutationType: 'extra' }]]) {
  assert.throws(() => runSelfAudit({ ...paired, cases, checker }), /case/i);
}
assert.throws(() => runSelfAudit({ cases: [{ id: 'case', input: 'x', expected: 'pass' }], mutations: [{ id: 'mutation', text: 'y', expected: 'fail' }], checker: () => 'pass' }));
assert.throws(() => runSelfAudit({ cases: [{ id: 'case', text: 'x', expected: 'pass' }], mutations: [{ id: 'mutation', text: 'y', expected: 'fail', baseCase: 'missing' }], checker: () => 'pass' }));

assert.equal(selectTest([{ id: 'same', predictions: undefined }], []), null);
const selected = selectTest([
  { id: 'separate', cost: 1, predictions: { a: 'yes', b: 'no' } },
  { id: 'same', cost: 1, predictions: { a: 'yes', b: 'yes' } },
], [
  { id: 'a', claim: 'A', predictions: { separate: 'yes', same: 'yes' } },
  { id: 'b', claim: 'B', predictions: { separate: 'no', same: 'yes' } },
]);
assert.equal(selected.id, 'separate');

function cli(args, code) {
  const p = spawnSync(process.execPath, [path('bin/falsify-skill.mjs'), '--self-audit', '--file', path('docs/audit/self-audit-1200-999.json'), ...args], { encoding: 'utf8', timeout: 10000 });
  assert.equal(p.status, code, p.stderr || p.stdout);
  return p;
}
const json = JSON.parse(cli(['--json'], 1).stdout);
assert.equal(json.status, 'fail');
assert.equal(json.summary.missedErrors, 1);
assert.match(cli([], 1).stdout, /Blind spot unbound-body-count/);
function pipe(input, code) {
  const p = spawnSync(process.execPath, [path('bin/falsify-skill.mjs'), '--self-audit', '--json'],
    { input, encoding: 'utf8', timeout: 10000 });
  assert.equal(p.status, code, p.stderr || p.stdout);
  assert.doesNotMatch(p.stdout + p.stderr, /PrivateProse|PrivateLabel|1\/2 \(/);
  return p;
}
assert.equal(JSON.parse(pipe(JSON.stringify(paired), 0).stdout).status, 'pass');
const pending = { ...paired, mutations: [{ ...paired.mutations[0], text: 'PrivateProse' }] };
assert.equal(JSON.parse(pipe(JSON.stringify(pending), 2).stdout).summary.unresolved, 1);
assert.match(pipe(Buffer.from([0xff]), 1).stderr, /UTF-8/);
assert.match(pipe('汉'.repeat(22000), 1).stderr, /65,536/);
assert.match(pipe(JSON.stringify({ ...paired, cases: tooMany }), 1).stderr, /50/);
assert.match(pipe(JSON.stringify({ ...paired, mutations: [] }), 1).stderr, /mutations/);
assert.equal(spawnSync(process.execPath, [path('bin/falsify-skill.mjs'), '--self-audit', '--help'], { encoding: 'utf8' }).status, 0);
console.log('PASS self-audit detects the frozen 1200-to-999 source-binding blind spot');
