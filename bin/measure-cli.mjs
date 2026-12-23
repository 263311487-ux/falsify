import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import { breakTrial,decodeTrace } from './measure-live.mjs';
import { designMeasurement } from './measure.mjs';

// A final ordinary character ensures the last logical line is emitted even
// after a trailing terminator. Subtract that final line to count separators.
export async function lineReader(trace) {
  const input=Readable.from([decodeTrace(trace)+'x']);
  const lines=createInterface({input,crlfDelay:Infinity,terminal:false});
  let count=-1;
  for await (const line of lines) count++;
  return count;
}

async function loadPlan(file,readStdin) {
  const data=file==='-' ? await readStdin(65536) : readFileSync(file);
  if (data.length>65536) throw Error('Limit the plan to 65,536 bytes');
  try { return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(data)); }
  catch { throw Error('Expected UTF-8 JSON for a measurement plan'); }
}

function describe(report) {
  if (report.challenge) {
    const c=report.challenge;
    console.log('Original fit: '+report.prior.candidates[0]+' · '+report.prior.status);
    console.log('Same symbol and pair counts: '+c.traces.join(' / ')+' · predicted '+c.prediction+' on both');
    console.log('Different triple counts: '+c.changed.join(', '));
    for (const r of c.observations) console.log(r.trace+' · observed '+(r.value??'missing')+' · control '+r.control);
    console.log('Status: '+report.status);
    if (c.nextTrace) console.log('Next challenge trace: '+c.nextTrace);
    if (c.split) console.log('No deterministic function of the symbol and pair counts fits both readings.');
    return;
  }
  const {status,count,terms,candidates,total,next,witness,retests}=report;
  console.log('Status: '+status);
  if (witness) console.log('Equal totals, different readings at original rows '+witness.join(' and ')+'.');
  if (status==='need-traces') return console.log('Check readings and missing state. This search needs ordered records.');
  if (status==='same-trace-conflict')
    return console.log('Check the instrument and missing state at rows '+report.conflict.join(' and ')+'.');
  const predictions=step=>step.predictions.map(p=>p.value+' ('+p.example+')').join(' or ');
  for (const h of report.history) {
    console.log(h.trace+' · predicted '+predictions(h)+' · observed '+(h.value??'missing')+
      (h.used ? (h.revised?' · all shortest rules failed':'') : ' · ignored, control '+h.control)+
      ' · '+h.remaining+' fits left');
  }
  if (!total) return console.log('No fit in the bounded search. Check readings or change the search family.');
  console.log(total+(total===1?' fit · ':' fits · ')+count+' shortest ('+terms+' terms) · '+retests+(retests===1?' fresh match':' fresh matches')+' since selection');
  console.log(candidates.join(', ')+(count>candidates.length?' …':''));
  if (count===1) console.log('Set "challenge" to [] in the plan to test the limits of these counts.');
  if (next) console.log('Suggested input ('+next.purpose+') · '+next.trace+' · predicted '+predictions(next));
  console.log('A fit is provisional. Equivalent predictions can conceal other mechanisms.');
}

export async function runMeasure(args,readStdin) {
  const json=args[args.length-1]==='--json';
  const rest=json?args.slice(0,-1):args;
  const live=rest.length===1 && rest[0]==='breaks';
  const file=rest.length===2 && rest[0]==='--file' && rest[1];
  if (!live && !file) throw Error('Use --measure breaks or --measure --file PLAN.json, optionally followed by --json');
  const result=live ? await breakTrial(lineReader) : designMeasurement(await loadPlan(file,readStdin));
  if (json) return console.log(JSON.stringify(result,null,2));
  if (!live) return describe(result);
  console.log('Node readline · C = CR, L = LF, X = text. Count line breaks, including trailing breaks.');
  describe(result.summary);
  console.log('With retained traces CL and LC · '+result.initial.candidates.join(' or '));
  describe(result.report);
  if (result.check) {
    console.log('Reserved length-six traces: '+result.check.matched+'/'+result.check.total+' matched.');
    if (result.check.failure) console.log('First failure: '+JSON.stringify(result.check.failure));
  }
  console.log('Simulated loss of CR · weak controls missed: '+result.audit.weakMissed+
    ' · stronger controls caught: '+result.audit.strongCaught+' · faulty reading used: '+(result.faulty?.history[0].used??'unavailable'));
}
