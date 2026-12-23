import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { designMeasurement } from '../bin/measure.mjs';
import { forecastRule,reopenMeasurement,reviseMeasurement } from '../bin/revise.mjs';
import { decodedText,decoderTrial } from '../bin/revise-live.mjs';

const file=name=>fileURLToPath(new URL('../'+name,import.meta.url));
const example=JSON.parse(readFileSync(file('docs/revise.json'),'utf8'));
const event=(trace,value,control='pass')=>({trace,value,control});
const plan={...example,revision:[]};
const original=reopenMeasurement(plan);
assert.equal(original.prior.status,'challenge-matched');
assert.deepEqual([original.count,original.originalFits,original.next.worst],[15,1,5]);
const accepted=[...example.records,...example.events,...example.challenge];
for (const [trace,value,count,retests] of [
  ['BBBBAAAA',5,5,0],['BBAAAAA',7,1,0],['AAAABABA',7,1,1],['ABABBAAB',4,1,2]
]) {
  const {next,rule}=reopenMeasurement(plan);
  assert.equal(trace,next.trace);
  if (rule) {
    const {added,rival,prediction}=next.boundary;
    assert.equal(added.length,5);
    assert.equal(forecastRule(rival,trace),prediction);
    assert.notEqual(prediction,forecastRule(rule,trace));
    for (const old of accepted) {
      assert.ok(!old.trace.includes(added));
      assert.equal(forecastRule(rival,old.trace),old.value);
    }
  }
  accepted.push(event(trace,value));
  plan.revision.push(event(trace,value));
  const state=reopenMeasurement(plan);
  assert.deepEqual(state.prior,original.prior);
  assert.deepEqual([state.count,state.retests],[count,retests]);
  assert.equal(state.status,count>1?'open':retests<2?'pending':'survived');
  assert.equal(state.rule,count===1?'+A+AAAA':null);
  assert.deepEqual(state.history.at(-1).predictions,next.predictions);
}
const next=reopenMeasurement(plan).next;
const fail=reopenMeasurement({...plan,revision:[...plan.revision,event(next.trace,next.boundary.prediction)]});
assert.deepEqual([fail.status,fail.count,fail.rule,fail.retests],['out-of-family',0,null,0]);
assert.equal(fail.history.at(-1).boundary.prediction,fail.history.at(-1).value);
const bad=reopenMeasurement({...plan,revision:[...plan.revision,event(next.trace,10,'fail')]});
assert.deepEqual([bad.count,bad.retests,bad.history.at(-1).used],[1,2,false]);
assert.notEqual(bad.next.trace,next.trace);
const altered={...example,challenge:[example.challenge[0],event('AABAABBB',null,'unknown')]};
const without=reopenMeasurement(altered);
assert.deepEqual([without.development,without.excluded,without.prior.status],[6,1,'inconclusive']);
assert.equal(forecastRule('+AA+AAA','AAAA'),5);
assert.equal(forecastRule('+Z-ZZ','ZZZZ'),1);
for (const rule of [null,'','+AAAAAA','+A-AB+AB+BB+AAAAA','+A+1','+A;']) assert.throws(()=>forecastRule(rule,'A'));
assert.throws(()=>forecastRule('+A','a'));
assert.throws(()=>reopenMeasurement({...example,challenge:[]}));
assert.throws(()=>reopenMeasurement({...example,revision:[event('AB',1)]}));
assert.throws(()=>reopenMeasurement({...example,alphabet:'ABC'}));
assert.throws(()=>reopenMeasurement({...example,revision:[event('BBBBAAAA',null)]}));
assert.throws(()=>reopenMeasurement({...example,revision:Array(13).fill(event('AB',0))}));
const rows=example.records;
assert.deepEqual(reviseMeasurement({version:1,alphabet:'AB',records:rows.concat({trace:'AB',value:2}),events:[]}).conflict,[1,3]);
const allContexts=Array.from({length:32},(_,i)=>i.toString(2).padStart(5,'0').replace(/0/g,'A').replace(/1/g,'B'));
const full=reviseMeasurement({version:1,alphabet:'AB',
  records:allContexts.map(trace=>({trace,value:forecastRule('+A',trace)})).concat(rows),events:[]});
assert.equal(full.rule,'+A');
assert.equal(full.next.newContexts,0);
assert.equal(full.next.boundary,null);

// The runtime, not the search, interprets percent escapes.
const inputs=[];
const demo=decoderTrial(t=>{inputs.push(t);return decodedText(t);});
assert.throws(()=>decoderTrial(()=>''),/control/);
assert.equal(demo.percent.start.prior.status,'family-refuted');
assert.equal(demo.letter.start.prior.status,'out-of-family');
assert.deepEqual(demo.letter.report.history.map(r=>r.remaining),[297,104,18,5,1,1,1]);
assert.deepEqual([demo.percent.report.rule,demo.letter.report.rule],['+A-ABB','+ABB']);
for (const {plan,start,report,check} of Object.values(demo)) {
  assert.equal(start.retests,0);
  assert.equal(report.retests,2);
  assert.equal(report.status,'survived');
  assert.deepEqual(check,{rule:report.rule,matched:512,total:512,failure:null});
  assert.deepEqual(report,reopenMeasurement(plan));
  const {revision,...prior}=plan;
  assert.deepEqual(designMeasurement(prior),report.prior);
  const traces=[...plan.records,...plan.events,...plan.challenge??[],...revision].map(r=>r.trace);
  assert.ok(traces.every(t=>t.length<=8));
  assert.equal(new Set(traces).size,traces.length);
}
const reserved=inputs.filter(t=>t.length===9);
assert.equal(reserved.length,1024);
assert.equal(new Set(reserved).size,512);
const hidden=decoderTrial(t=>t==='AAAAAAAAA'?'':decodedText(t));
assert.deepEqual(hidden.percent.check.failure,{trace:'AAAAAAAAA',prediction:9,value:0});
assert.equal(hidden.percent.check.matched,511);
assert.equal(hidden.percent.status,'refuted');
assert.equal(demo.letter.status,'matched');
assert.equal(demo.percent.status,'matched');

const run=(args,input='')=>spawnSync(process.execPath,[file('bin/falsify-skill.mjs'),'--measure',...args],
  {input,encoding:'utf8',timeout:15000,windowsHide:true});
assert.deepEqual(JSON.parse(run(['decode','--json']).stdout),demo);
assert.match(run(['decode']).stdout,/512\/512 matched/);
assert.deepEqual(JSON.parse(run(['--file',file('docs/revise.json'),'--json']).stdout),original);
assert.deepEqual(JSON.parse(run(['--file','-','--json'],JSON.stringify(plan)).stdout),reopenMeasurement(plan));
assert.match(run(['--file','-'],JSON.stringify(plan)).stdout,/Outside rival/);
for (const p of [{...example,revision:null},{...example,revision:[event('A',1)]},{...example,extra:'test'}]) {
  const r=run(['--file','-','--json'],JSON.stringify(p));
  assert.equal(r.status,1);
  assert.equal(r.stdout,'');
}
console.log('PASS revision, old failure replay, omitted terms, URL decoding and CLI');
