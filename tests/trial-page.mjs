// Embed the same scanner as the offline editor. The page is a public replay,
// not a secure way to hide answers. Use separate trial files for new studies.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const read = file => readFileSync(new URL('../docs/'+file,import.meta.url),'utf8').replace(/\r\n/g,'\n');
const plan = JSON.parse(read('trial/plan.json'));
const review = JSON.parse(read('trial/review.json'));
const history = JSON.parse(read('trial/history.json'));
const page = read('trial.html');
const start = '// BEGIN TRIAL SCAN\n', end = '\n// END TRIAL SCAN';
const engine = read('scan.html').split('// BEGIN SHARED SCAN\n')[1].split('\n// END SHARED SCAN')[0];
assert.ok(engine.includes('function scanReport('));
const open = '<script type="application/json" id="cases">';
const contents = page.split(open)[1].split('</script>')[0];
const notes = JSON.parse(read('trial/examples.json'));
const rows = notes.map(({id,zh}) => {
  const i = plan.findIndex(r => r.id === id);
  const {input,expected} = plan[i];
  const {expected:second,basis} = review.rows[i];
  assert.equal(review.rows[i].id,'q'+String(i+1).padStart(3,'0'));
  return {id,input,expected,review:second,before:history.runs.baseline.outcomes[i],
    group:id[0].toUpperCase(),note:{zh,en:basis}};
});
assert.equal(new Set(rows.map(r=>r.id)).size,rows.length);
assert.ok(rows.every(r=>r.note.zh && r.note.en));
const data = JSON.stringify(rows).replace(/</g,'\\u003c');
assert.equal(page.split(start).length,2);
assert.equal(page.split(end).length,2);
if (process.argv[2] === '--print') {
  process.stdout.write(page.split(start)[0].replace(contents,()=>data)+start+engine+end+page.split(end)[1]);
} else {
  assert.equal(contents,data);
  assert.ok(page.split(start)[1].split(end)[0] === engine,'Refresh the trial with --print');
  const result = runInNewContext(engine+'\nJSON.stringify(rows.map(r => scanReport(r.input).status))',
    {rows,TextDecoder,TextEncoder},{timeout:5000});
  assert.deepEqual(JSON.parse(result),rows.map(r=>r.expected));
  console.log('PASS offline trial questions, history, reviewer and embedded checker');
}
