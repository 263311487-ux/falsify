// Emit the standalone editor on stdout with --print. The default mode just
// checks that the embedded engine is byte-for-byte current after LF normalization.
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
  console.log('PASS scanner and offline editor use the same parser and rounding rules.');
}
