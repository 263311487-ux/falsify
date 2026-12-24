import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const server = fileURLToPath(new URL('../bin/mcp.mjs', import.meta.url));
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const req = (id, method, params) => ({ jsonrpc: '2.0', id, method, params });
const call = (id, args) => req(id, 'tools/call', { name: 'scan_report', arguments: args });
const compare = (id, args) => req(id, 'tools/call', { name: 'compare_hypotheses', arguments: args });
const discover = (id, args) => req(id, 'tools/call', { name: 'discover_rules', arguments: args });
const audit = (id, args) => req(id, 'tools/call', { name: 'audit_variables', arguments: args });
const measure = (id, args) => req(id, 'tools/call', { name: 'design_measurement', arguments: args });
const selfAudit = (id, args) => req(id, 'tools/call', { name: 'self_audit', arguments: args });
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
assert.deepEqual(listed.tools.map(t => t.name), ['scan_report', 'compare_hypotheses', 'discover_rules', 'audit_variables', 'design_measurement', 'self_audit']);
const selfAuditPlan = { plan: { cases: [{ id: 'ok', text: 'Signup 1200 people\nSignup: 8%', evidence: 'Signup 1200/15000', expected: 'pass' }], mutations: [{ id: 'bad', text: 'Signup 999 people\nSignup: 8%', evidence: 'Signup 1200/15000', expected: 'fail', mutationType: 'unbound-body-count' }] } };
const selfAuditReply = session(initialize(latest), ready, selfAudit(1, selfAuditPlan))[1].result.structuredContent;
assert.equal(selfAuditReply.status, 'fail');
assert.equal(selfAuditReply.summary.missedErrors, 1);
assert.equal(selfAuditReply.blindSpots[0].class, 'unbound-body-count');
const badSelfAudit = session(initialize(latest), ready, selfAudit(1, { plan: { cases: selfAuditPlan.plan.cases, mutations: selfAuditPlan.plan.mutations, extra: true } }))[1];
assert.equal(badSelfAudit.result.isError, true);
const privatePlan = {
  cases: [{ id: 'privatecase', text: 'PrivateProse\nPrivateLabel: 50%', evidence: 'PrivateLabel 1/2', expected: 'pass' }],
  mutations: [{ id: 'privatefault', text: 'PrivateLabel: 60%', evidence: 'PrivateLabel 1/2', expected: 'fail', baseCase: 'privatecase' }],
};
for (const version of [latest, '2024-11-05']) {
  const reply = session(initialize(version), ready, selfAudit(1, { plan: privatePlan }))[1].result;
  assert.doesNotMatch(JSON.stringify(reply), /privatecase|privatefault|expected"|baseCase|1\/2|60%/);
  const report = reply.structuredContent ?? JSON.parse(reply.content[1].text);
  assert.equal(report.status, 'pass');
  assert.equal(report.coverage, 1);
  assert.equal(report.summary.detectedErrors, 1);
}
const invalidPlans = [
  { cases: [] }, { mutations: [] },
  { cases: [{ ...privatePlan.cases[0], baseCase: 'missing' }] },
  { cases: [{ ...privatePlan.cases[0], mutationType: 'extra' }] },
  { cases: Array.from({length: 51}, (_, i) => ({ ...privatePlan.cases[0], id: 'c' + i })) },
  { mutations: Array.from({length: 51}, (_, i) => ({ ...privatePlan.mutations[0], id: 'm' + i })) },
  { cases: [{ ...privatePlan.cases[0], text: '汉'.repeat(19000), evidence: '字'.repeat(3000) }] },
];
const invalidAudits = session(initialize(latest), ready, ...invalidPlans.map((change, i) =>
  selfAudit(i + 1, { plan: { ...privatePlan, ...change } })));
for (const response of invalidAudits.slice(1)) assert.equal(response.result.isError, true);
const noFault = { ...privatePlan, mutations: [{ ...privatePlan.mutations[0], expected: 'pass', text: 'PrivateLabel: 50%' }] };
const noFaultReply = session(initialize(latest), ready, selfAudit(1, { plan: noFault }))[1].result;
assert.equal(noFaultReply.structuredContent.status, 'incomplete');
assert.equal(noFaultReply.structuredContent.coverage, null);
assert.doesNotMatch(noFaultReply.content[0].text, /Coverage null/);
const [{ inputSchema, annotations }] = listed.tools;
assert.deepEqual(inputSchema.required, ['report']);
assert.deepEqual(Object.keys(inputSchema.properties).sort(), ['baseline', 'evidence', 'pool', 'records', 'report', 'requireEvidence']);
assert.equal(inputSchema.properties.baseline.type, 'string');
assert.equal(inputSchema.properties.requireEvidence.type, 'boolean');
assert.equal(inputSchema.properties.requireEvidence.default, false);
assert.equal(inputSchema.properties.pool.type, 'string');
assert.equal(inputSchema.properties.pool.minLength, 1);
const recordSchema = inputSchema.properties.records;
assert.equal(recordSchema.type, 'object');
assert.equal(recordSchema.additionalProperties, false);
assert.deepEqual(recordSchema.required, ['id', 'outcome']);
assert.deepEqual(Object.keys(recordSchema.properties).sort(), ['group', 'id', 'no', 'outcome', 'yes']);
assert.ok(Object.values(recordSchema.properties).every(p => p.type === 'string' && p.minLength === 1));
assert.deepEqual(recordSchema.dependentRequired, { yes: ['no'], no: ['yes'] });
assert.equal(inputSchema.additionalProperties, false);
assert.equal(annotations.readOnlyHint, true);
assert.equal(annotations.openWorldHint, false);

const measurementTool = listed.tools[4];
assert.deepEqual(measurementTool.annotations, annotations);
assert.deepEqual(measurementTool.inputSchema.required, ['plan']);
assert.equal(measurementTool.inputSchema.additionalProperties, false);
const measurementPlan = measurementTool.inputSchema.properties.plan;
assert.deepEqual(measurementPlan.required, ['version', 'alphabet', 'records', 'events']);
assert.equal(measurementPlan.additionalProperties, false);
const { alphabet, records: traces, events: tests } = measurementPlan.properties;
assert.deepEqual([alphabet.minLength, alphabet.maxLength, traces.minItems, traces.maxItems, tests.maxItems], [2,4,2,32,12]);
assert.deepEqual(traces.items.oneOf.map(s => s.required), [['trace','value'],['counts','value']]);
assert.deepEqual(tests.items.required, ['trace','control','value']);
assert.ok([...traces.items.oneOf, tests.items].every(s => s.additionalProperties === false));
assert.deepEqual(tests.items.properties.control.enum, ['pass','fail','unknown']);
assert.equal(traces.items.oneOf[0].properties.trace.maxLength, 16);
assert.equal(tests.items.properties.trace.maxLength, 4);
const revision = measurementPlan.properties.revision;
assert.deepEqual([revision.maxItems, revision.items.properties.trace.maxLength], [12,8]);
const revise = JSON.parse(readFileSync(new URL('../docs/revise.json', import.meta.url), 'utf8'));
const { expansion: expansionSchema, contrast } = measurementPlan.properties;
assert.deepEqual([expansionSchema.maxItems, expansionSchema.items.properties.trace.maxLength], [64,10]);
assert.deepEqual(contrast.required,['trace','control','value']);
const expand = JSON.parse(readFileSync(new URL('../docs/expand.json', import.meta.url), 'utf8'));
const structureSchema=measurementPlan.properties.structure;
assert.deepEqual([structureSchema.maxItems,structureSchema.items.properties.trace.maxLength],[40,10]);
const structural=JSON.parse(readFileSync(new URL('../docs/structure.json', import.meta.url),'utf8'));
const auditPair = measurementPlan.properties.challenge;
assert.equal(auditPair.maxItems, 2);
assert.deepEqual(auditPair.items, {
  ...tests.items, properties:{...tests.items.properties, trace:{...tests.items.properties.trace, minLength:8, maxLength:8}},
});
const pairPlan = JSON.parse(readFileSync(new URL('../docs/measure-challenge.json', import.meta.url), 'utf8'));
const firstReading = { trace:'AAABBABB', control:'pass', value:2 };
const secondReading = { trace:'AABAABBB', control:'pass', value:3 };

const ordered = {
  version: 1, alphabet: 'CLX', records: [{trace:'CL',value:1},{trace:'LC',value:2}], events: [],
};
const counts = ordered.records.map(({value}) => ({counts:[1,1,0],value}));
const withOrder = (id, changes = {}) => measure(id, {plan:{...ordered, ...changes}});
for (const version of [latest, '2025-06-18', '2025-03-26', '2024-11-05']) {
  const read = ({ result }) => {
    assert.equal(result.isError, false);
    const old = version < '2025-06-18';
    assert.equal('structuredContent' in result, !old);
    assert.equal(result.content.length, old ? 2 : 1);
    const payload = old ? JSON.parse(result.content[1].text) : result.structuredContent;
    assert.ok(result.content[0].text.includes(payload.status));
    return payload;
  };
  const [missing, fit, impossible] = session(initialize(version), ready,
    withOrder(1, {records:counts}), withOrder(2),
    withOrder(3, {records:[ordered.records[0], {trace:'CL', value:2}]})).slice(1).map(read);
  assert.deepEqual([missing.status, missing.witness, missing.next], ['need-traces', [1,2], null]);
  assert.deepEqual([impossible.status, impossible.next], ['same-trace-conflict', null]);
  assert.deepEqual([fit.status, fit.witness, fit.count, fit.next.purpose], ['open', [1,2], 2, 'distinguish']);
  const {trace} = fit.next;
  assert.match(trace, /^[CLX]{1,4}$/);
  // The two simplest rules differ only in counting C versus L.
  const freq = token => trace.split(token).length - 1;
  assert.notEqual(freq('C'), freq('L'));
  const value = freq('C') + freq('LC');
  const event = control => ({events:[{trace, control, value}]});
  const [pass, fail, unknown, replay] = session(initialize(version), ready,
    withOrder(1, event('pass')), withOrder(2, event('fail')),
    withOrder(3, event('unknown')), withOrder(4)).slice(1).map(read);
  assert.deepEqual([pass.status, pass.count, pass.retests, pass.next.purpose], ['pending', 1, 0, 'retest']);
  assert.deepEqual([pass, fail, unknown].map(r => r.history[0].used), [true, false, false]);
  assert.deepEqual(pass.history[0].predictions, fit.next.predictions);
  assert.deepEqual([fail.count, unknown.count], [2, 2]);
  assert.deepEqual(fit, replay);
  // Replay a revision on fresh readings through both result transports.
  const readings = [['C',1],['CCXL',3],['LXL',2],['L',1]];
  const actions = readings.map(([trace,value]) => ({trace, value, control:'pass'}));
  const [changed, selected, checked] = session(initialize(version), ready,
    ...[2,3,4].map(n => withOrder(n, {events:actions.slice(0,n)}))).slice(1).map(read);
  assert.equal(changed.history[1].predictions[0].value, 2);
  assert.equal(changed.history[1].revised, true);
  assert.deepEqual([changed.status, changed.count], ['open', 5]);
  assert.deepEqual([selected.status, selected.retests], ['pending', 0]);
  assert.deepEqual([checked.status, checked.retests, checked.candidates], ['survived', 1, ['+C+L-CL']]);

  // A mismatch can eliminate the rule. Only a trusted split eliminates the family.
  const {challenge, ...before} = pairPlan;
  const a = firstReading, b = secondReading;
  const challengeCall = (id, ...readings) => measure(id, {plan:{...before, challenge:readings}});
  const responses = session(initialize(version), ready, measure(1, {plan:before}), measure(2, {plan:pairPlan}),
    challengeCall(3, a), challengeCall(4, a, b), challengeCall(5, a, {...b, control:'fail'}),
    challengeCall(6, {...a, control:'unknown', value:null}, b), challengeCall(7, a, {...b, value:2}),
    challengeCall(8, {...a, value:3}), challengeCall(9, {...a, value:3}, b),
  ).slice(1);
  assert.match(responses[0].result.content[0].text, /"challenge": \[\]/);
  for (const {result} of responses.slice(1)) assert.doesNotMatch(result.content[0].text, /survived|undefined|rules? fit/);
  const [prior, ...current] = responses.map(read);
  assert.equal(prior.status, 'survived');
  assert.deepEqual(current.map(r => r.status), [
    'challenge-pending','challenge-pending','family-refuted','inconclusive',
    'rule-refuted','challenge-matched','rule-refuted','rule-refuted',
  ]);
  for (const r of current) {
    assert.deepEqual(r.prior, prior);
    assert.equal(r.next, null);
    assert.deepEqual(r.challenge.traces, [a.trace, b.trace]);
    assert.equal(r.challenge.prediction, 2);
    assert.equal(r.challenge.split, r.status === 'family-refuted');
    assert.equal(r.challenge.nextTrace, r.challenge.traces[r.challenge.observations.length] ?? null);
  }
  assert.deepEqual(current[3].challenge.observations.map(o => o.used), [true,false]);

  const newReadings = [['BBBBAAAA',5],['BBAAAAA',7],['AAAABABA',7],['ABABBAAB',4]]
    .map(([trace,value]) => ({trace,value,control:'pass'}));
  const replayRevision = (n, events) => measure(n, {plan:{...revise,revision:events}});
  const revised = session(initialize(version),ready,
    ...[0,1,2,3,4].map(n => replayRevision(n,newReadings.slice(0,n))),
    replayRevision(5,[{...newReadings[0],control:'fail'}])).slice(1);
  assert.match(revised[2].result.content[0].text,/outside rival.*predicts 8/);
  const [opened, narrowed, sole, once, twice, ignored] = revised.map(read);
  assert.deepEqual([opened.prior.status,opened.status,opened.count],['challenge-matched','open',15]);
  assert.equal(narrowed.count,5);
  assert.deepEqual([sole.rule,sole.status,sole.retests],['+A+AAAA','pending',0]);
  assert.deepEqual([once.status,once.retests,twice.status,twice.retests],['pending',1,'survived',2]);
  assert.deepEqual([ignored.count,ignored.history[0].used],[15,false]);

  const expanded={...expand,expansion:[
    ['BABA',2],['ABABA',4],['BAB',1],['ABAB',2],['ABBBBBAAAB',4],['BBBABBAABA',4],['AAABAAABBB',6],['AABBAAAAAA',8]
  ].map(([trace,value])=>({trace,value,control:'pass'}))};
  const rivalTest={trace:'AAAAAAAAAAA',control:'pass',value:12};
  const contrasts=session(initialize(version),ready,measure(1,{plan:expand}),measure(2,{plan:expanded}),
    measure(3,{plan:{...expanded,contrast:rivalTest}}),
    measure(4,{plan:{...expanded,contrast:{...rivalTest,control:'fail'}}})).slice(1);
  const [begin,done,defeat,uncertain]=contrasts.map(read);
  assert.deepEqual([begin.next.trace,begin.next.prediction,begin.boundary],['BABA',2,null]);
  assert.deepEqual([done.status,done.retests,done.terms[1].pattern],['survived',2,'ABABA']);
  assert.deepEqual(defeat.prior,done);
  assert.deepEqual([defeat.status,defeat.contrast.windows.status,defeat.next],['rival-matched','refuted',null]);
  assert.deepEqual([uncertain.status,uncertain.contrast.used],['inconclusive',false]);
  assert.doesNotMatch(contrasts[2].result.content[0].text,/survived|undefined/);
  const structureRows=[['B',0],['ABAA',4],['ABAAAAAAAA',10],['AAAAAAAAAA',10]]
    .map(([trace,value])=>({trace,value,control:'pass'}));
  const [calibration,split,isolated,kept,failedCalibration,reopened]=session(initialize(version),ready,
    ...[0,1,2,4].map(n=>measure(n,{plan:{...structural,structure:structureRows.slice(0,n)}})),
    measure(5,{plan:{...structural,structure:[{trace:'B',control:'unknown',value:null}]}}),
    measure(6,{plan:{...expanded,contrast:rivalTest,structure:[]}})).slice(1).map(read);
  assert.deepEqual([calibration.status,calibration.next.trace,calibration.next.predictions],['calibrating','B',[]]);
  assert.deepEqual([split.next.trace,split.next.predictions.map(p=>p.value)],['ABAA',[3,4]]);
  assert.deepEqual([isolated.model.pattern,isolated.retests,kept.status,kept.retests],['AB|AA',0,'survived',2]);
  assert.equal(failedCalibration.status,'blocked');
  assert.deepEqual(reopened.prior,defeat);
  assert.equal(reopened.development,22);
  assert.equal(reopened.retests,0);
}

const badMeasurements = [
  ...[null,[{trace:'B',control:'pass',value:1e12+1}],[{trace:'ABAA',value:4,control:'pass'}]]
    .map(structure=>({plan:{...structural,structure}})),
  {plan:{...pairPlan,structure:[]}}, {plan:{...ordered,structure:[]}},
  ...[null,[{trace:'BABA',value:null,control:'pass'}],[{trace:'BA',control:'pass',value:2}]]
    .map(expansion=>({plan:{...expand,expansion}})),
  {plan:{...expand,contrast:{trace:'BABA',value:2,control:'pass'}}},
  {plan:{...ordered,revision:[]}}, {plan:{...pairPlan,revision:[]}},
  ...[null,[{trace:'PrivateProse',value:0,control:'pass'}],[{trace:'AA',value:0,control:'pass'}]]
    .map(revision=>({plan:{...revise,revision}})),
  {}, { plan: null }, { plan: ordered, file:'PrivateProse' },
  ...[null, [secondReading], [firstReading, firstReading], [firstReading, secondReading, firstReading],
    [{...firstReading, value:null}], [{...firstReading, control:'bad'}], [{...firstReading, file:'PrivateProse'}],
  ].map(challenge => ({plan:{...pairPlan,challenge}})),
  ...[{alphabet:'CC'}, {events:null}, {extra:'PrivateLabel'}, {challenge:[]}, {records:counts, challenge:[]},
    {records:[counts[0], ordered.records[1]]}, {records:[counts[0], {counts:[1,0],value:1}]},
    {records:[ordered.records[0], {trace:'ABC',value:1}]},
    {events:[{trace:'CL',control:'pass',value:1}]},
    {events:[{trace:'C',control:'pass',value:null}]},
  ].map(changes => ({plan:{...ordered,...changes}})),
];
const [, ...measurementErrors] = session(initialize(latest), ready,
  ...badMeasurements.map((args, i) => measure(i + 1, args)), withOrder('again'));
assert.equal(measurementErrors.pop().result.structuredContent.status, 'open');
assert.equal(measurementErrors.length, badMeasurements.length);
assert.ok(measurementErrors.every(({result}) => result.isError && !result.structuredContent && result.content.length === 1));

const variableTool = listed.tools[3];
assert.deepEqual(variableTool.annotations, annotations);
assert.deepEqual(variableTool.inputSchema.required, ['plan']);
assert.equal(variableTool.inputSchema.additionalProperties, false);
const variableSchema = variableTool.inputSchema.properties.plan;
assert.deepEqual(variableSchema.required, ['version', 'records', 'fields']);
assert.equal(variableSchema.additionalProperties, false);
const { records: rows, fields: columnsSchema, holdout } = variableSchema.properties;
assert.deepEqual([rows.minItems, rows.maxItems, columnsSchema.maxItems, holdout.maxItems], [2, 128, 10, 128]);
assert.deepEqual(rows.items.required, ['inputs', 'value']);
assert.deepEqual(columnsSchema.items.required, ['name', 'values']);
assert.deepEqual(holdout.items.required, ['inputs', 'value', 'values']);
assert.ok([rows, columnsSchema, holdout].every(s => s.items.additionalProperties === false));
assert.equal(columnsSchema.items.properties.name.pattern, '^[A-Za-z][A-Za-z0-9_-]{0,31}$');
assert.deepEqual(rows.items.properties.inputs, {
  type: 'array', minItems: 1, maxItems: 4, items: { type: 'integer', minimum: -1000000000, maximum: 1000000000 },
});
assert.deepEqual(holdout.items.properties.inputs, rows.items.properties.inputs);
assert.equal(holdout.items.properties.values.maxItems, 10);

const variablePlan = {
  version: 1, records: [{ inputs: [921361], value: 827121 }, { inputs: [921361], value: -827122 }],
  fields: [{ name: 'mode', values: [691519, 691520] }],
};
const fresh = { inputs: [921361], value: 827121, values: [691520] };
const retest = (id, row) => audit(id, { plan: { ...variablePlan, holdout: [row] } });
for (const version of [latest, '2025-06-18', '2025-03-26', '2024-11-05']) {
  const sameOutput = variablePlan.records.map(row => ({ ...row, value: 827121 }));
  const [, ...responses] = session(initialize(version), ready,
    audit(1, { plan: variablePlan }), retest(2, fresh), retest(3, { ...fresh, value: -827122 }),
    retest(4, { ...fresh, inputs: [921362] }),
    audit(5, { plan: { ...variablePlan, fields: [] } }),
    audit(6, { plan: { ...variablePlan, records: sameOutput } }),
    audit(7, { plan: { ...variablePlan, records: sameOutput, holdout: [{ ...fresh, value: -827122 }] } }),
    audit(8, { plan: { ...variablePlan, fields: [...variablePlan.fields, { name: 'zone', values: [1, 2] }],
      holdout: [{ ...fresh, values: [...fresh.values, 1] }] } }));
  assert.doesNotMatch(JSON.stringify(responses), /92136\d|82712\d|6915\d\d/);
  const [fit, refuted, survived, untested, unresolved, consistent, overturned, split] = responses.map(({ result }) => {
    assert.equal(result.isError, false);
    const old = version < '2025-06-18';
    assert.equal('structuredContent' in result, !old);
    assert.equal(result.content.length, old ? 2 : 1);
    const payload = old ? JSON.parse(result.content[1].text) : result.structuredContent;
    assert.ok(result.content[0].text.includes(payload.status));
    return payload;
  });
  assert.deepEqual([fit.status, fit.witness, fit.conflicts], ['conflict', [1, 2], 1]);
  assert.deepEqual([fit, refuted, survived, untested].map(r =>
    r.solutions.map(s => [s.fields, s.retest, s.testedPairs])), [
    [[['mode'], 'pending', 0]], [[['mode'], 'refuted', 1]],
    [[['mode'], 'survived', 1]], [[['mode'], 'pending', 0]],
  ]);
  assert.match(responses[1].result.content[0].text, /1 refuted/);
  assert.deepEqual(refuted.solutions[0].witness, [2, 3]);
  assert.equal(survived.solutions[0].witness, null);
  assert.deepEqual(split.solutions.map(s => [s.fields, s.retest]), [[['mode'], 'refuted'], [['zone'], 'survived']]);
  assert.deepEqual([unresolved.status, unresolved.solutions], ['conflict', []]);
  assert.deepEqual([consistent.status, consistent.witness, consistent.conflicts], ['consistent', null, 0]);
  assert.deepEqual(consistent.solutions[0].fields, []);
  assert.equal(consistent.solutions[0].retest, 'pending');
  assert.equal(overturned.status, 'consistent');
  assert.equal(overturned.solutions[0].retest, 'refuted');
  const [first, second] = overturned.solutions[0].witness;
  assert.ok([1, 2].includes(first) && second === 3);
  assert.match(responses[6].result.content[0].text, /refuted/);
}
const badVariables = [
  {}, { plan: null }, { plan: variablePlan, file: 'PrivateProse' },
  { plan: { ...variablePlan, path: 'PrivateProse' } },
  { plan: { ...variablePlan, fields: [{ name: 'PrivateLabel', values: [691519] }] } },
  { plan: { ...variablePlan, fields: [{ name: 'PrivateLabel.bad', values: [691519, 691520] }] } },
  { plan: { ...variablePlan, holdout: [{ ...fresh, values: [] }] } },
  { plan: { ...variablePlan, holdout: [{ ...fresh, value: 1000000001 }] } },
];
const [, ...variableErrors] = session(initialize(latest), ready,
  ...badVariables.map((args, i) => audit(i + 1, args)), retest('again', fresh));
assert.equal(variableErrors.pop().result.structuredContent.status, 'conflict');
assert.equal(variableErrors.length, badVariables.length);
assert.doesNotMatch(JSON.stringify(variableErrors), /92136\d|82712\d|6915\d\d|1000000001/);
assert.ok(variableErrors.every(({ result }) => result.isError && !result.structuredContent && result.content.length === 1));

const rulesTool = listed.tools[2];
assert.deepEqual(rulesTool.annotations, annotations);
assert.deepEqual(rulesTool.inputSchema.required, ['plan']);
assert.equal(rulesTool.inputSchema.additionalProperties, false);
const rulesPlan = rulesTool.inputSchema.properties.plan;
assert.deepEqual(rulesPlan.required, ['version', 'prefix', 'horizon', 'events']);
assert.equal(rulesPlan.additionalProperties, false);
assert.equal(rulesPlan.properties.prefix.maxItems, 16);
assert.equal(rulesPlan.properties.horizon.maximum, 8);
assert.equal(rulesPlan.properties.events.maxItems, 17);
const eventSchemas = rulesPlan.properties.events.items.oneOf;
assert.deepEqual(eventSchemas.map(s => s.required), [
  ['index', 'value', 'source', 'control', 'independent'], ['withdraw'], ['expand'],
]);
assert.ok(eventSchemas.every(s => s.additionalProperties === false));

const sequence = { version: 1, prefix: [1, 2, 4, 8, 16], horizon: 6, events: [] };
const contrary = { index: 6, value: 0, source: 's1', control: 'pass', independent: true };
const expansion = { expand: true };
const ruleCall = (id, ...events) => discover(id, { plan: { ...sequence, events } });
for (const version of [latest, '2025-06-18', '2025-03-26', '2024-11-05']) {
  const [, ...responses] = session(initialize(version), ready,
    ruleCall(1), ruleCall(2, { ...contrary, value: '32' }), ruleCall(3, contrary),
    ruleCall(4, contrary, expansion), ruleCall(5, contrary, expansion, { withdraw: 's1' }),
    ruleCall(6, { ...contrary, control: 'fail' }), ruleCall(7));
  const [initial, survivor, exhausted, expanded, revoked, failed, replay] = responses.map(({ result }) => {
    assert.equal(result.isError, false);
    const old = version < '2025-06-18';
    assert.equal('structuredContent' in result, !old);
    assert.equal(result.content.length, old ? 2 : 1);
    const payload = old ? JSON.parse(result.content[1].text) : result.structuredContent;
    assert.ok(result.content[0].text.includes(payload.status));
    assert.doesNotMatch(JSON.stringify(payload), /"(prefix|events|value|aliases)":/);
    return payload;
  });
  assert.deepEqual(initial, replay);
  assert.deepEqual([initial.status, initial.next, initial.purpose], ['open', 6, 'distinguish']);
  assert.deepEqual(initial.candidates.map(h => h.predictions['6']).sort(), ['31', '32']);
  assert.ok(initial.candidates.every(h => h.formula.startsWith('x(n) = ')));
  assert.deepEqual(initial.witness, { index: 6, first: '31', alternative: '32' });
  assert.deepEqual([survivor.status, survivor.purpose, survivor.confirmed], ['narrowed', 'retest', 1]);
  assert.deepEqual(survivor.dependencies, ['s1']);
  assert.deepEqual([exhausted.status, exhausted.canExpand], ['conflict', true]);
  assert.deepEqual([expanded.expanded, expanded.confirmed, expanded.fitThrough], [true, 0, 6]);
  assert.equal(expanded.prior.status, 'conflict');
  assert.deepEqual(expanded.refitSources, ['s1']);
  assert.deepEqual(revoked.history.map(r => r.reason), ['invalid-source', 'invalid-expansion', 'withdrawn']);
  assert.deepEqual(revoked.remaining, initial.remaining);
  assert.equal(failed.history[0].reason, 'failed-control');
  assert.deepEqual(failed.remaining, initial.remaining);
}

const longest = { ...sequence, prefix: Array(16).fill(0), horizon: 8 };
const [, last, huge, unsupported] = session(initialize(latest), ready,
  discover(1, { plan: longest }), ruleCall(2, { ...contrary, value: '-' + '9'.repeat(60) }),
  discover(3, { plan: { ...sequence, prefix: [...sequence.prefix, 1] } }));
assert.equal(last.result.structuredContent.candidates[0].predictions['24'], '0');
assert.equal(huge.result.structuredContent.status, 'conflict');
assert.equal(unsupported.result.structuredContent.status, 'unsupported');
const adaptPlan = {version:1,prefix:[7,18,23,30,41,46,53,64,69],horizon:6,events:[{expand:'adapt'}]};
const [, adapted] = session(initialize(latest),ready,discover(1,{plan:adaptPlan}));
const changed = adapted.result.structuredContent;
assert.equal(changed.adapted,true);
assert.equal(changed.confirmed,0);
assert.equal(changed.prior.status,'unsupported');
assert.equal(changed.candidates[0].predictions[10],'76');
const badDiscovery = [
  {plan:{...adaptPlan,events:[{expand:'other'}]}},
  {}, { plan: null }, { plan: sequence, file: 'PrivateProse' },
  { plan: { ...sequence, code: 'PrivateProse' } }, { plan: { ...sequence, horizon: 9 } },
  { plan: { ...sequence, prefix: [1, 2, 1.5] } }, { plan: { ...sequence, prefix: [1, 2, 1000000001] } },
  ...[[expansion], [contrary, contrary], [{ withdraw: 'PrivateLabel' }], [{ ...contrary, value: 'PrivateProse' }],
    [{ ...contrary, value: '9'.repeat(61) }], [{ ...contrary, source: 'PrivateLabel bad' }],
    [{ ...contrary, index: 5 }]].map(events => ({ plan: { ...sequence, events } })),
];
const [, ...discoveryErrors] = session(initialize(latest), ready,
  ...badDiscovery.map((args, i) => discover(i + 1, args)), ruleCall('again'));
assert.equal(discoveryErrors.pop().result.structuredContent.status, 'open');
assert.equal(discoveryErrors.length, badDiscovery.length);
assert.ok(discoveryErrors.every(({ result }) => result.isError && !result.structuredContent && result.content.length === 1));

const comparison = listed.tools[1];
assert.deepEqual(comparison.annotations, annotations);
assert.deepEqual(comparison.inputSchema.required, ['plan']);
assert.equal(comparison.inputSchema.additionalProperties, false);
const planSchema = comparison.inputSchema.properties.plan;
assert.deepEqual(planSchema.required, ['version', 'question', 'hypotheses', 'tests', 'observations']);
assert.equal(planSchema.additionalProperties, false);
assert.equal(planSchema.properties.hypotheses.maxItems, 12);
assert.equal(planSchema.properties.tests.maxItems, 32);
assert.equal(planSchema.properties.tests.items.properties.predictions.additionalProperties.oneOf.length, 2);
const { observations: observationsSchema, target: targetSchema } = planSchema.properties;
assert.equal(observationsSchema.maxItems, 64);
const [measurementSchema, withdrawalSchema] = observationsSchema.items.oneOf;
assert.deepEqual(measurementSchema.properties.control.enum, ['pass', 'fail', 'unknown']);
assert.deepEqual(withdrawalSchema.required, ['withdraw']);
assert.equal(withdrawalSchema.additionalProperties, false);
assert.deepEqual(targetSchema.required, ['tests', 'atLeast']);
assert.equal(targetSchema.properties.tests.uniqueItems, true);
assert.equal(targetSchema.properties.atLeast.maximum, Number.MAX_SAFE_INTEGER);
assert.equal(measurementSchema.properties.value.oneOf[0].items.minimum, Number.MIN_SAFE_INTEGER);

const test = {
  id: 'ref', label: 'PrivateLabelTest', source: 'meter', independent: true, cost: 2,
  predictions: { a: [724819, 724820], b: [724830, 724831] },
};
const plan = {
  version: 1, question: 'PrivateProse',
  hypotheses: [{ id: 'a', label: 'PrivateLabelA' }, { id: 'b', label: 'PrivateLabelB' }],
  tests: [test], observations: [],
};
const reading = { test: 'ref', control: 'pass', value: [724830, 724830] };
const observed = { ...plan, observations: [reading] };
const target = { tests: ['ref'], atLeast: 724826 };
const targeted = { ...observed, target };
const withdraw = { withdraw: 'meter' };
const withdrawn = { ...targeted, observations: [reading, withdraw] };
const inconsistent = {
  ...targeted, tests: [test, { ...test, id: 'repeat', source: 'second' }],
  target: { ...target, tests: ['ref', 'repeat'] },
  observations: [reading, { test: 'repeat', control: 'pass', value: [724819, 724820] }],
};
const uncertain = { ...inconsistent, observations: [{ ...reading, value: [724825, 724830] }] };
const categories = {
  ...plan, question: '检验 PrivateProse',
  tests: [{ ...test, predictions: { a: ['PrivateLabelRed'], b: ['PrivateLabelBlue'] } }],
  observations: [{ ...reading, value: 'PrivateLabelRed' }],
};
for (const version of [latest, '2025-06-18', '2025-03-26', '2024-11-05']) {
  const [, discovery, ...responses] = session(initialize(version), ready, req(1, 'tools/list'),
    compare(2, { plan }), compare(3, { plan: observed }),
    compare(4, { plan: { ...plan, observations: [{ ...reading, value: [724825, 724825] }] } }),
    compare(5, { plan: { ...plan, observations: [{ ...reading, control: 'fail' }] } }),
    compare(6, { plan: categories }), compare(7, { plan }),
    compare(8, { plan: targeted }), compare(9, { plan: withdrawn }),
    compare(10, { plan: inconsistent }),
    compare(11, { plan: { ...targeted, observations: [{ ...reading, value: [724819, 724820] }] } }),
    compare(12, { plan: { ...targeted, observations: [{ ...reading, value: [724826, 724826] }] } }),
    compare(13, { plan: uncertain }));
  for (const tool of discovery.result.tools) {
    if (version === '2024-11-05') assert.ok(!('annotations' in tool));
    else assert.deepEqual(tool.annotations, annotations);
  }
  assert.doesNotMatch(JSON.stringify(responses), /7248\d\d|undefined/);
  const [open, narrowed, conflict, blocked, categorical, replay, reached, revoked, clash, below, exact, pending] = responses.map(({ result }) => {
    assert.equal(result.isError, false);
    const old = version < '2025-06-18';
    assert.equal('structuredContent' in result, !old);
    assert.equal(result.content.length, old ? 2 : 1);
    const payload = old ? JSON.parse(result.content[1].text) : result.structuredContent;
    assert.doesNotMatch(JSON.stringify(payload), /"(question|label|observations|predictions|value|atLeast)":/);
    assert.ok(result.content[0].text.includes(payload.status));
    if (payload.target) assert.ok(result.content[0].text.includes(payload.target.decision));
    return payload;
  });
  assert.deepEqual(open, replay);
  assert.ok(!('target' in open));
  assert.deepEqual([open.status, open.next], ['open', 'ref']);
  assert.match(responses[0].result.content[0].text, /ref/);
  assert.equal(open.ranking[0].guaranteed, 1);
  assert.deepEqual([narrowed.status, narrowed.remaining, narrowed.next], ['narrowed', ['b'], null]);
  assert.deepEqual(narrowed.history[0].excluded, ['a']);
  assert.deepEqual(narrowed.dependencies, ['meter']);
  assert.deepEqual([conflict.status, conflict.remaining], ['conflict', []]);
  assert.equal(blocked.status, 'indistinguishable');
  assert.equal(blocked.history[0].used, false);
  assert.equal(blocked.history[0].reason, 'failed-control');
  assert.deepEqual(categorical.remaining, ['a']);
  assert.match(responses[4].result.content[0].text, /剩余/);
  assert.deepEqual(reached.target, { decision: 'reached', dependencies: ['meter'], next: null });
  assert.deepEqual(revoked.target, { decision: 'unknown', dependencies: [], next: null });
  assert.deepEqual(revoked.remaining, ['a', 'b']);
  assert.equal(revoked.history[0].reason, 'invalid-source');
  assert.deepEqual(revoked.history[1], {
    test: null, source: 'meter', used: false, reason: 'withdrawn', remaining: ['a', 'b'], excluded: [],
  });
  assert.equal(clash.target.decision, 'inconsistent');
  assert.equal(below.target.decision, 'below');
  // A measured threshold can be reached even when every explanation is ruled out.
  assert.deepEqual([exact.status, exact.target.decision], ['conflict', 'reached']);
  // One survivor does not settle the threshold if measurement bounds straddle it.
  assert.deepEqual([pending.status, pending.next, pending.target.decision, pending.target.next],
    ['narrowed', null, 'unknown', 'repeat']);
  assert.match(responses[responses.length - 1].result.content[0].text, /repeat/);
}

const allTests = Array.from({ length: 32 }, (_, n) => ({ ...test, id: 't' + n, source: 's' + n }));
const fullHistory = {
  ...plan, tests: allTests,
  observations: allTests.flatMap(({ id, source }) => [{ ...reading, test: id }, { withdraw: source }]),
};
const [, fullReply] = session(initialize(latest), ready, compare(1, { plan: fullHistory }));
assert.equal(fullReply.result.structuredContent.history.length, 64);
assert.deepEqual(fullReply.result.structuredContent.remaining, ['a', 'b']);

const sameSource = {
  ...plan, tests: [test, { ...test, id: 'again' }],
  observations: [reading, { test: 'again', control: 'fail', value: null }],
};
const [, rechecked] = session(initialize(latest), ready, compare(1, { plan: sameSource }));
const restored = rechecked.result.structuredContent;
assert.deepEqual(restored.remaining, ['a', 'b']);
assert.deepEqual(restored.dependencies, []);
assert.deepEqual(restored.history.map(row => row.reason), ['invalid-source', 'failed-control']);

const badPlans = [
  {}, { plan: null }, { plan: 'PrivateProse' }, { plan, file: 'PrivateProse' },
  { plan: { ...plan, question: 'PrivateProse'.repeat(6000) } },
  { plan: { ...plan, version: 2 } }, { plan: { ...plan, path: 'PrivateProse' } },
  { plan: { ...plan, tests: [{ ...test, predictions: { a: ['PrivateLabel'] } }] } },
  { plan: { ...plan, observations: [reading, reading] } },
  { plan: { ...plan, observations: [{ ...reading, test: 'PrivateLabelUnknown' }] } },
  { plan: { ...plan, observations: [withdraw, reading] } },
  { plan: { ...plan, observations: [reading, withdraw, withdraw] } },
  { plan: { ...plan, observations: [reading, { ...withdraw, value: null }] } },
  { plan: { ...plan, observations: [{ ...reading, value: [0, Number.MAX_SAFE_INTEGER + 1] }] } },
  { plan: { ...plan, target: { ...target, atLeast: Number.MIN_SAFE_INTEGER - 1 } } },
  { plan: { ...categories, target } },
  { plan: { ...plan, target: { ...target, tests: ['PrivateLabelUnknown'] } } },
];
const [, ...badReplies] = session(initialize(latest), ready,
  ...badPlans.map((args, i) => compare(i + 1, args)), call('again', { report: '7/20 (35%)' }));
assert.equal(badReplies.pop().result.structuredContent.status, 'pass');
assert.equal(badReplies.length, badPlans.length);
assert.doesNotMatch(JSON.stringify(badReplies), /7248\d\d/);
assert.ok(badReplies.every(({ result }) => result.isError && !result.structuredContent && result.content.length === 1));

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

// Ambiguous comparisons must never become successful MCP tool checks.
const ambiguous = session(initialize(latest),ready,
  call(1,{report:'PrivateLabel 1\u202f234/2,000 (11.7%)'}),
  call(2,{report:'1/2 = 50% (1 out of 3)'}),
  call(3,{report:'2 × 1/2 = 50%'}),
  call(4,{report:'PrivateLabel: 1/2 (50%)',evidence:'metric\tcount\ttotal\nPrivateLabel\t1\t2\n\t\t'}),
  call(5,{report:'1,234/2,000 (61.7%)'})).slice(1).map(r=>r.result.structuredContent);
assert.deepEqual(ambiguous.map(r=>r.status),['incomplete','incomplete','incomplete','incomplete','pass']);
for (const r of ambiguous.slice(0,3)) assert.equal(r.results[0].reason,'ambiguous');
assert.equal(ambiguous[3].evidenceLine,3);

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

// Headers, event labels, IDs and group names all contain the forbidden marker
// checked by session(). Only counts and source line numbers should survive.
const columns = { id: 'PrivateLabelKey', outcome: 'PrivateLabelEvent' };
const single = {
  report: 'PrivateLabelRate: 66.7%', records: columns,
  evidence: 'PrivateLabelKey\tPrivateLabelEvent\nPrivateLabel1\t1\nPrivateLabel2\t0\nPrivateLabel3\t1',
};
const records = { ...columns, group: 'PrivateLabelGroup', yes: 'PrivateLabelY', no: 'PrivateLabelN' };
const samples = [
  'PrivateLabelGroup,PrivateLabelKey,PrivateLabelEvent',
  'PrivateLabelA,PrivateLabel1,PrivateLabelY',
  'PrivateLabelB,PrivateLabel2,PrivateLabelN',
  'PrivateLabelA,PrivateLabel3,PrivateLabelN',
  'PrivateLabelB,PrivateLabel4,PrivateLabelY',
  'PrivateLabelB,PrivateLabel5,PrivateLabelN',
].join('\n');
const grouped = { records, evidence: samples, report: 'PrivateLabelA: 50%\nPrivateLabelB: 33.3%' };
const combined = { records, evidence: samples, report, pool };
const groupRecords = [
  { expected: '1/2', records: { lines: [2, 4], positiveLines: [2] } },
  { expected: '1/3', records: { lines: [3, 5, 6], positiveLines: [5] } },
];
for (const version of [latest, '2025-06-18', '2025-03-26', '2024-11-05']) {
  const [, ...replies] = session(initialize(version), ready,
    call(1, single), call(2, grouped), call(3, combined),
    call(4, { ...combined, report: grouped.report + '\n' + report }),
    call(5, { ...single, report: 'PrivateLabelRate: 4/6 (66.7%)' }),
    call(6, { ...combined, evidence: samples.replace('PrivateLabel2', 'PrivateLabel1') }),
    call(7, { ...combined, evidence: samples.replace('PrivateLabelY', 'PrivateLabely') }),
    call(8, { ...combined, evidence: samples.replace('PrivateLabel1', '') }),
    call(9, { ...combined, evidence: samples.replace('PrivateLabelA', pool) }),
    call(10, { ...single, pool }), call(11, { ...single, report: grouped.report }),
    call(12, { report, records }), call(13, { ...grouped, report: 'PrivateLabelA: 50%' }),
  );
  assert.doesNotMatch(JSON.stringify(replies), /undefined/);
  const rows = replies.map(({ result }) => {
    assert.equal(result.isError, false);
    return version < '2025-06-18' ? JSON.parse(result.content[1].text) : result.structuredContent;
  });
  assert.deepEqual(rows.slice(0,5).map(r => r.status), ['pass', 'pass', 'pass', 'pass', 'fail']);
  assert.ok(rows.slice(5).every(r => r.status === 'incomplete' && r.reason));
  const one = rows[0].results[0].evidence;
  assert.equal(one.expected, '2/3');
  assert.equal('evidenceLine' in one, false);
  assert.deepEqual(one.records, { lines: [2, 3, 4], positiveLines: [2, 4] });
  assert.deepEqual(rows[1].results.map(r => r.evidence.records), groupRecords.map(p => p.records));
  assert.equal(rows[2].results[0].evidence.expected, '2/5');
  assert.deepEqual(rows[2].results[0].evidence.pool.parts, groupRecords);
  assert.deepEqual(rows[3].results[2].evidence.pool.parts, groupRecords);
  assert.equal(rows[4].results[0].evidence.match, false);
  assert.equal(rows[5].firstLine, 2);
  assert.equal(rows[5].evidenceLine, 3);
  assert.equal(rows[6].evidenceLine, 2);
  assert.equal(rows[7].evidenceLine, 2);
}

const malformed = [null, [], 'PrivateLabel', {}, { id: columns.id }, { outcome: columns.outcome },
  { ...columns, id: '  ' }, { ...columns, outcome: false }, { ...columns, group: 1 },
  { ...columns, yes: records.yes }, { ...columns, no: records.no }, { ...records, no: '' },
  { ...columns, PrivateLabelExtra: 'PrivateLabel' }];
const [, ...rejected] = session(initialize(latest), ready,
  ...malformed.map((value, i) => call(i+1, { ...single, report: '注册：40%', records: value })));
assert.equal(rejected.length, malformed.length);
assert.ok(rejected.every(({ result }) => result.isError && /非空字符串/.test(result.content[0].text)));

// Missing sources can produce a local CSV template. Keep names and templates
// out of both the human summary and the JSON sent to every client version.
const inline = 'PrivateLabelA: 1/2 (50%)';
const strict = { report: inline, requireEvidence: true };
const mismatch = { report: 'PrivateLabelA: 50%\nPrivateLabelB: 25%', evidence: 'PrivateLabelA 1/2\nPrivateLabelC 3/4' };
const prior = 'PrivateLabelA: 137/1000 (13.7%)';
const baseline = 'PrivateProse\n' + prior + '\n\nPrivateLabelB: 12.3%';
for (const version of [latest, '2025-06-18', '2025-03-26', '2024-11-05']) {
  const [, ...replies] = session(initialize(version), ready,
    call(1, { report: inline }), call(2, { report: inline, requireEvidence: false }),
    call(3, strict), call(4, { ...strict, evidence: 'PrivateLabelA 1/2' }),
    call(5, { ...strict, evidence: 'PrivateLabelA 2/4' }),
    call(6, mismatch), call(7, { ...mismatch, requireEvidence: true }),
    call(8, { ...strict, report: 'PrivateProse\n' + inline + '\n\nPrivateLabelB: 25%' }),
    call(9, { ...strict, report: 'PrivateProse 1/2 (50%)' }),
    call(10, { ...strict, report: inline + '\n\n' + inline }),
    call(11, { ...combined, requireEvidence: true }),
    call(12, { report: mismatch.report + '\nPrivateLabelC: 75%',
      evidence: 'metric,count,total\nPrivateLabelA,,\nPrivateLabelB,,4\nPrivateLabelC,3,' }),
    // The same metric disappeared from the report and the export.
    call(13, { ...strict, evidence: 'PrivateLabelA 1/2', baseline }),
    call(14, { report: 'PrivateProse', baseline }),
    call(15, { report: inline + '\nPrivateLabelC: 1/4 (25%)', baseline: prior }),
    call(16, { ...strict, baseline: prior }),
    call(17, { report: 'PrivateLabelA: 50%', baseline: prior }),
    call(18, { report: inline, baseline: '' }),
    call(19, { report: inline, baseline: prior + '\n' + prior }),
    call(20, { report: inline, baseline: 'PrivateLabelA: 101%' }),
    call(21, { report: inline, baseline: 'X'.repeat(65537) }),
    call(22, { report: inline, baseline: 'PrivateLabela: 12.3%' }),
  );
  assert.doesNotMatch(JSON.stringify(replies), /undefined|template|metric,count,total|137\/1000|13\.7%|12\.3%/);
  const checked = replies.map(({ result }) => {
    assert.equal(result.isError, false);
    const payload = version < '2025-06-18' ? JSON.parse(result.content[1].text) : result.structuredContent;
    for (const gap of payload.gaps ?? []) {
      assert.equal(typeof gap.reason, 'string');
      for (const [key, n] of Object.entries(gap)) {
        if (key === 'reason') continue;
        assert.ok(['line', 'column', 'firstLine', 'evidenceLine', 'baselineLine'].includes(key));
        assert.ok(Number.isSafeInteger(n) && n > 0);
      }
    }
    return payload;
  });
  assert.deepEqual(checked.slice(0,12).map(r => r.status), ['pass', 'pass', 'incomplete', 'pass', 'fail',
    'incomplete', 'incomplete', 'incomplete', 'incomplete', 'incomplete', 'pass', 'incomplete']);
  assert.deepEqual(checked[0], checked[1]);
  assert.equal(checked[2].gaps[0].reason, 'source-required');
  for (const result of [checked[5], checked[6]]) {
    assert.deepEqual(result.results, []);
    assert.deepEqual(result.gaps, [{ reason: 'unknown-id', line: 2 }, { reason: 'unused-id', evidenceLine: 2 }]);
  }
  assert.deepEqual(checked[7].gaps.map(g => [g.reason, g.line]), [['source-required', 2], ['source-required', 4]]);
  const [unnamed] = checked[8].gaps;
  assert.deepEqual([unnamed.reason, unnamed.line, unnamed.column], ['missing-id', 1, 14]);
  const duplicate = checked[9].gaps.find(g => g.reason === 'duplicate-id');
  assert.deepEqual([duplicate.firstLine, duplicate.line], [1, 3]);
  assert.deepEqual(checked[11].results, []);
  assert.deepEqual(checked[11].gaps, [
    { reason: 'missing-counts', line: 1, evidenceLine: 2 },
    { reason: 'missing-count', line: 2, evidenceLine: 3 },
    { reason: 'missing-total', line: 3, evidenceLine: 4 },
  ]);
  const [omitted, emptyReport, added, noExport, noCounts, emptyBase, repeated, invalidBase, tooLarge, renamed] = checked.slice(12);
  assert.equal(added.status, 'pass');
  assert.equal(added.results.length, 2);
  for (const r of [omitted, emptyReport, noExport, noCounts, emptyBase, repeated, invalidBase, tooLarge, renamed])
    assert.equal(r.status, 'incomplete');
  assert.deepEqual(omitted.gaps, [{ reason: 'missing-metric', baselineLine: 4 }]);
  assert.deepEqual(omitted.results, []);
  assert.deepEqual(emptyReport.gaps, [2, 4].map(baselineLine => ({ reason: 'missing-metric', baselineLine })));
  assert.equal(noExport.gaps[0].reason, 'source-required');
  assert.equal(emptyBase.reason, 'baseline-empty');
  assert.equal(repeated.reason, 'baseline-invalid');
  assert.equal(repeated.baselineLine, 2);
  assert.equal(invalidBase.reason, 'baseline-invalid');
  assert.equal(tooLarge.reason, 'baseline-too-large');
  assert.deepEqual(renamed.gaps, [{ reason: 'missing-metric', baselineLine: 1 }]);
}

const [, ...badFlags] = session(initialize(latest), ready,
  ...[null, 0, 1, 'false', 'true', [], {}].map((value, i) =>
    call(i+1, { report: '注册：50%', requireEvidence: value })));
assert.equal(badFlags.length, 7);
assert.ok(badFlags.every(({ result }) => result.isError && /布尔值/.test(result.content[0].text)));
const [, ...badBaselines] = session(initialize(latest), ready,
  ...[null, false, 1, [], { report: prior }].map((value, i) => call(i+1, { report: inline, baseline: value })));
assert.equal(badBaselines.length, 5);
assert.ok(badBaselines.every(({ result }) => result.isError && /baseline/.test(result.content[0].text)));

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
console.log('PASS stdio MCP versions, measurement design, variable audits, rule discovery, hypothesis comparisons, counts, records, pooling, evidence gaps, privacy and frame recovery.');
