import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expandMeasurement, expansionSteps, predictExpansion } from '../bin/expand.mjs';
import { planMeasurement, predictRuns } from '../bin/measurement-plan.mjs';
import { graphemes, segmentTrial } from '../bin/expand-live.mjs';

const file=name=>fileURLToPath(new URL('../'+name,import.meta.url));
const example=name=>JSON.parse(readFileSync(file('docs/'+name+'.json'),'utf8'));
const event=(trace,value,control='pass')=>({trace,value,control});
const row=(trace,value)=>({trace,value});
const p=example('expand');
const initial=planMeasurement(p);
assert.equal(initial.prior.status,'out-of-family');
assert.equal(initial.development,13);
assert.deepEqual(initial.next,{trace:'BABA',purpose:'isolate',prediction:2});
assert.equal(initial.boundary,null);

const fake=trace=>[...trace.matchAll(/A/g),...trace.matchAll(/(?=ABABA)/g)].length;
for (const {trace,value} of p.records) assert.equal(value,fake(trace));
for (const trace of ['BABA','ABABA','BAB','ABAB','ABBBBBAAAB','BBBABBAABA','AAABAAABBB','AABBAAAAAA']) {
  const r=planMeasurement(p);
  assert.equal(r.next.trace,trace);
  assert.ok(r.retests<2 && r.status!=='survived');
  assert.deepEqual(r.prior,initial.prior);
  p.expansion.push(event(trace,fake(trace)));
}
const fit=planMeasurement(p);
assert.equal(fit.status,'survived');
assert.equal(fit.retests,2);
assert.deepEqual(fit.terms,[{pattern:'A',weight:1},{pattern:'ABABA',weight:1}]);
assert.deepEqual(fit.derivations[1].readings,[4,2,2,1]);
assert.deepEqual(fit.boundary,{pattern:'AAAAAAAAAAA',prediction:11,rival:12});
for (const [value,control,status] of [
  [11,'pass','windows-matched'],[12,'pass','rival-matched'],[13,'pass','both-refuted'],
  [null,'unknown','inconclusive'],[12,'fail','inconclusive']
]) {
  const contrast=event(fit.boundary.pattern,value,control);
  const r=planMeasurement({...p,contrast});
  assert.equal(r.status,status);
  assert.equal(r.next,null);
  assert.deepEqual(r.prior,fit);
  assert.equal(r.contrast.used,control==='pass');
  if (control!=='pass') assert.deepEqual([r.contrast.windows.status,r.contrast.rival.status],['inconclusive','inconclusive']);
}

const two={version:1,alphabet:'AB',records:[row('A',1),row('B',0)],events:[]};
const large={...two,records:[row('A',100000000),row('B',0)],expansion:[]};
for (let i=0;i<8;i++) {
  const {trace,prediction}=planMeasurement(large).next;
  large.expansion.push(event(trace,prediction));
}
assert.equal(planMeasurement({...large,contrast:event('AAAAAAAAAAA',1100000001)}).status,'rival-matched');
assert.throws(()=>planMeasurement({...large,contrast:event('AAAAAAAAAAA',1e12+1)}));
const contradiction=expandMeasurement({...two,records:[...two.records,row('A',2)]});
assert.deepEqual([contradiction.conflict,contradiction.focus,contradiction.next,contradiction.boundary],[[1,3],null,null,null]);
const blocked=planMeasurement({...example('expand'),expansion:[event('BABA',999,'fail'),
  ...['ABABA','BAB','ABAB','BABAB','BABAAA','ABABAAA','BABAA','ABABAA','BABAAAA'].map(t=>event(t,fake(t)))]});
assert.equal(blocked.status,'blocked');
assert.equal(blocked.history[0].used,false);
assert.deepEqual(blocked.blocked,['BABA']);
const other=expandMeasurement({...two,records:[row('AAAA',4),row('ABAA',3)],
  events:[event('AA',null,'unknown'),event('AAA',0,'fail')]});
assert.equal(other.focus,'ABAA');
assert.equal(other.next.trace,'BA');
const skip=expandMeasurement(two,['AAAAAAAAAAA']);
assert.equal(skip.boundary.pattern,'AAAAAAAAAAB');
const earlier=example('revise');
earlier.challenge[1].control='fail';
earlier.revision.push(event(planMeasurement(earlier).next.trace,null,'unknown'));
const changed=planMeasurement({...earlier,expansion:[]});
assert.deepEqual([changed.prior.prior.status,changed.development,changed.excluded],['inconclusive',6,2]);
assert.equal(changed.retests,0);
const invalid=[{...p,expansion:null},{...p,expansion:[event('BABA',null)]},
  {...p,expansion:[event('BABA',1.1)]},{...p,expansion:[event('BABA',1e9+1)]},
  {...p,expansion:[event('BABA',0,'no')]},{...p,expansion:[event('BABA',2),event('BABA',2)]},
  {...p,expansion:Array(65).fill(event('A',0))},{...p,alphabet:'ABC'},
  {...p,extra:true},{...p,contrast:[]},{...p,contrast:event('A',1)},
  {...p,contrast:{...event('AAAAAAAAAAA',11),extra:true}},
  {...p,contrast:event('AAAAAAAAAAA',null)},{...p,contrast:event('AAAAAAAAAAA',11.1)},
  {...example('expand'),contrast:event('AAAAAAAAAAA',11)},
  {...example('measure-challenge'),expansion:[]},
  {...two,expansion:[],records:[{counts:[1,1],value:1},{counts:[1,1],value:1}]}];
for (const bad of invalid) assert.throws(()=>planMeasurement(bad));
const generator=expansionSteps(two);
Object.assign(generator.next().value.next,{trace:'A',purpose:'retest',prediction:1});
assert.throws(()=>generator.next(event('A',1)));
const final=expansionSteps(two);
let step=final.next().value;
for (let i=0;i<64;i++) {
  const {trace,prediction}=step.next;
  step=final.next(event(trace,prediction,i<56?'fail':'pass')).value;
}
assert.deepEqual([step.status,step.retests,step.next],['survived',2,null]);

// A contraction with period three and a different alphabet. The proposed
// rival must respect all the mixed readings.
const weights=[2,-1,3];
const alt={version:1,alphabet:'ZX',events:[],expansion:[],
  records:[row('X',1),row('XX',2),row('Z',2),row('ZZ',1),row('ZZZ',4),row('ZZZZ',6),
    row('ZZZZZ',5),row('ZZZZZZ',8),row('ZZXZZZ',6)]};
const rival=planMeasurement(alt).runRival;
assert.deepEqual(rival.cycles,{Z:weights,X:[1]});
assert.equal(rival.trace,'ZZZZZZZ');
assert.equal(rival.runs,10);
assert.notEqual(rival.windows,rival.runs);
const broken=planMeasurement({...alt,records:[...alt.records,row('ZX',17)]});
assert.equal(broken.runRival,null);

const calls=[];
const trial=segmentTrial(t=>{calls.push(t);return graphemes(t);});
const {check,plan,report,withdrawals}=trial;
assert.deepEqual(report,planMeasurement(plan));
assert.equal(report.status,'rival-matched');
assert.equal(report.prior.status,'survived');
assert.equal(report.prior.prior.status,'out-of-family');
assert.deepEqual(report.prior.runRival,{trace:'AAAAAAAA',windows:5,runs:4,cycles:{A:[1,0],B:[1]}});
assert.deepEqual(withdrawals.map(w=>w.step),[29,41]);
assert.deepEqual(check.contrast,{trace:'AAAAAAAA',windows:5,runs:4,value:4,status:'rival-matched'});
assert.deepEqual(check.windows,{matched:2028,status:'refuted',failure:{trace:'AAAAAAAAAAA',prediction:8,value:6}});
assert.deepEqual(check.runs,{matched:2048,status:'matched',failure:null});
const grid=calls.filter(t=>t.length===11);
assert.equal(grid.length,2048);
assert.equal(new Set(grid).size,2048);
assert.equal(calls.filter(t=>t==='AAAAAAAA').length,1);
const accepted=[...plan.records,...plan.revision,...plan.expansion];
for (const {trace,value} of accepted) {
  assert.equal(predictExpansion(report.prior.terms,trace),value);
  assert.equal(predictRuns(report.prior.runRival.cycles,trace),value);
}
for (const trace of grid) {
  const expected=trace.replace(/AA/g,'A').length;
  assert.equal(graphemes(trace),expected);
  assert.equal(predictRuns(report.prior.runRival.cycles,trace),expected);
}
assert.throws(()=>segmentTrial(t=>t.length),/control/);
for (const invalid of [null,0,NaN,12,1.5,'5'])
  assert.throws(()=>segmentTrial(t=>t==='A'.repeat(11)?invalid:graphemes(t)),/Invalid grapheme/);
assert.equal(segmentTrial(t=>t==='B'.repeat(11)?10:graphemes(t)).check.runs.status,'refuted');

const run=(args,input='')=>spawnSync(process.execPath,[file('bin/falsify-skill.mjs'),'--measure',...args],
  {input,encoding:'utf8',timeout:15000,windowsHide:true});
assert.deepEqual(JSON.parse(run(['segments','--json']).stdout),trial);
assert.deepEqual(JSON.parse(run(['--file',file('docs/expand.json'),'--json']).stdout),initial);
assert.deepEqual(JSON.parse(run(['--file','-','--json'],JSON.stringify(plan)).stdout),report);
assert.match(run(['--file','-'],JSON.stringify(plan)).stdout,/rival-matched/);
assert.match(run(['segments']).stdout,/refuted · 2028\/2048/);
assert.equal(run(['--file','-'],JSON.stringify(invalid[0])).status,1);
console.log('PASS expansion, fresh controls, revised forecasts, Unicode rivals and both CLI transports');
