import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const server = fileURLToPath(new URL('../bin/mcp.mjs', import.meta.url));
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const req = (id, method, params) => ({ jsonrpc: '2.0', id, method, params });
const call = (id, args) => req(id, 'tools/call', { name: 'scan_report', arguments: args });
const initialize = protocolVersion => req(0, 'initialize', {
  protocolVersion, clientInfo: { name: 'test', version: '1' }, capabilities: {},
});
const ready = req(undefined, 'notifications/initialized');
const ping = id => req(id, 'ping');

function session(...frames) {
  const input = Buffer.concat(frames.map(f => Buffer.isBuffer(f) ? f :
    Buffer.from(JSON.stringify(f) + '\r\n')));
  const p = spawnSync(process.execPath, [server], {
    input, encoding: 'utf8', timeout: 15000, windowsHide: true,
    env: { ...process.env, FALSIFY_LEAN: server + '.missing' },
  });
  if (p.error) throw p.error;
  assert.equal(p.status, 0, p.stderr);
  assert.equal(p.stderr, '');
  assert.doesNotMatch(p.stdout, /PrivateLabel|PrivateProse|"input":/);
  return p.stdout.trimEnd().split('\n').map(line => JSON.parse(line));
}

const latest = '2025-11-25';
const table = '| Metric | Count | Total | Rate |\n|---|---|---|---|\n|PrivateLabel|15|150|10%|';
const results = session(
  initialize(latest), ready, ping('ping'), req(1, 'tools/list'),
  req(undefined, 'notifications/cancelled', { requestId: 'ping' }),
  call(2, { report: 'PrivateProse\n\n7/20 (30%)' }),
  call(3, { report: '7/20 = 35%' }),
  call(4, { report: 'PrivateProse' }),
  call(5, { report: table, evidence: 'PrivateLabel 60/150' }),
  call(6, { report: 'signup: 30%', evidence: 'metric,count,total\nsignup,7,20' }),
  call(7, { report: '注册: 35%', evidence: 'metric\tcount\ttotal\n注册\t7\t20' }),
  call(8, { report: 'X'.repeat(65537) }),
);
assert.deepEqual(results.map(r => r.id), [0, 'ping', 1, 2, 3, 4, 5, 6, 7, 8]);
assert.ok(results.every(r => r.jsonrpc === '2.0'));
const [init, pong, listed, ...scans] = results.map(r => r.result);
assert.equal(init.protocolVersion, latest);
assert.equal(init.serverInfo.version, pkg.version);
assert.deepEqual(init.capabilities, { tools: {} });
assert.deepEqual(pong, {});
assert.deepEqual(listed.tools.map(t => t.name), ['scan_report']);
const [{ inputSchema, annotations }] = listed.tools;
assert.deepEqual(inputSchema.required, ['report']);
assert.deepEqual(Object.keys(inputSchema.properties).sort(), ['evidence', 'pool', 'report']);
assert.equal(inputSchema.properties.pool.type, 'string');
assert.equal(inputSchema.properties.pool.minLength, 1);
assert.equal(inputSchema.additionalProperties, false);
assert.equal(annotations.readOnlyHint, true);
assert.equal(annotations.openWorldHint, false);

const data = scans.map(result => {
  assert.equal(result.isError, false);
  assert.equal(result.content[0].type, 'text');
  assert.equal(result.structuredContent.engine, 'exact');
  return result.structuredContent;
});
assert.deepEqual(data.map(r => r.status),
  ['fail', 'pass', 'incomplete', 'fail', 'fail', 'pass', 'incomplete']);
assert.equal(data[0].results[0].line, 3);
assert.equal(data[0].results[0].expectedPercent, '35%');
assert.equal(data[3].results[0].evidence.match, false);
assert.equal(data[3].results[0].evidence.expectedPercent, '40%');
assert.equal(data[4].results[0].kind, 'source');
assert.equal(data[4].results[0].evidence.expectedPercent, '35%');
assert.match(scans[4].content[0].text, /35%/);
assert.match(scans[5].content[0].text, /35%/);
assert.doesNotMatch(JSON.stringify(scans), /undefined|signup|注册/);
assert.equal(data[4].results[0].evidence.evidenceLine, 2);
assert.equal(data[5].results[0].evidence.evidenceLine, 2);
assert.equal(data[6].reason, 'document-too-large');

// A pooled source preserves group counts and lines, never names, in both transports.
const pool = 'PrivateLabelTotal';
const report = 'PrivateLabelTotal: 40%';
const evidence = 'metric,count,total\nPrivateLabelA,1,5\nPrivateLabelB,7,15';
const parts = [{ expected: '1/5', evidenceLine: 2 }, { expected: '7/15', evidenceLine: 3 }];
for (const version of [latest, '2024-11-05']) {
  const [, ...replies] = session(initialize(version), ready,
    call(1, { report, evidence, pool }),
    call(2, { report, evidence: evidence + '\nPrivateLabelTotal,2,5', pool }),
    call(3, { report: 'PrivateLabelA: 20%\nPrivateLabelB: 46.7%\n' + report,
      evidence: evidence + '\nPrivateLabelTotal,8,20', pool }),
    call(4, { report: 'PrivateLabelTotal: 33.3%', evidence, pool }),
    call(5, { report: 'PrivateLabelTotal: 8/20 (40%)', pool }),
    call(6, { report, evidence, pool: 'PrivateLabelMissing' }),
    call(7, { report, evidence: evidence + '\nPrivateLabelTOTAL,8,20', pool }),
  );
  assert.doesNotMatch(JSON.stringify(replies), /undefined/);
  const pooled = replies.map(({ result }) => {
    assert.equal(result.isError, false);
    return version === latest ? result.structuredContent : JSON.parse(result.content[1].text);
  });
  assert.deepEqual(pooled.map(r => r.status), ['pass', 'fail', 'pass', 'fail', 'incomplete', 'incomplete', 'incomplete']);
  assert.equal(pooled[6].reason,'pool-conflict');
  assert.equal(pooled[6].evidenceLine,4);
  const total = pooled[0].results[0].evidence;
  assert.equal(total.expected, '8/20');
  assert.equal(total.expectedPercent, '40%');
  assert.equal('evidenceLine' in total, false);
  assert.deepEqual(total.pool, { parts });
  const wrong = pooled[1].results[0].evidence;
  assert.equal(wrong.expected, '8/20');
  assert.equal(wrong.evidenceLine, 4);
  assert.deepEqual(wrong.pool, { parts, supplied: '2/5', match: false });
  const right = pooled[2].results[2].evidence;
  assert.equal(right.evidenceLine, 4);
  assert.deepEqual(right.pool, { parts, supplied: '8/20', match: true });
  assert.equal(pooled[3].results[0].evidence.expectedPercent, '40.0%');
  assert.match(replies[3].result.content[0].text, /40\.0%/);
}

// Negotiate old clients and fall back to the newest supported version.
for (const version of ['2024-11-05', '2025-03-26', '2025-06-18', 'unknown']) {
  const [hello, scan, batch] = session(initialize(version), ready,
    call('a', { report: 'PrivateLabel: 30%', evidence: 'metric,count,total\nPrivateLabel,7,20' }),
    [ping(3), ping(4)]);
  assert.equal(hello.result.protocolVersion, version === 'unknown' ? latest : version);
  const payload = version < '2025-06-18'
    ? JSON.parse(scan.result.content[1].text) : scan.result.structuredContent;
  assert.equal(payload.status, 'fail');
  assert.equal(payload.results[0].evidence.expectedPercent, '35%');
  assert.equal(payload.results[0].evidence.evidenceLine, 2);
  assert.match(scan.result.content[0].text, /35%/);
  if (version === '2025-03-26') assert.deepEqual(batch.map(r => r.id), [3, 4]);
  else assert.equal(batch.error.code, -32600);
}

// Invalid frames and tool arguments cannot start other operations or desync stdin.
const invalid = session(
  req(1, 'tools/list'), req(2, 'initialize', {}), initialize(latest), ready,
  req(3, 'resources/list'), req(4, 'tools/call', { name: 'install' }),
  call(5, { report: '7/20 (35%)', file: 'PrivateProse' }),
  call(6, { report: 123 }), call(7, { report: '', evidence: {} }),
  call(8, { report: '7/20 (35%)', lean: true }),
  call(9, { report, evidence, pool: 42 }), call(10, { report, evidence, pool: '' }),
  call(11, { report, evidence, pool: ' \t' }), call(12, { report: '合计：40%', evidence, pool: null }),
  Buffer.from('{\n'), Buffer.from([255, 10]), ping(null),
  Buffer.from('X'.repeat(1024 * 1024 + 1) + '\n'), ping('recovered'),
);
assert.match(invalid.find(r=>r.id===12).result.content[0].text,/合计指标名/);
assert.deepEqual(invalid.map(r => r.error?.code ?? (r.result.isError ? 'tool' : r.id)), [
  -32002, -32602, 0, -32601, -32602, 'tool', 'tool', 'tool', 'tool',
  'tool', 'tool', 'tool', 'tool',
  -32700, -32700, -32600, -32600, 'recovered',
]);
console.log('PASS stdio MCP versions, tool calls, evidence, pooled counts, privacy and frame recovery.');
