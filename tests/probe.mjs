import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { PassThrough } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { probe } from '../bin/probe.mjs';

const cli = fileURLToPath(new URL('../bin/falsify-skill.mjs', import.meta.url));
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const marker = 'PrivateProbeInput';
function run(...args) {
  const p = spawnSync(process.execPath, [cli, '--probe', ...args], {
    input:marker, timeout:15000, windowsHide:true, encoding:'utf8',
  });
  if (p.error) throw p.error;
  assert.ok(!(p.stdout+p.stderr).includes(marker));
  return p;
}
const json = run('--json');
assert.equal(json.status, 0, json.stderr);
assert.equal(json.stderr, '');
const report = JSON.parse(json.stdout);
assert.equal(report.ok, true);
assert.equal(report.scope, 'local-stdio');
assert.equal(report.hostInvoked, false);
assert.equal(report.serverVersion, pkg.version);
assert.deepEqual(report.tools, ['scan_report','compare_hypotheses','discover_rules','audit_variables','design_measurement','self_audit']);
assert.deepEqual(report.checks, ['initialize','tools/list','arithmetic','comparison','withdrawal',
  'discovery','failed-control','variables','missing-order','measurement','revision','expansion','structure','self-audit']);
const human = run();
assert.equal(human.status, 0, human.stderr);
assert.match(human.stdout, /No host invoked/);
assert.match(human.stdout, /PASS/);
assert.match(human.stdout, /audit_variables/);
assert.match(human.stdout, /design_measurement/);
for (const args of [['--json', '--json'], ['--file', marker], [marker]]) {
  const bad = run(...args);
  assert.equal(bad.status, 1);
  assert.equal(bad.stdout, '');
  assert.match(bad.stderr, /--probe/);
}

// Alter one response in transit. Retain the real server, without touching files.
async function fault(stage, change) {
  const result = await probe((exe, args, options) => {
    assert.equal(options.env.HOME, undefined);
    assert.equal(options.env.NODE_OPTIONS, undefined);
    const child = spawn(exe, args, options);
    const stdout = new PassThrough();
    createInterface({input:child.stdout}).on('line', line => {
      const message = JSON.parse(line);
      if (report.checks[message.id-1] === stage) {
        const altered = change(message);
        line = typeof altered === 'string' ? altered : JSON.stringify(message);
      }
      const frame = Buffer.from(line + '\n');
      stdout.write(frame.subarray(0, 2));
      stdout.write(frame.subarray(2));
    });
    return {stdin:child.stdin, stdout, stderr:child.stderr,
      kill:child.kill.bind(child), on:child.on.bind(child)};
  });
  assert.equal(result.ok, false, stage);
  assert.equal(result.stage, stage);
  assert.ok(result.error);
  assert.ok(!JSON.stringify(result).includes(marker));
}
await fault('initialize', () => marker);
await fault('initialize', () => 'x'.repeat(65537));
await fault('initialize', m => { m.id++; });
await fault('initialize', m => { m.error = {code:-1, message:marker}; });
await fault('initialize', m => JSON.stringify(m) + '\n' + marker);
await fault('tools/list', m => { m.result.tools.pop(); });
await fault('arithmetic', m => { m.result.structuredContent.status = 'pass'; });
await fault('comparison', m => { m.result.isError = true; });
await fault('withdrawal', m => { m.result.structuredContent.remaining = ['A']; });
await fault('discovery', m => { m.result.structuredContent.next = 7; });
await fault('failed-control', m => { m.result.structuredContent.history[0].used = true; });
await fault('variables', m => { m.result.structuredContent.solutions[0].retest = 'survived'; });
await fault('variables', m => { m.result.structuredContent.witness = null; });
await fault('variables', m => { m.result.structuredContent.solutions[0].witness = [1,3]; });

await fault('missing-order', m => { m.result.structuredContent.next = {trace:'C'}; });
await fault('measurement', m => { m.result.structuredContent.count = 1; });
await fault('measurement', m => { m.result.structuredContent.next.predictions[0].value += 10; });
await fault('measurement', m => { m.result.structuredContent.next.trace = 'XCL'; });

await fault('revision', m => { m.result.structuredContent.status = 'survived'; });
await fault('revision', m => { m.result.structuredContent.next.boundary.prediction = 7; });

await fault('expansion', m => { m.result.structuredContent.terms[1].weight = 1; });
await fault('expansion', m => { m.result.structuredContent.retests = 2; });

await fault('structure', m => { m.result.structuredContent.model.kind = 'window'; });
await fault('structure', m => { m.result.structuredContent.next.predictions[0].value = 9; });

const timeout = await probe((exe, _, opts) => spawn(exe, ['-e', 'setInterval(()=>{},1000)'], opts), 100);
assert.equal(timeout.ok, false);
assert.equal(timeout.error, 'Timed out');
const earlyExit = await probe((exe, _, opts) => spawn(exe, ['-e', 'process.exit(0)'], opts));
assert.equal(earlyExit.ok, false);
assert.equal(earlyExit.stage, 'initialize');
const noisy = await probe((exe, _, opts) => spawn(exe, ['-e', 'console.error("' + marker + '")'], opts));
assert.equal(noisy.ok, false);
assert.ok(!JSON.stringify(noisy).includes(marker));
console.log('Local MCP probe verified, including malformed replies, wrong conclusions and timeout.');
