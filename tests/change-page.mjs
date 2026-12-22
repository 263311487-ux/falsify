import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkChange } from '../bin/change.mjs';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const page = read('docs/change.html');
const start = '// BEGIN CHANGE CORE\n', end = '// END CHANGE CORE';
assert.equal(page.split(start).length, 2);
assert.equal(page.split(end).length, 2);
const core = (read('bin/percent-math.mjs') + '\n' + read('bin/change.mjs').split('export function checkChanges(')[0])
  .replace(/^import .+?;\n|^export /gm, '').trim();
assert.doesNotMatch(core, /<\/script/i);
const embedded = page.split(start)[1].split(end)[0];
if (process.argv[2] === '--print') {
  process.stdout.write(page.split(start)[0] + start + core + '\n' + end + page.split(end)[1]);
} else {
  assert.ok(embedded === core + '\n', 'Refresh the standalone checker with node tests/change-page.mjs --print');
  const inputs = read('docs/finance/draft.txt').trim().split('\n').map(line => line.split(': ')[1]);
  const fixes = read('docs/finance/revised.txt').trim().split('\n').map(line => line.split(': ')[1]);
  const records = JSON.parse(read('docs/finance/changes.json')).rows;
  const coords = JSON.parse(page.match(/const coordinates = (.+)/)[1]);
  assert.equal(coords.length, inputs.length);
  for (const [index, input] of inputs.entries()) {
    const [table, row] = coords[index];
    const matches = records.filter(r => r.table === table && r.pairs[0]?.row === row);
    assert.equal(matches.length,1);
    const { pairs: [pair], prediction: [claim, scale] } = matches[0];
    assert.equal(scale,'percent');
    assert.equal(input, (pair.base + '->' + pair.new).replace(/[$\s]/g,'').replace('->',' -> ') + ' = ' + claim + '%');
    const result = checkChange(input);
    assert.equal(result.status, 'fail');
    assert.equal(input.split(' = ')[0] + ' = ' + result.expected, fixes[index]);
    assert.equal(checkChange(fixes[index]).status, 'pass');
  }
  console.log('PASS offline change checker uses CLI arithmetic and example corrections');
}
