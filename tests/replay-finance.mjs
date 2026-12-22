// TAT-QA dev + the authors' example predictions. See docs/finance/README.md.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { checkChange } from '../bin/change.mjs';

const snapshot = JSON.parse(readFileSync(new URL('../docs/finance/changes.json', import.meta.url), 'utf8'));
const args = process.argv.slice(2);
const details = args[0] === '--details' && args.shift();
assert.ok(!args.length || (args.length === 3 && args[0] === '--source'),
  'Usage: node tests/replay-finance.mjs [--details] [--source tatqa_dataset_dev.json sample_prediction.json]');
assert.equal(snapshot.commit, '870accc41953dcde885aabeb963d94aabdc0fbc3');

function source(path, digest) {
  const data = readFileSync(path);
  assert.equal(createHash('sha256').update(data).digest('hex'), digest, 'Unexpected TAT-QA source file');
  return JSON.parse(data.toString('utf8'));
}

const number = String.raw`(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?`;
const formula = new RegExp('^\\((' + number + ')-(' + number + ')\\)/\\2$');
const clean = cell => cell.replace(/[$,\s%]/g, '');

function rebuild(dev, predictions) {
  const ids = dev.flatMap(d => d.questions.map(q => q.uid));
  assert.deepEqual(Object.keys(predictions).sort(), [...ids].sort());
  const rows = [];
  let tableArithmeticPercent = 0;
  for (const [index, doc] of dev.entries()) {
    for (const q of doc.questions) {
      if (q.answer_type !== 'arithmetic' || q.answer_from !== 'table' || q.scale !== 'percent') continue;
      tableArithmeticPercent++;
      const { uid, order, question, derivation } = q;
      const match = formula.exec(derivation.replace(/\s/g, ''));
      if (!match || !/[1-9]/.test(match[2])) continue;
      const pairs = [];
      for (const [i, row] of doc.table.table.entries()) {
        for (const [a, value] of row.entries()) {
          if (clean(value) !== clean(match[1])) continue;
          for (const [b, base] of row.entries()) {
            if (a === b || clean(base) !== clean(match[2])) continue;
            pairs.push({ row: i+1, label: row[0], baseColumn: b+1, base, newColumn: a+1, new: value });
          }
        }
      }
      rows.push({ uid, table: index+1, order, question, derivation, pairs,
        prediction: predictions[uid], reference: q.answer });
    }
  }
  return { tables: dev.length, questions: ids.length, tableArithmeticPercent, rows };
}

const { tables, questions, tableArithmeticPercent, rows } = snapshot;
if (args.length) {
  const rebuilt = rebuild(
    source(args[1], '8da095a819af6db3c14877c6df2d4d29960e41d1a63dd1fa853507bd2a616af5'),
    source(args[2], 'ea7a467d35ea5912fa3068e3eb180c238ea8ba3ca9bcbb29f6a853f174f0d7b6'));
  assert.deepEqual(rebuilt, { tables, questions, tableArithmeticPercent, rows });
}
assert.deepEqual([tables, questions, tableArithmeticPercent, rows.length, new Set(rows.map(r => r.uid)).size],
  [278, 1668, 193, 84, 84]);

// Prediction JSON has no display precision. Use a two-place minimum, ignoring
// serialization noise only. In particular, 0.021 stays 0.021, never 0.02.
function display(value) {
  assert.ok(Number.isFinite(value));
  const cents = value.toFixed(2);
  return Math.abs(value - Number(cents)) <= 1e-12 ? cents : String(value);
}
function evaluate({ pairs, prediction: [value, scale] }) {
  if (!pairs.length) return { verdict: 'unlocated' };
  if (pairs.length !== 1) return { verdict: 'ambiguous' };
  if (scale !== 'percent') return { verdict: 'scale' };
  const [pair] = pairs;
  const amount = cell => cell.replace(/[$\s]/g, '');
  const input = amount(pair.base) + ' -> ' + amount(pair.new) + ' = ' + display(value) + '%';
  const result = checkChange(input);
  assert.notEqual(result.status, 'skipped', input);
  return { verdict: result.status, input, expected: result.expected, reversed: !!result.reversed };
}

const results = rows.map(row => ({ uid: row.uid, table: row.table, order: row.order, ...evaluate(row) }));
// Score after checking. Never give the verdict function the reference as an operand.
for (const [index, result] of results.entries()) {
  const { derivation, reference, prediction, pairs } = rows[index];
  const [, after, before] = formula.exec(derivation.replace(/\s/g, ''));
  for (const pair of pairs) {
    assert.ok(pair.baseColumn !== pair.newColumn && clean(pair.base) === clean(before) && clean(pair.new) === clean(after));
  }
  assert.equal(checkChange(before + ' -> ' + after + ' = ' + reference.toFixed(2) + '%').status, 'pass', result.uid);
  if (result.input) {
    const correct = Math.abs(prediction[0] - reference) <= 1e-12;
    assert.equal(result.verdict, correct ? 'pass' : 'fail', result.uid);
  }
}

const count = verdict => results.filter(r => r.verdict === verdict).length;
const outcomes = { pass: count('pass'), fail: count('fail'), unlocated: count('unlocated'),
  ambiguous: count('ambiguous'), scale: count('scale') };
const matchesReverse = results.filter(r => r.reversed).length;
assert.deepEqual(outcomes, { pass: 48, fail: 27, unlocated: 5, ambiguous: 1, scale: 3 });
assert.equal(matchesReverse, 21);
console.log(JSON.stringify({
  sourceVerified: !!args.length, tables, questions, tableArithmeticPercent,
  selected: rows.length, checked: outcomes.pass + outcomes.fail, outcomes, matchesReverse,
  ...(details ? { results } : {}),
}, null, 2));
