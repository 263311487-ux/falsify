// Build the offline audit from the same modules as the CLI. Print to a separate file.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { runAudit } from '../bin/audit.mjs';

const read = name => readFileSync(new URL('../'+name,import.meta.url),'utf8').replace(/\r\n/g,'\n');
function code(module, end) {
  return read('bin/'+module+'.mjs').split(end)[0]
    .replace(/^(?:import |export \{).+?;\n|^export /gm,'').trim();
}
const engine = [
  code('records'),code('counts','export const errors'),
  'const checkReport = (() => {',code('observed'),code('report','export function renderReport'),'return checkReport; })();',
  'const scanReport = (() => {',code('scan','const scanErrors'),'return scanReport; })();',
  'const reviewReport = (() => {',
  code('percent-math'),code('review-extract'),code('finance-review','export function financeExplanation'),
  code('review','const notices'),'return reviewReport; })();',
  code('audit','export function renderAudit'),
  code('mutate','export function renderMutations'),
].join('\n\n');
assert.doesNotMatch(engine, /<\/script|\b(?:import|export)\s+\{/i);
const page = read('docs/audit.html');
const start = '// BEGIN AUDIT\n', stop = '// END AUDIT';
assert.equal(page.split(start).length,2);
assert.equal(page.split(stop).length,2);
if (process.argv[2] === '--print') {
  process.stdout.write(page.split(start)[0]+start+engine+'\n'+stop+page.split(stop)[1]);
} else {
  assert.ok(page.split(start)[1].split(stop)[0] === engine+'\n','Refresh the offline audit with --print');
  const result = runInNewContext(engine+'\nJSON.stringify(runAudit())',{ TextEncoder,TextDecoder },{timeout:5000});
  assert.deepEqual(JSON.parse(result),runAudit());
  const { mutationStudy } = await import('../bin/mutate.mjs');
  const study = runInNewContext(engine+'\nJSON.stringify(mutationStudy())',{ TextEncoder,TextDecoder },{timeout:5000});
  assert.deepEqual(JSON.parse(study),mutationStudy());
  console.log('PASS offline audit and CLI share inputs, code, verdicts and blind spots');
}
