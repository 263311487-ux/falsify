// A small MCP client for this package only. Every request is synthetic.
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual as equal } from 'node:util';

const server = fileURLToPath(new URL('./mcp.mjs', import.meta.url));
const version = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
const protocolVersion = '2025-11-25';
const names = ['scan_report', 'compare_hypotheses', 'discover_rules', 'audit_variables', 'design_measurement', 'self_audit'];
const object = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const reading = {test:'color', control:'pass', value:'red'};
const comparison = (...observations) => ({plan:{
  version:1, question:'Which color?',
  hypotheses:[{id:'A', label:'Red'}, {id:'B', label:'Blue'}],
  tests:[{id:'color', label:'Read color', source:'lamp', cost:1, independent:true,
    predictions:{A:['red'], B:['blue']}}],
  observations,
}});
const discovery = (...events) => ({plan:{version:1, prefix:[1,2,4,8,16], horizon:6, events}});

function call(stage, name, args, verify) {
  return {stage, method:'tools/call', params:{name, arguments:args}, check:r =>
    r.isError === false && Array.isArray(r.content) && r.content.length === 1 &&
    r.content[0].type === 'text' && typeof r.content[0].text === 'string' &&
    r.content[0].text.trim().length > 0 && object(r.structuredContent) && verify(r.structuredContent)};
}
const measurement = records => ({plan:{version:1, alphabet:'CLX', records, events:[]}});
const selfAudit = {plan:{cases:[{id:'ok',text:'Signup 1200 people\nSignup: 8%',evidence:'Signup 1200/15000',expected:'pass'}],mutations:[{id:'bad',text:'Signup 999 people\nSignup: 8%',evidence:'Signup 1200/15000',expected:'fail',mutationType:'unbound-body-count'}]}};
function separatesRules({status, count, witness, next}) {
  if (status !== 'open' || count !== 2 || !equal(witness, [1,2]) ||
      next?.purpose !== 'distinguish' || !/^[CLX]{1,4}$/.test(next.trace)) return false;
  // Counting C + LC versus L + LC must produce distinct forecasts.
  const frequency = token => next.trace.split(token).length - 1;
  const expected = ['C','L'].map(c => frequency(c) + frequency('LC')).sort((a,b) => a-b);
  return expected[0] !== expected[1] && equal(next.predictions.map(p => [p.value,p.count]), expected.map(v => [v,1]));
}
const steps = [
  {stage:'initialize', method:'initialize', params:{
    protocolVersion, capabilities:{}, clientInfo:{name:'falsify-probe', version},
  }, check:r => r.protocolVersion === protocolVersion && r.serverInfo.name === 'falsify' &&
    r.serverInfo.version === version && object(r.capabilities.tools)},
  {stage:'tools/list', method:'tools/list', params:{}, check:r =>
    Array.isArray(r.tools) && equal(r.tools.map(t => t.name).sort(), [...names].sort()) &&
    r.tools.every(t => t.inputSchema.type === 'object' && t.annotations.readOnlyHint === true &&
      t.annotations.openWorldHint === false)},
  call('arithmetic', 'scan_report', {report:'7/20 (30%)\n7/20 (35%)'}, r =>
    r.status === 'fail' && r.summary.failed === 1 && r.summary.passed === 1 &&
    equal(r.results.map(t => [t.line, t.status, t.expectedPercent]), [[1,'fail','35%'], [2,'pass','35%']])),
  call('comparison', 'compare_hypotheses', comparison(reading), r =>
    r.status === 'narrowed' && equal(r.remaining, ['A']) && equal(r.dependencies, ['lamp'])),
  call('withdrawal', 'compare_hypotheses', comparison(reading, {withdraw:'lamp'}), r =>
    r.status === 'indistinguishable' && equal(r.remaining, ['A','B']) && equal(r.dependencies, []) &&
    equal(r.history.map(t => t.reason), ['invalid-source','withdrawn'])),
  call('discovery', 'discover_rules', discovery(), r =>
    r.status === 'open' && r.next === 6 && r.purpose === 'distinguish' &&
    equal(r.candidates.map(h => h.predictions[6]).sort(), ['31','32'])),
  call('failed-control', 'discover_rules',
    discovery({index:6, value:32, control:'fail', independent:true, source:'sample'}), r =>
      r.status === 'open' && r.remaining.length === 2 && r.confirmed === 0 &&
      r.history[0].reason === 'failed-control' && r.history[0].used === false),
  call('variables', 'audit_variables', {plan:{
    version:1, records:[{inputs:[2], value:9}, {inputs:[2], value:12}],
    fields:[{name:'mode', values:[0,1]}], holdout:[{inputs:[2], value:9, values:[1]}],
  }}, r => r.status === 'conflict' && r.conflicts === 1 && equal(r.witness, [1,2]) &&
    r.solutions.length === 1 && equal(r.solutions[0].fields, ['mode']) &&
    r.solutions[0].retest === 'refuted' && r.solutions[0].testedPairs === 1 && equal(r.solutions[0].witness, [2,3])),
  call('missing-order', 'design_measurement', measurement([
    {counts:[1,1,0],value:1}, {counts:[1,1,0],value:2},
  ]), r => r.status === 'need-traces' && equal(r.witness, [1,2]) && r.next === null),
  call('measurement', 'design_measurement', measurement([
    {trace:'CL',value:1}, {trace:'LC',value:2},
  ]), separatesRules),
  call('revision', 'design_measurement', {plan:{
    version:1, alphabet:'AB', records:[{trace:'AB',value:1},{trace:'BA',value:1}],
    events:[{trace:'A',control:'pass',value:1},{trace:'AA',control:'pass',value:2},{trace:'BB',control:'pass',value:0}],
    challenge:[{trace:'AAABBABB',control:'pass',value:4},{trace:'AABAABBB',control:'pass',value:4}],
    revision:[{trace:'BBBBAAAA',control:'pass',value:5},{trace:'BBAAAAA',control:'pass',value:7}],
  }}, r => r.phase === 'revision' && r.prior.status === 'challenge-matched' && r.status === 'pending' &&
    r.rule === '+A+AAAA' && r.retests === 0 && r.next.trace === 'AAAABABA' &&
    r.next.predictions[0].value === 7 && r.next.boundary.prediction === 8),
  call('expansion', 'design_measurement', {plan:{
    version:1, alphabet:'AB', events:[], expansion:[],
    records:[{trace:'A',value:1},{trace:'AAA',value:3},{trace:'AAAA',value:4},{trace:'AAAAA',value:7}],
  }}, r => r.phase === 'expansion' && r.status === 'pending' && r.retests === 0 &&
    equal(r.terms,[{pattern:'A',weight:1},{pattern:'AAAAA',weight:2}]) &&
    equal(r.derivations[1].readings,[7,4,4,3]) && r.next.purpose === 'survey' &&
    r.boundary.prediction === 25 && r.boundary.rival === 26),
  call('structure', 'design_measurement', {plan:{
    version:1, alphabet:'AB', records:[{trace:'AB',value:1},{trace:'BA',value:0}], events:[],
    structure:[{trace:'A',value:1,control:'pass'},{trace:'B',value:0,control:'pass'},
      {trace:'BABBAA',value:0,control:'pass'}],
  }}, r => r.phase === 'structure' && r.status === 'pending' && r.retests === 0 &&
    r.model.kind === 'toggle' && r.model.weight === -1 && r.next.trace === 'BAAAAAAAAA' &&
    r.next.predictions[0].value === 0 && r.history[2].predictions.length === 5),
  call('self-audit', 'self_audit', selfAudit, r => r.status === 'fail' && r.summary.missedErrors === 1 &&
    r.blindSpots?.some(b => b.class === 'unbound-body-count')),
];

// One outstanding request at a time. Do not echo server output, paths or errors.
export function probe(launch = spawn, timeout = 10000) {
  const report = {ok:false, scope:'local-stdio', hostInvoked:false, tools:[], checks:[]};
  return new Promise(resolve => {
    let child, timer, done = false, step = 0, frame = '';
    const decoder = new TextDecoder('utf-8', {fatal:true});
    function finish(error) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      if (error) {
        report.stage = steps[step]?.stage ?? 'shutdown';
        report.error = error;
        child?.kill('SIGKILL');
      } else report.ok = true;
      resolve(report);
    }
    function send() {
      if (step === steps.length) return child.stdin.end();
      const {method, params} = steps[step];
      if (method === 'tools/list')
        child.stdin.write(JSON.stringify({jsonrpc:'2.0', method:'notifications/initialized'}) + '\n');
      child.stdin.write(JSON.stringify({jsonrpc:'2.0', id:step+1, method, params}) + '\n');
    }
    try {
      child = launch(process.execPath, [server], {
        windowsHide:true, stdio:'pipe', env:{NODE_V8_COVERAGE:''},
      });
      timer = setTimeout(() => finish('Timed out'), timeout);
      for (const stream of [child, child.stdin, child.stdout, child.stderr])
        stream.on('error', () => finish('Process or pipe error'));
      child.stderr.on('data', () => finish('Unexpected server diagnostics'));
      child.on('close', code => finish(code === 0 && step === steps.length ? null : 'Unexpected server exit'));
      child.stdout.on('data', chunk => {
        if (done) return;
        try {
          if (step === steps.length) return finish('Unexpected extra output');
          frame += decoder.decode(chunk, {stream:true});
          if (frame.length > 65536) return finish('Oversized response');
          if (!frame.includes('\n')) return;
          if (frame.indexOf('\n') !== frame.length-1) return finish('Unexpected extra output');
          const message = JSON.parse(frame + decoder.decode());
          frame = '';
          if (message.jsonrpc !== '2.0' || message.id !== step+1 || 'error' in message ||
              'method' in message || !object(message.result)) return finish('Invalid RPC response');
          const {stage, check} = steps[step];
          if (!check(message.result)) return finish('Unexpected result');
          if (stage === 'initialize') Object.assign(report, {protocolVersion, serverVersion:version});
          if (stage === 'tools/list') report.tools = [...names];
          report.checks.push(stage);
          step++;
          send();
        } catch { finish('Malformed response'); }
      });
      send();
    } catch { finish('Cannot start local server'); }
  });
}

export async function runProbe(args) {
  if (args.length && (args.length !== 1 || args[0] !== '--json'))
    throw Error('Usage: falsify-skill --probe [--json]');
  const result = await probe();
  if (!result.ok) process.exitCode = 1;
  if (args.length) console.log(JSON.stringify(result, null, 2));
  else {
    console.log('Local MCP over stdio only. No host invoked.');
    if (result.ok) console.log('PASS · ' + result.tools.join(', ') +
      '\nVerified arithmetic, source withdrawal, competing rules, failed controls, variable retesting, measurement design, revision, expansion and structure.');
    else console.error('FAIL · ' + result.stage + ' · ' + result.error);
  }
}
