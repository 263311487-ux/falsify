// Keep the browser's data and solver byte-for-byte aligned with the CLI.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { runBytes } from '../bin/discover-bytes.mjs';
import { discover } from '../bin/discover.mjs';

const read = file => readFileSync(new URL('../'+file,import.meta.url),'utf8').replace(/\r\n/g,'\n');
const page = read('docs/discover.html');
const engine = ['bin/discover.mjs','bin/discover-choice.mjs','bin/discover-bytes.mjs'].map(file => read(file).replace("import { forecastIncrements } from './discover.mjs';\n",'').replace(/^export /gm,'').trim()).join('\n\n');
const plan = JSON.parse(read('docs/discover/demo.json'));
const dial = JSON.parse(read('docs/discover/dial.json'));
assert.deepEqual(JSON.parse(page.split('id="dialPlan">')[1].split('</script>')[0]),dial);
const start = '// BEGIN DISCOVER\n', end = '\n// END DISCOVER';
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
  const browser = runInNewContext(engine + '\ndiscover', {TextEncoder});
  const measured = runInNewContext(engine + '\nrunBytes(discover)', {TextEncoder});
  assert.deepEqual(JSON.parse(JSON.stringify(measured)),runBytes(discover));
  for (const value of [31,32,33,null]) {
    const e = {index:6,source:'probe',value,control:'pass',independent:true};
    for (const events of [[],[e],[e,{withdraw:'probe'}],...(value===33 ? [[e,{expand:true}]] : [])]) {
      const candidate = {...plan,events};
      assert.deepEqual(JSON.parse(JSON.stringify(browser(candidate))), discover(candidate));
    }
  }
  console.log('PASS embedded discovery engine, competing rules, revisions and withdrawals');
}
