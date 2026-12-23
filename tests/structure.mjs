import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { structureMeasurement, structureSteps, predictStructure, labelStructure } from '../bin/structure.mjs';
import { planMeasurement } from '../bin/measurement-plan.mjs';
import { utf16Trial, decodeCount } from '../bin/structure-live.mjs';

const file=name=>fileURLToPath(new URL('../'+name,import.meta.url));
const example=name=>JSON.parse(readFileSync(file('docs/'+name+'.json'),'utf8'));
const row=(trace,value)=>({trace,value});
const event=(trace,value,control='pass')=>({trace,value,control});
const initial=example('structure');
const endpoint=t=>t.split('A').length-1+Number(/^AB[AB]*AA$/.test(t));
const before=planMeasurement(initial);
assert.equal(before.status,'calibrating');
assert.deepEqual(before.next,{trace:'B',purpose:'calibrate',predictions:[]});
assert.equal(before.development,26);
for (const {trace,value} of initial.records) assert.equal(value,endpoint(trace));
const history={...initial,records:initial.records.slice(0,2),
  expansion:initial.records.slice(2).map(r=>({...r,control:'pass'}))};
const reopened=planMeasurement(history);
assert.equal(reopened.prior.status,'survived');
assert.equal(reopened.prior.terms[1].pattern,'ABAABBBAA');
assert.deepEqual({...reopened,prior:before.prior},before);
assert.equal(reopened.retests,0);
const chosen={...history,structure:[event('B',0)]};
const split=planMeasurement(chosen);
assert.equal(split.count,2);
assert.deepEqual(split.families,{additive:0,local:1,position:1,global:0,state:0});
assert.equal(split.next.trace,'ABAA');
assert.deepEqual(split.next.predictions.map(p=>p.value),[3,4]);
assert.ok(split.added.includes('ABAABBBAA'));
for (const model of Object.values(split.examples))
  for (const {trace,value} of initial.records) assert.equal(predictStructure(model,trace),value);
assert.equal(planMeasurement({...chosen,structure:[...chosen.structure,event('ABAA',5)]}).status,'out-of-family');
const attempts=[event('ABAA',4),event('ABAAAAAAAA',10),event('AAAAAAAAAA',10)];
for (const [i,e] of attempts.entries()) {
  chosen.structure.push(e);
  const r=planMeasurement(chosen);
  assert.equal(labelStructure(r.model),'+A+ends(AB|AA)');
  assert.equal(r.retests,i);
  assert.equal(r.status,i===2?'survived':'pending');
  assert.equal(r.history.at(-1).remaining,1);
}
const fit=planMeasurement(chosen);
for (const [control,value] of [['unknown',null],['fail',-111]]) {
  const next=planMeasurement({...chosen,structure:[...chosen.structure,event(fit.next.trace,value,control)]});
  assert.equal(next.retests,2);
  assert.equal(next.status,'survived');
  assert.notEqual(next.next.trace,fit.next.trace);
  assert.deepEqual(next.memory,fit.memory);
}
const defeated=planMeasurement({...chosen,structure:[...chosen.structure,event(fit.next.trace,99)]});
assert.deepEqual([defeated.status,defeated.count,defeated.retests,defeated.next],['out-of-family',0,0,null]);
const blocked=planMeasurement({...history,structure:[event('B',null,'unknown')]});
assert.equal(blocked.status,'blocked');
assert.equal(blocked.history[0].remaining,null);
const contrastPlan={...example('expand'),expansion:[
  ['BABA',2],['ABABA',4],['BAB',1],['ABAB',2],['ABBBBBAAAB',4],['BBBABBAABA',4],['AAABAAABBB',6],['AABBAAAAAA',8]
].map(([t,y])=>event(t,y))};
const contrast=event('AAAAAAAAAAA',12);
for (const control of ['pass','unknown']) {
  const r=planMeasurement({...contrastPlan,contrast:{...contrast,control},structure:[]});
  assert.deepEqual([r.development,r.excluded,r.retests],control==='pass'?[22,0,0]:[21,1,0]);
  assert.equal(r.prior.status,control==='pass'?'rival-matched':'inconclusive');
}

// An increment needs four readings. Different totals alone are insufficient.
const memory=records=>structureMeasurement({version:1,alphabet:'AB',records,events:[]}).memory;
assert.equal(memory([row('B',0),row('BA',1),row('BAA',2)]),null);
assert.deepEqual(memory([row('BA',1),row('BAB',1),row('BAA',2),row('BABA',1)]),
  {prefixes:['BA','BAB'],suffix:'A',readings:[[1,2],[1,1]],deltas:[1,0]});
const conflict=planMeasurement({...initial,records:[row('AB',1),row('BA',2),row('AB',0)]});
assert.deepEqual([conflict.conflict,conflict.memory,conflict.next],[[1,3],null,null]);
const it=structureSteps({version:1,alphabet:'AB',records:initial.records,events:[]});
const first=it.next().value;
first.next.trace='AB';
assert.throws(()=>it.next(event('AB',1)));
const safe=structureSteps({version:1,alphabet:'AB',records:initial.records,events:[]});
safe.next();
const mutable=safe.next(event('B',0)).value;
mutable.examples.position.base[0]=999;
mutable.next.predictions[0].value=999;
mutable.history[0].value=999;
const retained=safe.next(event('ABAA',4)).value;
assert.equal(retained.model.base[0],1);
assert.equal(retained.history[0].value,0);
assert.equal(retained.history[1].predictions[0].value,3);
for (const invalid of [null,{},Array(41).fill(event('B',0)),[event('B',null)],[event('B',1e12+1)],
  [event('B',0,'unchecked')],[event('A',0)],[event('B',0),event('B',0)],
  [{...event('B',1),extra:true}]]) assert.throws(()=>planMeasurement({...initial,structure:invalid}));
assert.throws(()=>planMeasurement({...example('measure-challenge'),structure:[]}));
assert.throws(()=>planMeasurement({...initial,alphabet:'ABC'}));
assert.throws(()=>planMeasurement({...initial,records:[{counts:[1,0],value:1},{counts:[0,1],value:0}]}));

const inputs={prefix:[],alignment:[]};
const trial=utf16Trial((kind,t)=>{inputs[kind].push(t);return decodeCount(kind,t);});
for (const {kind,plan,report,status,validation} of Object.values(trial)) {
  assert.deepEqual(report,planMeasurement(plan));
  assert.equal(status,'matched');
  assert.equal(report.retests,2);
  assert.deepEqual(validation,{total:4096,matched:4096,failure:null});
  const traces=inputs[kind].filter(t=>t.length===12);
  assert.equal(traces.length,4096);
  assert.equal(new Set(traces).size,4096);
  assert.ok(inputs[kind].slice(-4098,-2).every(t=>t.length===12));
  assert.equal(labelStructure(report.model),kind==='prefix'?'+prefix(AB)':'+A-toggle(A)');
  for (const t of traces) {
    const expected=kind==='prefix'?Number(t.startsWith('AB')):
      t.split('B').reduce((sum,w,i)=>sum+(i%2===0?w.length:0),0);
    assert.equal(decodeCount(kind,t),expected);
    assert.equal(predictStructure(report.model,t),expected);
  }
}
assert.throws(()=>utf16Trial(()=>0),/control/);
assert.throws(()=>utf16Trial((k,t)=>t.length===12?null:decodeCount(k,t)),/Invalid/);
const faulty=utf16Trial((k,t)=>k==='alignment' && t==='A'.repeat(12)?11:decodeCount(k,t));
assert.equal(faulty.alignment.status,'refuted');
assert.deepEqual(faulty.alignment.validation.failure,{trace:'AAAAAAAAAAAA',prediction:12,value:11});
assert.equal(faulty.prefix.status,'matched');

const run=(args,input='')=>spawnSync(process.execPath,[file('bin/falsify-skill.mjs'),'--measure',...args],
  {input,encoding:'utf8',timeout:15000,windowsHide:true});
assert.deepEqual(JSON.parse(run(['utf16','--json']).stdout),trial);
assert.match(run(['utf16']).stdout,/4096\/4096 matched/);
assert.deepEqual(JSON.parse(run(['--file',file('docs/structure.json'),'--json']).stdout),before);
assert.deepEqual(JSON.parse(run(['--file','-','--json'],JSON.stringify(chosen)).stdout),fit);
assert.match(run(['--file','-'],JSON.stringify(chosen)).stdout,/ends\(AB\|AA\)/);
assert.equal(run(['--file','-'],JSON.stringify({...chosen,structure:null})).status,1);
console.log('PASS structure, memory, historical evidence, UTF-16LE controls and replay');
