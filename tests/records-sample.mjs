import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { scanReport } from '../bin/scan.mjs';

const read = path => readFileSync(new URL('../docs/' + path, import.meta.url), 'utf8');
const questions = JSON.parse(read('cases/percentages.json'));
const csv = read('records/answers.csv');
const report = read('records/answers.md');
const columns = { id: 'answer_id', outcome: 'correct', group: 'model' };
const fields = ['6b_finetuning', '6b_verification', '175b_finetuning', '175b_verification'];

// percentages.json preserves OpenAI's is_correct as correct, including the
// five final answers outside the numeric range or precision of the earlier scan.
const groups = new Map();
const lines = ['answer_id,model,correct'];
let correct = 0, incomplete = 0;
assert.equal(questions.length, 11);
for (const { line, answers } of questions) {
  assert.deepEqual(answers.map(a => a.field), fields);
  for (const answer of answers) {
    assert.equal(typeof answer.correct, 'boolean');
    const id = 'model_' + answer.field;
    lines.push('q' + line + '_' + answer.field + ',' + id + ',' + Number(answer.correct));
    if (!groups.has(id)) groups.set(id, { lines: [], positiveLines: [] });
    const records = groups.get(id);
    records.lines.push(lines.length);
    if (answer.correct) {
      correct++;
      records.positiveLines.push(lines.length);
    }
    if (Number(answer.value) > 100 || (answer.value.split('.')[1] || '').length > 6) {
      assert.equal(answer.correct, false);
      incomplete++;
    }
  }
}
assert.deepEqual(csv.trimEnd().split(/\r?\n/), lines);
const total = lines.length - 1;
assert.deepEqual([correct, total, incomplete], [9, 44, 5]);
const display = (n, d) => (100 * n / d).toFixed(1) + '%';
const wrong = display(correct, total - incomplete), right = display(correct, total);
assert.deepEqual([wrong, right], ['23.1%', '20.5%']);
assert.ok(report.includes('overall: ' + wrong));

const scan = text => scanReport(text, undefined, csv, 'overall', columns);
const draft = scan(report);
assert.equal(draft.status, 'fail', draft.reason);
assert.deepEqual(draft.summary, { total: 5, passed: 4, failed: 1, skipped: 0 });
const overall = draft.results.find(row => row.id === 'overall');
assert.equal(overall.status, 'fail');
assert.equal(overall.evidence.expected, correct + '/' + total);
assert.equal(overall.evidence.expectedPercent, right);
const parts = overall.evidence.pool.parts;
assert.equal(parts.length, groups.size);
for (const [id, records] of groups) {
  const row = draft.results.find(r => r.id === id);
  const part = parts.find(r => r.id === id);
  const n = records.positiveLines.length, d = records.lines.length;
  assert.equal(row.status, 'pass');
  assert.equal(row.expectedPercent, display(n, d));
  for (const entry of [row.evidence, part]) {
    assert.equal(entry.expected, n + '/' + d);
    assert.deepEqual(entry.records.lines, records.lines);
    assert.deepEqual(entry.records.positiveLines, records.positiveLines);
    assert.ok(!('evidenceLine' in entry));
  }
}
const revised = scan(report.replace('overall: ' + wrong, 'overall: ' + right));
assert.equal(revised.status, 'pass');
assert.deepEqual(revised.summary, { total: 5, passed: 5, failed: 0, skipped: 0 });
console.log('PASS 44 saved labels, four groups and pooled correction from 9/39 to 9/44.');
