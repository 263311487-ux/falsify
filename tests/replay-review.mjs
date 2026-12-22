import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { reviewReport } from '../bin/review.mjs';

const read = name => readFileSync(new URL('../' + name, import.meta.url),'utf8').replace(/\r\n/g,'\n');
const sources = {
  development:['holdout.json','39b4e98018097ace5bd30f1168431d9ce6107c5c57d57b94475bf1cf17954d77',36,24],
  blind:['blind.json','122d59476f1aee252277513157defed4ea9aeddfa33979d2722491cb84a87652',36,24],
  roundC:['round-c.json','50d2a4b123404e6638b124268412e8a30d419cd5276112288e117cbfd19dbcba',48,32],
  roundD:['round-d.json','3bfed40e410bf55c13b7a13db682c77923b2c941499594e9d0d4dd28791007cb',30,20],
};
// Keep both the original score and the reviewed label. The product sees
// only the text. The correction follows the existing integer rounding rule.
const errata = JSON.parse(read('docs/review/errata.json'));
function replay([file, digest, size]) {
  const dataset = read('docs/review/' + file);
  const sha256 = text => createHash('sha256').update(text).digest('hex');
  assert.equal(sha256(dataset),digest);
  const rows = JSON.parse(dataset);
  assert.equal(rows.length,size);
  assert.equal(new Set(rows.map(x => x.id)).size,size);
  const labels = ['pass','fail','abstain'];
  const matrix = Object.fromEntries(labels.map(k => [k, { pass:0,fail:0,abstain:0 }]));
  const reports = { pass:0, fail:0, incomplete:0 };
  const details = [];
  const corrections = errata.filter(r => r.file === file);
  for (const correction of corrections) {
    assert.equal(rows.find(r => r.id === correction.id)?.expected,correction.original);
    assert.ok(correction.reason && labels.includes(correction.corrected));
  }
  for (const { id, text, expected:original } of rows) {
    assert.ok(labels.includes(original) && text.trim());
    const report = reviewReport(text);
    const expected = corrections.find(r => r.id === id)?.corrected || original;
    const numeric = report.checks.filter(r => ['count','rate','points','absolute','total','total-absolute'].includes(r.kind));
    assert.ok(numeric.filter(r => r.status !== 'skipped').length <= 1, id);
    const result = numeric.find(r => r.status !== 'skipped')?.status || 'abstain';
    matrix[expected][result]++;
    reports[report.status]++;
    details.push({ id, original, expected, result, status:report.status, reason:report.reason || numeric[0]?.reason });
  }
  const checked = details.filter(r => r.result !== 'abstain');
  const totals = {
    supported:details.filter(r => r.expected !== 'abstain').length,
    checked:checked.length, correctlyJudged:checked.filter(r => r.expected === r.result).length,
    wrongVerdict:checked.filter(r => r.expected !== r.result && r.expected !== 'abstain').length,
    overreach:checked.filter(r => r.expected === 'abstain').length,
  };
  const output = { matrix, totals, reports };
  if (corrections.length) output.originalLabels = {
    correctlyJudged:checked.filter(r => r.original === r.result).length,
    conflicts:checked.filter(r => r.original !== r.result).map(({ id, original, result }) => ({ id, original, result })),
  };
  if (process.argv.includes('--details')) output.details = details;
  return output;
}
const results = Object.fromEntries(Object.entries(sources).map(([name,source]) => [name,replay(source)]));
console.log(JSON.stringify(results,null,2));
for (const [name,result] of Object.entries(results)) {
  assert.equal(result.totals.wrongVerdict,0,name);
  assert.equal(result.totals.overreach,0,name);
  const [,,size,minimum] = sources[name];
  assert.equal(result.totals.supported,size * 2 / 3,name);
  assert.ok(result.totals.correctlyJudged >= minimum,name);
}
