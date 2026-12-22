import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { reviewReport } from '../bin/review.mjs';

const read = name => readFileSync(new URL('../' + name, import.meta.url),'utf8').replace(/\r\n/g,'\n');
const sources = {
  development:['holdout.json','39b4e98018097ace5bd30f1168431d9ce6107c5c57d57b94475bf1cf17954d77'],
  blind:['blind.json','122d59476f1aee252277513157defed4ea9aeddfa33979d2722491cb84a87652'],
};
function replay([file, digest]) {
  const dataset = read('docs/review/' + file);
  const sha256 = text => createHash('sha256').update(text).digest('hex');
  assert.equal(sha256(dataset),digest);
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
    const numeric = report.checks.filter(r => ['count','rate','points','absolute','total','total-absolute'].includes(r.kind));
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
  return output;
}
const results = Object.fromEntries(Object.entries(sources).map(([name,source]) => [name,replay(source)]));
console.log(JSON.stringify(results,null,2));
for (const [name,result] of Object.entries(results)) {
  assert.equal(result.totals.wrongVerdict,0,name);
  assert.equal(result.totals.overreach,0,name);
  assert.equal(result.totals.supported,24,name);
  assert.ok(result.totals.correctlyJudged >= (name === 'blind' ? 9 : 19),name);
}
