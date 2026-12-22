// Optional historical replay from a Git checkout with both baseline commits.
// Reconstruct exact modules in memory. The case files supply data only.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { scanReport } from '../bin/scan.mjs';
import { reviewReport } from '../bin/review.mjs';

const root = fileURLToPath(new URL('../',import.meta.url));
const scanRevision = 'affe8f3b0a75ae9d4d835e58621f17faf703b22a';
const read = name => JSON.parse(readFileSync(new URL('../docs/audit/'+name,import.meta.url),'utf8'));
const digest = text => createHash('sha256').update(text).digest('hex');
const url = code => 'data:text/javascript;base64,'+Buffer.from(code).toString('base64');
function source(revision,name,hash) {
  const text = execFileSync('git',['show',revision+':bin/'+name+'.mjs'],{cwd:root,encoding:'utf8'});
  assert.equal(digest(text),hash);
  return text;
}
function countsAt(revision) {
  const records = source(revision,'records','e0ba4f3f92b4baaa40ebf2b3d545ec89f93565e5fbc574f330d4f2897d06e697');
  const counts = source(revision,'counts','39b13dcd126aa3959150782865bef0ac1698799e7bf9d549262cf924b408da68');
  return url(counts.replace('./records.mjs',url(records)));
}
const base = source(scanRevision,'scan','69ceba49f891e7ea6c78fbcf363a6de61affe50be468b37224408e7bf0a5654c');
const countsURL = countsAt(scanRevision);
const load = async text => (await import(url(text.replace('./counts.mjs',countsURL)))).scanReport;
const before = await load(base);
const changes = read('revisions.json');
const sets = [
  ['expressions.json','firstRevision','c0767c4eada3248055a853372ac69ae09f9fcf946d8acf317481a82b4ba55a7d'],
  ['transfer.json','secondRevision','f21906aa8a358f4ddc2468ba216820d3e2a3fb8aa8afcf61488076e0cbdb4660'],
  ['retest.json','thirdRevision','7c6f6c5f2fb921901c347968c406d799f14c41f66b9a0f4313cf4a495f7a178a'],
];
for (const [file,key,hash] of sets) {
  const lines = base.split('\n');
  for (const [start,end,text] of [...changes[key]].reverse())
    lines.splice(start,end-start,text);
  const text = lines.join('\n');
  assert.equal(digest(text),hash);
  const first = await load(text);
  const rows = read(file);
  const errors = {};
  for (const [name,scan] of [['before',before],[key,first],['current',scanReport]]) {
    errors[name] = 0;
    for (const row of rows) {
      const {status} = scan(row.input);
      assert.equal(status,name === 'current' ? row.expected : row[name],name+' '+row.input);
      if (status !== row.expected) errors[name]++;
    }
  }
  console.log(file,rows.length,'cases · disagreements',JSON.stringify(errors));
}

// Compare the same bilingual pairs with the reviewer before exact fractions.
const reviewRevision = '6f5c922c2123f7aea5bb5dccf928ee01faa5a916';
const prior = (name,hash) => source(reviewRevision,name,hash);
const mathURL = url(prior('percent-math','4aa120a0986937d7cea8cedab52e0620ebdebb1379a109a5291c5625ca4c71fb'));
const financeURL = url(prior('finance-review','77742779f2764da8629977b3331c851385dae7c9850b705695e06545b48f79b8')
  .replace('./percent-math.mjs',mathURL));
const extractURL = url(prior('review-extract','af4be9242f95fec3338fb677be5c46b5bb99c9f8afe6087b3962ecf79ca3edc5'));
const review = prior('review','c0e35fcae2df1d30a1e21ef2d5dc364f841e2e0917a0e97bd76c36e8ac51ed5e')
  .replace('./counts.mjs',countsAt(reviewRevision))
  .replace('./percent-math.mjs',mathURL)
  .replace('./finance-review.mjs',financeURL)
  .replace('./review-extract.mjs',extractURL);
const {reviewReport: oldReview} = await import(url(review));
const words = read('words.json');
for (const [name,run] of [['before',oldReview],['current',reviewReport]]) {
  const totals = {pass:0,fail:0,incomplete:0};
  for (const row of words) {
    const {status} = run(row.input);
    assert.equal(status,name === 'before' ? 'incomplete' : row.expected,name+' '+row.id);
    totals[status]++;
  }
  assert.deepEqual(totals,name === 'before' ? {pass:0,fail:0,incomplete:18} : {pass:6,fail:6,incomplete:6});
  console.log('words.json',words.length,'cases · '+name,JSON.stringify(totals));
}
