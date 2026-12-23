import { designMeasurement } from './measure.mjs';

// This known target tests the search and the instrument. The search receives
// only labeled examples. Calibration, discovery and validation lengths differ.
export function decodeTrace(trace) {
  return trace.replace(/C/g,'\r').replace(/L/g,'\n').replace(/X/g,'x');
}

async function calibrated(meter,checks) {
  for (const [trace,expected] of checks)
    if (await meter(trace)!==expected) return false;
  return true;
}

const weakChecks=[['XXXXX',0],['XLXXX',1]];
const fullChecks=[...weakChecks,['XXCXX',1],['XCLXX',1],['XLCXX',2]];
const dropCR=meter=>trace=>meter(trace.replace(/C/g,''));

export async function startBreaks(meter) {
  if (!await calibrated(meter,fullChecks)) throw Error('Initial line reader failed calibration');
  const fault=dropCR(meter);
  const audit={
    weakMissed:await calibrated(fault,weakChecks),
    strongCaught:!await calibrated(fault,fullChecks)
  };
  const records=[];
  for (const trace of ['CL','LC']) records.push({trace,value:await meter(trace)});
  const plan={version:1,alphabet:'CLX',records,events:[]};
  const summary=designMeasurement({...plan,records:records.map(({value})=>({counts:[1,1,0],value}))});
  return {plan,summary,report:designMeasurement(plan),audit};
}

export async function stepBreaks(plan,meter,fault=false) {
  const {next}=designMeasurement(plan);
  if (!next) throw Error('No available probe');
  const read=fault?dropCR(meter):meter;
  const value=await read(next.trace);
  const control=await calibrated(read,fullChecks)?'pass':'fail';
  const updated={...plan,events:[...plan.events,{trace:next.trace,value,control}]};
  return {plan:updated,report:designMeasurement(updated),control};
}

// Use the selected expression, never the known target formula, for forecasts.
export async function verifyBreaks(report,meter) {
  if (report.total!==1 || !report.retests || report.candidates.length!==1)
    throw Error('First retest a unique counting rule');
  const rule=report.candidates[0];
  if (!/^(?:[+-][CLX]{1,2}){1,3}$/.test(rule)) throw Error('Invalid counting rule');
  const terms=rule.match(/[+-][CLX]{1,2}/g);
  const reserved=['C','L','X'];
  let rows=[''];
  for (let i=0;i<6;i++) rows=rows.flatMap(s=>reserved.map(c=>s+c));
  const forecasts=rows.map(trace=>{
    let prediction=0;
    for (const term of terms)
      for (let i=0;i<trace.length;i++)
        if (trace.startsWith(term.slice(1),i)) prediction+=term[0]==='+'?1:-1;
    return {trace,prediction};
  });
  if (!await calibrated(meter,fullChecks)) throw Error('Line reader failed calibration');
  let matched=0,failure=null;
  for (const {trace,prediction} of forecasts) {
    const value=await meter(trace);
    if (prediction===value) matched++;
    else failure??={trace,prediction,value};
  }
  return {rule,total:rows.length,matched,failure};
}

export async function breakTrial(meter) {
  const {plan,summary,report:initial,audit}=await startBreaks(meter);
  let state={plan,report:initial};
  while (state.report.next && !(state.report.total===1 && state.report.retests)) {
    state=await stepBreaks(state.plan,meter);
  }
  const {report}=state;
  const check=report.total===1 && report.retests ? await verifyBreaks(report,meter) : null;
  // Separate counterfactual replay. It cannot affect the main run.
  const faulty=initial.next ? (await stepBreaks(plan,meter,true)).report : null;
  return {summary,initial,audit,plan:state.plan,report,check,faulty};
}
