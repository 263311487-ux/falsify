import { structureMeasurement } from './structure.mjs';
import { designMeasurement } from './measure.mjs';
import { reopenMeasurement } from './revise.mjs';
import { expandMeasurement, predictExpansion } from './expand.mjs';

// Independent of the window table. Hypothesize a repeating sequence of
// marginal readings within each uninterrupted run. A change resets the phase.
export function predictRuns(cycles,trace) {
  let last='',index=0,value=0;
  for (const symbol of trace) {
    if (symbol!==last) index=0;
    const cycle=cycles[symbol];
    value+=cycle[index++%cycle.length];
    last=symbol;
  }
  return value;
}

function runRival(alphabet,records,excluded,terms) {
  const known=new Map(records.map(r=>[r.trace,r.value]));
  const cycles={};
  for (const symbol of alphabet) {
    const changes=[];
    let last=0;
    for (let n=1;known.has(symbol.repeat(n));n++) {
      const reading=known.get(symbol.repeat(n));
      changes.push(reading-last);
      last=reading;
    }
    for (let period=1;period*2<=changes.length;period++) {
      if (changes.every((v,i)=>v===changes[i%period])) {
        cycles[symbol]=changes.slice(0,period);
        break;
      }
    }
    // With one reading only, hypothesize a constant increment.
    if (changes.length===1) cycles[symbol]=changes;
    if (!cycles[symbol]) return null;
  }
  if (Object.values(cycles).every(c=>c.length===1) ||
      records.some(r=>predictRuns(cycles,r.trace)!==r.value)) return null;
  for (let n=1;n<=16;n++) for (const symbol of alphabet) {
    const trace=symbol.repeat(n);
    if (known.has(trace) || excluded.includes(trace)) continue;
    const windows=predictExpansion(terms,trace),runs=predictRuns(cycles,trace);
    if (windows!==runs) return {cycles,trace,windows,runs};
  }
  return null;
}

// Keep the validated earlier replay in full. No prior reading or failed
// attempt can be mistaken for a fresh measurement after a representation change.
export function planMeasurement(input) {
  if (input?.structure===undefined) return previousMeasurement(input);
  const {structure,...plan}=input;
  const prior=previousMeasurement(plan);
  if (prior.status==='need-traces' || prior.challenge?.nextTrace)
    throw Error('Supply traces and finish any challenge before comparing structures');
  const {records,excluded}=earlierReadings(plan);
  const result=structureMeasurement({version:1,alphabet:plan.alphabet,records,events:structure},excluded);
  return {prior,development:records.length,excluded:excluded.length,...result};
}

function earlierReadings(plan) {
  const records=[...plan.records],excluded=[];
  const attempts=[...plan.events,...(plan.challenge??[]),...(plan.revision??[]),
    ...(plan.expansion??[]),...(plan.contrast?[plan.contrast]:[])];
  for (const {trace,value,control} of attempts) {
    if (control==='pass') records.push({trace,value});
    else excluded.push(trace);
  }
  return {records,excluded};
}

function previousMeasurement(input) {
  if (input?.expansion===undefined)
    return input?.revision===undefined ? designMeasurement(input) : reopenMeasurement(input);
  const {expansion,contrast,...plan}=input;
  const prior=plan.revision===undefined ? designMeasurement(plan) : reopenMeasurement(plan);
  if (prior.status==='need-traces' || prior.challenge?.nextTrace)
    throw Error('Obtain ordered records and complete any requested challenge first');
  const {records,excluded}=earlierReadings(plan);
  const result=expandMeasurement({version:1,alphabet:plan.alphabet,records,events:expansion},excluded);
  const development=records.length,ignored=excluded.length;
  const all=earlierReadings({...plan,expansion});
  const rival=result.boundary ? runRival(plan.alphabet,all.records,[...all.excluded,result.boundary.pattern],result.terms) : null;
  const report={prior,development,excluded:ignored,...result,runRival:rival};
  if (contrast===undefined) return report;
  if (report.status!=='survived' || !contrast || typeof contrast!=='object' || Array.isArray(contrast) ||
      Object.keys(contrast).length!==3 ||
      !['trace','control','value'].every(k=>Object.prototype.hasOwnProperty.call(contrast,k)) ||
      !['pass','fail','unknown'].includes(contrast.control))
    throw Error('Contrast requires a surviving model and a controlled reading');
  const {trace,value,control}=contrast;
  const used=control==='pass';
  if (!(Number.isInteger(value) && Math.abs(value)<=1e12 || (!used && value===null)))
    throw Error('Invalid contrast reading');
  const run=rival && rival.trace===trace ? rival : null;
  if (!run && trace!==report.boundary.pattern) throw Error('Choose a proposed contrast trace');
  const windows=run ? run.windows : report.boundary.prediction;
  const alternative=run ? run.runs : report.boundary.rival;
  const verdict=y=>!used?'inconclusive':value===y?'matched':'refuted';
  const status=!used?'inconclusive':value===windows?'windows-matched':
    value===alternative?'rival-matched':'both-refuted';
  return {phase:'contrast',status,prior:report,next:null,
    contrast:{trace,value,control,used,kind:run?'runs':'omitted-term',
      windows:{prediction:windows,status:verdict(windows)},
      rival:{prediction:alternative,status:verdict(alternative)}}};
}
