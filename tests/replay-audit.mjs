// Optional historical replay from a Git checkout with the baseline commit.
// Reconstruct exact modules in memory. The case files supply data only.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { scanReport } from '../bin/scan.mjs';

const root = fileURLToPath(new URL('../',import.meta.url));
const revision = 'affe8f3b0a75ae9d4d835e58621f17faf703b22a';
const read = name => JSON.parse(readFileSync(new URL('../docs/audit/'+name,import.meta.url),'utf8'));
const digest = text => createHash('sha256').update(text).digest('hex');
const url = code => 'data:text/javascript;base64,'+Buffer.from(code).toString('base64');
function source(name,hash) {
  const text = execFileSync('git',['show',revision+':bin/'+name+'.mjs'],{cwd:root,encoding:'utf8'});
  assert.equal(digest(text),hash);
  return text;
}
const records = source('records','e0ba4f3f92b4baaa40ebf2b3d545ec89f93565e5fbc574f330d4f2897d06e697');
const counts = source('counts','39b13dcd126aa3959150782865bef0ac1698799e7bf9d549262cf924b408da68');
const base = source('scan','69ceba49f891e7ea6c78fbcf363a6de61affe50be468b37224408e7bf0a5654c');
const countsURL = url(counts.replace('./records.mjs',url(records)));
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
