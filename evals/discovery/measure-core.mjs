import assert from 'node:assert/strict';
import { designMeasurement } from '../../bin/measure.mjs';

function words(n) {
  if (!n) return [''];
  return words(n-1).flatMap(w=>[w+'A',w+'B']);
}
const initial=['AB','BA'];
const probes=[1,2,3,4].flatMap(words).filter(t=>!initial.includes(t));
const validation='ABBAAB';
const scoring=[5,6].flatMap(words).filter(t=>t!==validation);
const patterns=[1,2].flatMap(words);
const signed=terms=>terms.flatMap(p=>['+'+p,'-'+p]);
function* combinations(items,n,from=0) {
  if (n===0) { yield []; return; }
  for (let i=from;i<=items.length-n;i++)
    for (const tail of combinations(items,n-1,i+1)) yield [items[i],...tail];
}
const inside=[1,2,3].flatMap(n=>[...combinations(patterns,n)].flatMap(parts=>
  parts.reduce((rows,p)=>rows.flatMap(s=>signed([p]).map(term=>s+term)),[''])));
const outside=n=>signed(words(n)).flatMap(head=>['',...signed(patterns)].map(other=>head+other));

const stress=outside(3),longer=outside(4);

// Evaluate both the generator and the locked forecast by matching every offset.
function read(rule,trace) {
  const terms=rule.match(/[+-][AB]{1,4}/g);
  assert.equal(terms.join(''),rule);
  let value=0;
  for (const term of terms) {
    const pattern=term.slice(1);
    for (let i=0;i<trace.length;i++)
      if (trace.startsWith(pattern,i)) value+=term[0]==='+'?1:-1;
  }
  return value;
}

function lock(target,schedule) {
  const observe=trace=>({trace,value:read(target,trace)});
  const records=initial.map(observe);
  const plan={version:1,alphabet:'AB',records,events:[]};
  const readings=[];
  let fallback=0;
  for (let i=0;i<3;i++) {
    let trace;
    if (schedule) trace=schedule[i];
    else {
      trace=designMeasurement(plan).next?.trace;
      if (!trace) {
        fallback++;
        trace=probes.find(t=>!readings.some(r=>r.trace===t));
      }
    }
    assert.ok(probes.includes(trace) && !readings.some(r=>r.trace===trace));
    const row=observe(trace);
    readings.push(row);
    if (!schedule && !fallback) plan.events.push({...row,control:'pass'});
    else {
      plan.records=records.concat(readings);
      plan.events=[];
    }
  }
  const fit=designMeasurement(plan);
  const rule=fit.count===1 ? fit.candidates[0] : null;
  const prediction=rule ? read(rule,validation) : null;
  const actual=read(target,validation);
  const receipt={readings,fallback,rule,prediction,actual};
  if (!rule || prediction!==actual) receipt.reason=!fit.count?'no-fit':!rule?'tie':'validation';
  return receipt;
}

function score(target,receipt) {
  const {rule,prediction,actual}=receipt;
  if (!rule || prediction!==actual) return {...receipt,outcome:'defer'};
  for (const t of scoring) {
    const forecast=read(rule,t);
    const value=read(target,t);
    if (forecast!==value)
      return {...receipt,outcome:'wrong',witness:{trace:t,forecast,value}};
  }
  return {...receipt,outcome:'correct'};
}

export { initial,probes,validation,scoring,combinations,inside,stress,longer,read,lock,score };
