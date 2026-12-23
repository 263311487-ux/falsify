// Known URL form behavior, measured locally. Never resolve or fetch a URL.
import { designMeasurement } from './measure.mjs';
import { reopenMeasurement,forecastRule } from './revise.mjs';

export function decodedText(trace) {
  const payload=trace.replace(/A/g,'%').replace(/B/g,'4');
  return new URLSearchParams('v='+payload).get('v');
}

function calibration(decode) {
  // Different length from all discovery, retest and evaluation inputs.
  return decode('BBBBBBBBBBB')==='44444444444' &&
    decode('ABBBBBBBBBB')==='D44444444' && decode('BBBBBBBBBBA')==='4444444444%';
}

function runDecoder(symbol,decode) {
  const measure=trace=>decode(trace).split(symbol).length-1;
  const observe=trace=>{
    const value=measure(trace);
    if (!calibration(decode)) throw Error('Decoder control failed. Discard this run');
    return {trace,value,control:'pass'};
  };
  if (!calibration(decode)) throw Error('Initial decoder control failed');
  const records=['AB','BA'].map(trace=>({trace,value:measure(trace)}));
  const plan={version:1,alphabet:'AB',records,events:[]};
  for (let i=0;i<3;i++) {
    const {next}=designMeasurement(plan);
    if (!next) break;
    plan.events.push(observe(next.trace));
  }
  if (designMeasurement(plan).count===1) {
    plan.challenge=[];
    const {traces}=designMeasurement(plan).challenge;
    for (const trace of traces) plan.challenge.push(observe(trace));
  }
  // Trigger wider search on either a failed family or an apparent match.
  plan.revision=[];
  const start=reopenMeasurement(plan);
  let report=start;
  while (report.next && report.status!=='survived') {
    plan.revision.push(observe(report.next.trace));
    report=reopenMeasurement(plan);
  }
  if (report.status!=='survived') return {symbol,plan,start,report,check:null,status:'unresolved'};
  const rule=report.rule;
  let traces=[''];
  for (let i=0;i<9;i++) traces=traces.flatMap(t=>[t+'A',t+'B']);
  const forecasts=traces.map(trace=>({trace,prediction:forecastRule(rule,trace)}));
  const check={rule,total:forecasts.length,matched:0,failure:null};
  for (const {trace,prediction} of forecasts) {
    const value=measure(trace);
    if (value===prediction) check.matched++;
    else check.failure??={trace,prediction,value};
  }
  if (!calibration(decode)) throw Error('Decoder control failed. Discard this run');
  return {symbol,plan,start,report,check,status:check.failure?'refuted':'matched'};
}

export function decoderTrial(decode=decodedText) {
  return {percent:runDecoder('%',decode),letter:runDecoder('D',decode)};
}
