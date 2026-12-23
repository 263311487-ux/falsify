// Keep the browser's data and solver byte-for-byte aligned with the CLI.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { explore } from '../bin/explore.mjs';

const read = file => readFileSync(new URL('../'+file,import.meta.url),'utf8').replace(/\r\n/g,'\n');
const page = read('docs/explore.html');
const engine = read('bin/explore.mjs').replace(/^export /gm,'').trim();
const plan = JSON.parse(read('docs/explore/alarm.json'));
const start = '// BEGIN EXPLORE\n', end = '\n// END EXPLORE';
const open = '<script type="application/json" id="plan">';
for (const token of [start,end,open]) assert.equal(page.split(token).length,2);
const data = JSON.stringify(plan).replace(/</g,'\\u003c');
assert.doesNotMatch(engine, /<\/script/i);
const sync = page.split(open)[0] + open + data + page.slice(page.indexOf('</script>',page.indexOf(open)),page.indexOf(start)) +
  start + engine + end + page.split(end)[1];
if (process.argv[2] === '--print') {
  process.stdout.write(sync);
} else {
  assert.ok(sync === page, 'Embedded engine or plan differs. Refresh with --print.');
  assert.doesNotMatch(page, /<script[^>]+src=|\.innerHTML\s*=|\bfetch\(/i);
  const browser = runInNewContext(engine + '\nexplore', {TextEncoder});
  for (const candidate of [plan, JSON.parse(read('docs/explore/cache.json')),
    ...['independent','ambiguous','unexpected'].map(name => ({
      ...plan, observations:[JSON.parse(read('docs/explore/'+name+'.json'))]
    }))]) {
    assert.deepEqual(JSON.parse(JSON.stringify(browser(candidate))), explore(candidate));
  }
  console.log('PASS embedded exploration engine and examples');
}
