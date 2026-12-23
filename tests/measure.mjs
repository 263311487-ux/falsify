import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { designMeasurement as design } from '../bin/measure.mjs';
import { lineReader } from '../bin/measure-cli.mjs';
import { startBreaks, stepBreaks, verifyBreaks, breakTrial } from '../bin/measure-live.mjs';

const file=name=>fileURLToPath(new URL('../'+name,import.meta.url));
const load=name=>JSON.parse(readFileSync(file('docs/'+name+'.json'),'utf8'));
const plan=load('measure');
const run=(args,input='')=>spawnSync(process.execPath,[file('bin/falsify-skill.mjs'),'--measure',...args],
  {input,encoding:'utf8',timeout:15000,windowsHide:true});
const live=await breakTrial(lineReader);
assert.deepEqual(live.summary.witness,[1,2]);
assert.equal(live.summary.status,'need-traces');
assert.equal(live.summary.next,null);
assert.deepEqual(live.initial,design(plan));
assert.deepEqual(live.initial.candidates,['+C+LC','+L+LC']);
assert.equal(live.initial.total,35);
assert.deepEqual(live.audit,{weakMissed:true,strongCaught:true});
assert.deepEqual(live.faulty.history.map(h=>[h.value,h.control,h.used]),[[0,'fail',false]]);
assert.equal(live.faulty.total,35);
assert.equal(live.faulty.next.trace,'L');
assert.deepEqual(live.report.history.map(h=>[h.trace,h.predictions.map(p=>p.value),h.value,h.revised,h.remaining]),[
  ['C',[0,1],1,false,18],['CCXL',[2],3,true,5],['LXL',[0,1,2],2,false,1],['L',[1],1,false,1]
]);
assert.deepEqual(live.check,{rule:'+C+L-CL',total:729,matched:729,failure:null});
const before={...live.plan,events:live.plan.events.slice(0,-1)};
assert.equal(design(before).status,'pending');
await assert.rejects(verifyBreaks(design(before),lineReader));
await assert.rejects(startBreaks(()=>0),/calibration/);
const broken=await breakTrial(t=>t==='LC'?100:lineReader(t));
assert.deepEqual([broken.initial.status,broken.check,broken.faulty],['out-of-family',null,null]);
const moved=await stepBreaks(plan,lineReader);
assert.deepEqual(moved.report,design({...plan,events:live.plan.events.slice(0,1)}));
assert.deepEqual(plan,load('measure'));
const challenge=load('measure-challenge');
const proposed=design(challenge);
assert.equal(proposed.status,'challenge-pending');
assert.equal(proposed.prior.status,'survived');
assert.deepEqual(proposed.prior.candidates,['+BB']);
const [a,b]=proposed.challenge.traces;
assert.deepEqual([a,b],['AAABBABB','AABAABBB']);
assert.equal(proposed.challenge.changed.length,8);
const event=(trace,value,control='pass')=>({trace,value,control});
const check=(...readings)=>design({...challenge,challenge:readings});
const split=check(event(a,2),event(b,3));
assert.equal(split.status,'family-refuted');
assert.equal(split.challenge.split,true);
assert.equal(split.next,null);
assert.deepEqual(split.prior,proposed.prior);
assert.equal(check(event(a,3)).status,'rule-refuted');
assert.equal(check(event(a,3)).challenge.nextTrace,b);
assert.equal(check(event(a,3),event(b,3)).status,'rule-refuted');
assert.equal(check(event(a,2),event(b,2)).status,'challenge-matched');
assert.equal(check(event(a,2),event(b,3,'fail')).status,'inconclusive');
assert.equal(check(event(a,null,'unknown'),event(b,3)).status,'rule-refuted');
assert.throws(()=>design({...challenge,records:challenge.records.concat({trace:a,value:2})}),/Event 2/);
const extra=design({...challenge,events:[],records:challenge.records.concat(
  challenge.events.map(({trace,value})=>({trace,value})),{trace:a,value:2})});
assert.ok(!extra.challenge.traces.includes(a));
const unknown=design({...plan,events:[event('C',null,'unknown')]});
assert.equal(unknown.total,35);
assert.equal(unknown.history[0].used,false);
assert.equal(unknown.next.trace,'L');
const inconsistent=design({...plan,records:[...plan.records,{trace:'LC',value:1}]});
assert.equal(inconsistent.status,'same-trace-conflict');
assert.deepEqual(inconsistent.conflict,[2,3]);
const duplicate={counts:[2,0,0],value:0};
assert.equal(design({...plan,records:[duplicate,duplicate]}).witness,null);
for (const invalid of [null, [], {}, {...plan,extra:true}, {...plan,version:2}, {...plan,alphabet:'LCL'},
  {...plan,alphabet:'A'}, {...plan,alphabet:'CLXYZ'}, {...plan,alphabet:'abc'}, {...plan,alphabet:'C\n'},
  {...plan,events:null}, {...plan,events:[event('L',2)]}, {...plan,events:[event('C',null)]},
  {...plan,events:[event('C',1,'ok')]}, {...plan,events:Array(13).fill(event('C',1))},
  {...plan,records:[plan.records[0],duplicate]}, {...plan,records:Array(33).fill(duplicate)},
  ...['','Cl','CL\n','Z','C'.repeat(17),42].map(trace=>({...plan,records:[plan.records[0],{trace,value:0}]})),
  ...[[0,0,0],[16,1,0],[1],[0,-1,2],[1,2,.5],Array(3)].map(counts=>({...plan,records:[duplicate,{counts,value:0}]})),
  ...[null,1e9+1,'1',-0.5].map(value=>({...plan,records:[{trace:'L',value},plan.records[1]]})),
  {...plan,challenge:[]},{...challenge,challenge:null},{...challenge,challenge:[event(b,2)]},
  {...challenge,challenge:[event(a,2),event(b,3),event(b,4)]},{...challenge,challenge:[event(a,null)]}])
  assert.throws(()=>design(invalid));

assert.deepEqual(JSON.parse(run(['breaks','--json']).stdout),live);
assert.match(run(['breaks']).stdout,/CCXL .*predicted 2 .*observed 3/);
assert.match(run(['--help']).stdout,/--measure/);
assert.deepEqual(JSON.parse(run(['--file',file('docs/measure.json'),'--json']).stdout),live.initial);
const stdin=data=>run(['--file','-','--json'],JSON.stringify(data));
assert.deepEqual(JSON.parse(stdin(challenge).stdout),proposed);
assert.match(run(['--file','-'],JSON.stringify({...challenge,challenge:[event(a,2),event(b,3)]})).stdout,/family-refuted/);
for (const [args,input] of [[[], ''],[['breaks','extra'],''],[['--file','-'],' '], [['--file','-'],'[]'],
  [['--file','-'],JSON.stringify(plan)+' '.repeat(65536)], [['--file','-'],Buffer.from([255])]]) {
  const p=run(args,input);
  assert.equal(p.status,1);
  assert.equal(p.stdout,'');
  assert.ok(p.stderr);
}
console.log('PASS ordered observations, failed controls, design, counterexamples, held-out readline and matched pairs');
