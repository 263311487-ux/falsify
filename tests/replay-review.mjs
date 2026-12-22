import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { reviewReport } from '../bin/review.mjs';

const read = name => readFileSync(new URL('../' + name, import.meta.url),'utf8').replace(/\r\n/g,'\n');
const dataset = read('docs/review/holdout.json');
const sha256 = text => createHash('sha256').update(text).digest('hex');
assert.equal(sha256(dataset),'39b4e98018097ace5bd30f1168431d9ce6107c5c57d57b94475bf1cf17954d77');
const rows = JSON.parse(dataset);
assert.equal(rows.length,36);
assert.equal(new Set(rows.map(x => x.id)).size,36);
const labels = ['pass','fail','abstain'];
const matrix = Object.fromEntries(labels.map(k => [k, { pass:0,fail:0,abstain:0 }]));
const reports = { pass:0, fail:0, incomplete:0 };
const details = [];
for (const { id, text, expected } of rows) {
  assert.ok(labels.includes(expected) && text.trim());
  const report = reviewReport(text);
  const numeric = report.checks.filter(r => ['count','rate','points'].includes(r.kind));
  const result = numeric.length === 1 && numeric[0].status !== 'skipped' ? numeric[0].status : 'abstain';
  matrix[expected][result]++;
  reports[report.status]++;
  details.push({ id, expected, result, status:report.status, reason:report.reason || numeric[0]?.reason });
}
const checked = details.filter(r => r.result !== 'abstain');
const totals = {
  supported:rows.filter(r => r.expected !== 'abstain').length,
  checked:checked.length, correctlyJudged:checked.filter(r => r.expected === r.result).length,
  wrongVerdict:checked.filter(r => r.expected !== r.result && r.expected !== 'abstain').length,
  overreach:checked.filter(r => r.expected === 'abstain').length,
};
const output = { matrix, totals, reports };
if (process.argv.includes('--details')) output.details = details;
console.log(JSON.stringify(output,null,2));
