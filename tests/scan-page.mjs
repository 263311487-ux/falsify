// With --print, refresh the embedded engine. Otherwise check it and the bilingual samples.
import { scanReport } from '../bin/scan.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const page = read('docs/scan.html');
const modules = ['bin/records.mjs','bin/counts.mjs','bin/scan.mjs'].map(file => {
  const code = read(file).split('export function renderScan(')[0]
    .replace(/^import .+?;\n|^export /gm, '').trim();
  assert.doesNotMatch(code, /<\/script/i);
  return code;
});
const start = '// BEGIN SHARED SCAN\n', stop = '\n// END SHARED SCAN';
assert.equal(page.split(start).length,2);
assert.equal(page.split(stop).length,2);
const embedded = page.split(start)[1].split(stop)[0];
const current = modules.join('\n\n');
if (process.argv[2] === '--print') {
  process.stdout.write(page.replace(embedded, () => current));
} else {
  assert.ok(embedded === current, 'Refresh the scanner with node tests/scan-page.mjs --print in a separate file.');
  const samples = JSON.parse(page.split('<script type="application/json" id="weeklySample">')[1].split('</script>')[0]);
  const names = { draft:'draft.md', counts:'extract.csv', previous:'previous.md', reviewed:'reviewed.md', complete:'complete.csv' };
  for (const [key,file] of Object.entries(names)) {
    assert.equal(samples[1][key],read('docs/gaps/'+file).trimEnd(),file);
  }
  for (const {draft,counts,previous,reviewed,complete} of samples) {
    const check = (report,source,baseline) => scanReport(report,undefined,source,undefined,undefined,true,baseline);
    assert.equal(check(draft,counts).summary.passed,3);
    const missing = check(draft,counts,previous);
    assert.equal(missing.status,'incomplete');
    assert.deepEqual(missing.gaps.map(g => [g.reason,g.baselineLine]),[['missing-metric',5]]);
    assert.equal(check(reviewed,complete,previous).summary.passed,4);
    assert.equal(check(reviewed.replace(/([:：] ?)5%/,(_,prefix) => prefix+'9%'),complete,previous).status,'fail');
  }
  console.log('PASS scanner and offline editor use the same parser and rounding rules.');
}
