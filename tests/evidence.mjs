import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readEvidence, byteLimit } from '../bin/evidence.mjs';
import { checkReport, renderReport } from '../bin/report.mjs';

const cli = fileURLToPath(new URL('../bin/falsify-skill.mjs', import.meta.url));
const file = fileURLToPath(new URL('../docs/cases/blue.txt', import.meta.url));
const real = process.argv.includes('--real');
const mark = (id, claim) => '<!-- falsify[' + id + ']: ' + claim + ' -->';
const check = (text, evidence) => checkReport(text, undefined, evidence);
const blue = 'blue 60/150';
const original = '15/150 = 10/100';
const corrected = '60/150 = 10/100';
const report = '# Report\r\n\r\n' + mark('blue', original) + '\r\n';
const valid = mark('blue', '60/150 > 10/100');

function mismatch(result) {
  assert.equal(result.status, 'fail');
  assert.deepEqual(result.summary, { total: 1, passed: 0, failed: 1, skipped: 0 });
  assert.equal(result.results.length, 1);
  const [row] = result.results;
  assert.equal(row.id, 'blue');
  assert.equal(row.line, 3);
  assert.equal(row.input, original);
  assert.equal(row.status, 'fail');
  assert.equal(row.arithmetic, 'pass');
  assert.equal(row.actual, '=');
  const e = row.evidence;
  assert.equal(e.expected, '60/150');
  assert.equal(e.observed, '15/150');
  assert.equal(e.match, false);
  assert.equal(e.formula, corrected);
  assert.equal(e.actual, '>');
  assert.equal(e.status, 'fail');
  if (result.engine === 'exact') {
    assert.ok(!('proof' in row));
    assert.ok(!('proof' in e));
  }
}

const example = check(report, blue);
mismatch(example);
assert.match(renderReport(example, false), /With evidence · FAIL · 60\/150 = 10\/100  Actual · 60\/150 > 10\/100/);
assert.match(renderReport(example, true), /按证据重算 · 不成立 · 60\/150 = 10\/100  实际为 60\/150 > 10\/100/);
assert.equal(check(valid, blue.padEnd(byteLimit)).status, 'pass');
assert.equal(check(valid, blue.padEnd(byteLimit+1)).reason, 'evidence-too-large');
assert.equal(readEvidence(file + '.missing').reason, 'evidence-unreadable');
assert.equal(readEvidence(new URL('../docs/cases/', import.meta.url)).reason, 'evidence-unreadable');
assert.equal(checkReport(original, () => ({checked: 'false', formula: original, verdict: 'proved'})).status, 'incomplete');


// Count identity and arithmetic truth are independent requirements.
for (const [input, match, arithmetic, recomputed, status] of [
  ['60/150 > 10/100', true, 'pass', 'pass', 'pass'],
  ['60/150 < 10/100', true, 'fail', 'fail', 'fail'],
  ['2/5 = 4/10', false, 'pass', 'pass', 'fail'],
  ['60/151 > 10/100', false, 'pass', 'pass', 'fail'],
  ['15/150 > 10/100', false, 'fail', 'pass', 'fail'],
  ['15/150 < 10/100', false, 'fail', 'fail', 'fail'],
]) {
  const result = check(mark('blue', input), blue);
  const row = result.results[0];
  assert.equal(result.status, status, input);
  assert.equal(row.status, status, input);
  assert.equal(row.arithmetic, arithmetic, input);
  assert.equal(row.evidence.match, match, input);
  assert.equal(row.evidence.status, recomputed, input);
}

// IDs bind by exact spelling, independent of file order. Blank lines are harmless.
const longest = 'A' + 'b'.repeat(44) + '_9-';
const batch = check([
  valid,
  mark('Blue', '0/9 不高于 0/3'),
  mark(longest, '1/1 is higher than 0/1'),
  mark('constructor', '1/3 < 2/3'),
].join('\n'), ['Blue 0/9', '', 'constructor 1/3', longest + ' 1/1', blue, ''].join('\r\n'));
assert.equal(batch.status, 'pass');
assert.deepEqual(batch.summary, { total: 4, passed: 4, failed: 0, skipped: 0 });
assert.deepEqual(batch.results.map(r => [r.id, r.evidence.expected]), [
  ['blue', '60/150'], ['Blue', '0/9'], [longest, '1/1'], ['constructor', '1/3'],
]);

const ordinary = '<!-- falsify: 1/2 = 2/4 -->';
for (const [text, evidence] of [
  [valid, undefined], [ordinary, blue], [valid + '\n' + ordinary, blue],
  ['60/150 > 10/100', blue], ['# No markers', blue], ['', blue],
  [valid + '\n' + valid, blue], [valid, blue + '\n' + blue],
  [valid, blue + '\nblue 1/2'], [valid, blue + '\nunused 1/3'],
  [valid, 'Blue 60/150'], [report + '\n' + mark('unknown', original), blue],
  [valid, ''], [valid, '\n\r\n'], [valid, blue + '\n# comment'],
  [valid, blue + ' extra'], [valid, 'blue 1/0'], [valid, 'blue 2/1'],
  [valid, 'blue -1/3'], [valid, 'blue 1/' + '9'.repeat(31)],
  [mark('blue', '0/0 = 10/100'), blue], [mark('blue', 'fewer events imply a lower rate'), blue],
]) {
  assert.equal(check(text, evidence).status, 'incomplete', JSON.stringify([text, evidence]));
}
for (const id of ['', '9blue', '_blue', 'blue.green', 'a b', '蓝色', longest + 'x']) {
  assert.equal(check(mark(id, '1/2 = 2/4'), id + ' 1/2').status, 'incomplete', id);
}

// The original claim alone cannot stand in for a failed check of the corrected claim.
const originalProof = { checked: true, formula: original, verdict: 'proved' };
for (const second of [
  { checked: false, reason: 'lean-timeout' }, originalProof,
  { checked: true, formula: corrected, verdict: 'proved' },
]) {
  const partial = checkReport(report, input => input === original ? originalProof : second, blue);
  assert.equal(partial.status, 'incomplete');
}

function run(input, options, status, env = { ...process.env, FALSIFY_LEAN: cli + '.missing' }) {
  const args = [cli, '--check', ...options, '--json'];
  const child = spawnSync(process.execPath, args, {
    input, encoding: 'utf8', env, timeout: 40000, windowsHide: true,
  });
  if (child.error) throw child.error;
  assert.equal(child.status, { pass: 0, fail: 1, incomplete: 2 }[status],
    child.stderr || child.stdout.slice(0, 800));
  const result = JSON.parse(child.stdout);
  assert.equal(result.status, status);
  assert.equal(result.engine, options.includes('--lean') ? 'lean' : 'exact');
  return result;
}

const args = ['--evidence', file];
mismatch(run(report, args, 'fail'));
run(valid, args, 'pass');
assert.equal(run(Buffer.concat([Buffer.from(valid + '\\n'), Buffer.from([255])]), args, 'incomplete').reason, 'invalid-utf8');
assert.equal(run(valid, ['--evidence', file + '.missing'], 'incomplete').reason, 'evidence-unreadable');
for (const badArgs of [['--evidence'], args, ['--check', ...args, ...args], ['--check', ...args, '--demo']]) {
  const child = spawnSync(process.execPath, [cli, ...badArgs], { encoding: 'utf8', windowsHide: true });
  assert.equal(child.status, 1);
  assert.match(child.stderr, /--evidence|--check/);
}
run(valid, [], 'incomplete');
run(ordinary, args, 'incomplete');
run(valid, [...args, '--lean'], 'incomplete');

if (real) {
  const result = run(report, [...args, '--lean'], 'fail', process.env);
  mismatch(result);
  const [row] = result.results;
  for (const [proof, formula, verdict] of [
    [row.proof, original, 'proved'], [row.evidence.proof, corrected, 'refuted'],
  ]) {
    assert.equal(proof.checked, true);
    assert.equal(proof.formula, formula);
    assert.equal(proof.verdict, verdict);
    assert.match(proof.source, /#print axioms falsify_checked/);
  }
  assert.notEqual(row.proof.source, row.evidence.proof.source);
  const matched = run(valid, ['--lean', ...args], 'pass', process.env).results[0];
  assert.equal(matched.proof.verdict, 'proved');
  assert.equal(matched.evidence.proof.verdict, 'proved');
}
console.log('PASS evidence IDs, count identity, recalculation and CLI exit codes.' +
  (real ? ' Both Lean proofs checked.' : ''));
