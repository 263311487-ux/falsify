import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { hosts, prompts, snippet } from '../bin/hosts.mjs';

const read = path => readFileSync(new URL('../'+path,import.meta.url),'utf8').replace(/\r\n/g,'\n');
const page = read('docs/hosts.html');
const engine = read('bin/hosts.mjs').replace(/^export /gm,'').trim();
const start = '// BEGIN HOSTS\n', end = '\n// END HOSTS';
for (const marker of [start,end]) assert.equal(page.split(marker).length,2);
assert.doesNotMatch(engine,/<\/script/i);
const sync = page.split(start)[0]+start+engine+end+page.split(end)[1];
if (process.argv[2] === '--print') process.stdout.write(sync);
else {
  assert.ok(page===sync,'Refresh host profiles with --print');
  assert.doesNotMatch(page, /<script[^>]+src=|\.innerHTML\s*=|\bfetch\(/i);
  const sandbox = runInNewContext(engine + '\n({hosts,prompts,snippet})');
  assert.deepEqual(JSON.parse(JSON.stringify(sandbox.hosts)),hosts);
  assert.deepEqual({...sandbox.prompts},prompts);
  for (const {kind} of hosts.filter(h=>h.kind))
    assert.equal(sandbox.snippet(kind,'node','a b'),snippet(kind,'node','a b'));
  console.log('PASS offline host profiles, prompts and snippets');
}
