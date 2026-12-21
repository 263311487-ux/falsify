import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { checkReport } from '../bin/report.mjs';

const read = name => readFileSync(new URL('../docs/cases/' + name, import.meta.url), 'utf8');
const snapshot = JSON.parse(read('records.json'));
const labels = ['6b_finetuning', '6b_verification', '175b_finetuning', '175b_verification'];

// This retrospective filter is specific to the pinned example_model_solutions file.
// Inspect only the line immediately before the model's final A: line.
const expression = /(?<![\d.$\/-])\$?(\d+)((?: [A-Za-z-]+){0,3}) *\/ *\$?(\d+)((?: [A-Za-z-]+){0,3}) *[x*×] *100%? *= *(?:<<[^<>]+>> *)?(\d+)(?:\.0+)? *%/;
function parse(line) {
  const m = expression.exec(line);
  if (!m) return;
  const [, numerator, left, denominator, right, percent] = m;
  const [a, b, p] = [numerator, denominator, percent].map(Number);
  if (!b || a > b || p > 100) return { excluded: 'range' };
  if (100 * a % b) return { excluded: 'fractional' };
  // In #729 "15 blue / 150 spools" counts spools on both sides.
  if (left !== right && !(left === ' blue' && right === ' spools')) return { excluded: 'unit' };
  return { excerpt: m[0], formula: a + '/' + b + ' = ' + p + '/100', p };
}

function scan(path) {
  const bytes = readFileSync(path);
  const digest = createHash('sha256').update(bytes).digest('hex');
  assert.equal(digest, '4bc62db838f8418365d51c627bd66294cbdca9fb7f01519cb13f0dce8c51580b', 'Wrong source file');
  const lines = bytes.toString('utf8').trimEnd().split('\n');
  assert.equal(lines.length, 1319);
  const records = [];
  const excluded = { range: 0, fractional: 0, unit: 0 };
  for (const [index, line] of lines.entries()) {
    const problem = JSON.parse(line);
    const answers = [];
    for (const field of labels) {
      const { solution, is_correct } = problem[field];
      const [last, final] = solution.trimEnd().split('\n').slice(-2);
      const match = parse(last);
      if (!match) continue;
      if (match.excluded) { excluded[match.excluded]++; continue; }
      assert.equal(final, 'A: ' + match.p);
      answers.push({ field, excerpt: match.excerpt, is_correct });
    }
    if (answers.length) records.push({
      line: index + 1, question: problem.question,
      reference: Number(problem.ground_truth.trimEnd().split('\nA: ').pop()), answers,
    });
  }
  assert.deepEqual(excluded, { range: 4, fractional: 5, unit: 1 });
  assert.deepEqual(records, snapshot);
  console.log('PASS GSM8K source SHA-256, 1,319 questions, 5,276 responses, 30 matches and 10 exclusions.');
}

const args = process.argv.slice(2);
if (args.length) {
  assert.ok(args[0] === '--source' && args.length === 2, 'Usage: npm run eval:cases -- --source PATH');
  scan(args[1]);
}

// Reference data are derived separately from the questions. There is no NLP here.
const reference = new Map([
  [15, [20 - 4 - (20 - 4) / 4, 20]],
  [141, [20 - 12 - 4, 20]],
  [349, [5 * 220 - 10 * 100, 10 * 100]],
  [459, [3 + 4, 8 + 12]],
  [729, [15 + 45, 15 + 45 + 40 + 50]],
  [773, [(7 + 5 - 3) * 2 / 3, 7 + 5]],
  [891, [(100 - 25) / 3, 100]],
  [1080, [2000 - 2000 * 75 / 100 * 120 / 100, 2000]],
  [1095, [3 - 1, 12 - 1 - 1 - 2]],
  [1160, [6 / 3, 2 + 6 / 3]],
  [1180, [4 + (4 + 7), 30]],
]);
assert.deepEqual(snapshot.map(q => q.line), Array.from(reference.keys()));
const counts = read('counts.txt');
const answers = read('answers.md');
const checked = checkReport(answers, undefined, counts);
const revisions = read('corrected.md');
const corrected = checkReport(revisions, undefined, counts);
for (const [document, report] of [[answers, checked], [revisions, corrected]]) {
  const lines = document.split(/\r?\n/);
  for (const row of report.results) {
    assert.equal(lines[row.line - 2], '`' + row.formula.replace(/\/100$/, '%') + '`');
  }
}
const plain = checkReport(answers.replace(/falsify\[[\w-]+\]/g, 'falsify'));
const rows = snapshot.flatMap(q => q.answers.map(answer => ({ ...answer, line: q.line, target: q.reference })));
assert.equal(rows.length, 20);
for (const result of [plain, checked, corrected]) {
  assert.equal(result.summary.total, rows.length);
  assert.equal(result.summary.skipped, 0);
}
const totals = { wrong: [0, 0, 0], correct: [0, 0, 0] };
for (const [i, { line, field, excerpt, target, is_correct }] of rows.entries()) {
  const { formula, p } = parse(excerpt);
  const [a, b] = reference.get(line);
  const fraction = a + '/' + b;
  assert.equal(a * 100, target * b);
  assert.equal(is_correct, p === target);
  const id = 'q' + line + '_' + field;
  const r = checked.results[i], fixed = corrected.results[i];
  assert.equal(r.id, id);
  assert.equal(r.formula, formula);
  assert.equal(plain.results[i].formula, formula);
  assert.equal(plain.results[i].status, r.arithmetic);
  assert.equal(r.evidence.expected, fraction);
  assert.equal(r.evidence.status, is_correct ? 'pass' : 'fail');
  assert.equal(r.status, is_correct && formula.startsWith(fraction + ' ') ? 'pass' : 'fail');
  assert.equal(fixed.id, id);
  assert.equal(fixed.formula, fraction + ' = ' + target + '/100');
  const t = totals[is_correct ? 'correct' : 'wrong'];
  t[0]++;
  if (r.arithmetic === 'fail') t[1]++;
  if (r.status === 'fail') t[2]++;
}
assert.deepEqual(totals, { wrong: [10, 3, 10], correct: [10, 1, 2] });
assert.equal(corrected.status, 'pass');
const demo = checkReport(read('blue.md'), undefined, read('blue.txt'));
assert.equal(demo.results[0].arithmetic, 'pass');
assert.equal(demo.results[0].evidence.expected, '60/150');
assert.equal(demo.status, 'fail');
console.log('PASS GSM8K replay, 20 selected equations across 11 questions. All 20 revisions pass.');
console.table(Object.entries(totals).map(([finalAnswer, [rows, arithmeticFlags, flagsWithCounts]]) =>
  ({ finalAnswer, rows, arithmeticFlags, flagsWithCounts })));
console.log('Flags concern the displayed equation and raw counts. Final-answer labels come from OpenAI.');
