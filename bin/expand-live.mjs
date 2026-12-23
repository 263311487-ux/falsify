import { reopenMeasurement } from './revise.mjs';
import { expansionSteps, predictExpansion } from './expand.mjs';
import { planMeasurement, predictRuns } from './measurement-plan.mjs';

// One repeated regional indicator and a plain letter. Ask the runtime for
// grapheme cluster counts. No external text, files or network requests.
let segmenter;
export function graphemes(trace) {
  segmenter??=new Intl.Segmenter('en',{granularity:'grapheme'});
  const text=trace.replace(/A/g,'\u{1F1E6}').replace(/B/g,'x');
  return [...segmenter.segment(text)].length;
}

export function segmentTrial(measure=graphemes) {
  const read=trace=>{
    const n=measure(trace);
    if (!Number.isInteger(n) || n<Number(!!trace) || n>trace.length)
      throw Error('Invalid grapheme count. Discard this run');
    return n;
  };
  const control=()=>{
    if (read('')!==0 || read('AAB'.repeat(5))!==10 || read('AB'.repeat(7))!==14)
      throw Error('Grapheme control failed. Discard this run');
  };
  const observe=trace=>{
    const value=read(trace);
    control();
    return {trace,value,control:'pass'};
  };
  control();
  const records=['AB','BA'].map(trace=>({trace,value:read(trace)}));
  const plan={version:1,alphabet:'AB',records,events:[],revision:[]};
  let prior=reopenMeasurement(plan);
  while (prior.next && prior.status!=='survived') {
    plan.revision.push(observe(prior.next.trace));
    prior=reopenMeasurement(plan);
  }
  plan.expansion=[];
  const steps=expansionSteps({version:1,alphabet:'AB',events:[],
    records:records.concat(plan.revision.map(({trace,value})=>({trace,value})))});
  let state=steps.next().value;
  const withdrawals=[];
  // Illustrative stopping point chosen after inspecting a longer run.
  for (let i=0;i<48 && state.next;i++) {
    const event=observe(state.next.trace);
    plan.expansion.push(event);
    const updated=steps.next(event).value;
    if (state.status==='survived' && updated.status!=='survived')
      withdrawals.push({step:i+1,trace:event.trace,prediction:state.next.prediction,value:event.value});
    state=updated;
  }
  const report=planMeasurement(plan);
  if (report.status!=='survived' || !report.runRival)
    return {status:'unresolved',plan,report,withdrawals,check:null};
  const forecasts=Array.from({length:2048},(_,i)=>{
    const trace=i.toString(2).padStart(11,'0').replace(/0/g,'A').replace(/1/g,'B');
    return {trace,windows:predictExpansion(report.terms,trace),runs:predictRuns(report.runRival.cycles,trace)};
  });
  const tally=()=>({matched:0,failure:null});
  const {trace,windows,runs}=report.runRival;
  if (trace.length===11 || trace.length>13) throw Error('Contrast overlaps a reserved input length');
  plan.contrast=observe(trace);
  const decision=planMeasurement(plan);
  const contrast={trace,windows,runs,value:plan.contrast.value,status:decision.status};
  const check={total:forecasts.length,contrast,windows:tally(),runs:tally()};
  for (const arm of ['windows','runs']) check[arm].status=contrast[arm]===contrast.value?'matched':'refuted';
  for (const row of forecasts) {
    const value=read(row.trace);
    for (const arm of ['windows','runs']) {
      if (value===row[arm]) check[arm].matched++;
      else {
        check[arm].status='refuted';
        check[arm].failure??={trace:row.trace,prediction:row[arm],value};
      }
    }
  }
  control();
  return {status:'compared',plan,report:decision,withdrawals,check};
}
