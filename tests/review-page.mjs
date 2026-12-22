// Keep the offline document independent of servers and third-party scripts.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { reviewReport } from '../bin/review.mjs';

const read = name => readFileSync(new URL('../' + name,import.meta.url),'utf8').replace(/\r\n/g,'\n');
const page = read('docs/review.html');
const start = '// BEGIN REVIEW\n', end = '// END REVIEW';
assert.equal(page.split(start).length,2);
assert.equal(page.split(end).length,2);
const counts = read('bin/counts.mjs');
const decode = counts.slice(counts.indexOf('export function decodeReport('),counts.indexOf('export function summarize('));
const limit = counts.match(/^export const byteLimit = .*;$/m)[0];
const engine = [limit,decode,read('bin/percent-math.mjs'),read('bin/review-extract.mjs'),read('bin/finance-review.mjs'),read('bin/review.mjs')]
  .map(code => code.replace(/^import .+?;\n|^export /gm,'').trim()).join('\n\n');
assert.doesNotMatch(engine, /<\/script/i);
if (process.argv[2] === '--print') {
  process.stdout.write(page.split(start)[0]+start+engine+'\n'+end+page.split(end)[1]);
} else {
  assert.ok(page.split(start)[1].split(end)[0] === engine+'\n','Refresh the offline copy with --print');
  const samples = JSON.parse(page.split('id="samples">')[1].split('</script>')[0]);
  assert.equal(samples.length,4);
  for (const [index,pair] of samples.entries()) {
    if (index === 3) {
      const raw = JSON.parse(read('docs/finance/sentences.json'));
      assert.equal(pair[1],raw.rows.find(row => row.locations[0].table === 255).text);
      assert.equal(pair[1],read('docs/finance/sales.txt').trim());
      const cells = [raw.tableCheck.old,raw.tableCheck.now].map(side => side.cell.slice(1));
      assert.ok(page.includes("['"+cells.join("','")+"','3']"));
      for (const text of pair) {
        const { finance:f } = reviewReport(text);
        assert.equal(f.reason,'precision');
        assert.equal(f.expected,'16.7%');
        assert.equal(f.claimed,'15.2%');
      }
      continue;
    }
    const name = ['refunds','requests','signups'][index];
    assert.equal(pair[0],read('docs/review/'+name+'.txt').trim());
    if (!index) assert.equal(pair[1],read('docs/review/refunds-en.txt').trim());
    const expected = ['incomplete','pass','fail'][index];
    for (const input of pair) assert.equal(reviewReport(input).status,expected);
    assert.deepEqual(reviewReport(pair[0]).comparison,reviewReport(pair[1]).comparison);
  }
  console.log('PASS offline review engine, source files and bilingual examples');
}
