import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import { breakTrial,decodeTrace } from './measure-live.mjs';
import { planMeasurement } from './measurement-plan.mjs';
import { labelStructure } from './structure.mjs';
import { utf16Trial } from './structure-live.mjs';
import { segmentTrial } from './expand-live.mjs';
import { decoderTrial } from './revise-live.mjs';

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

function describeRevision(report) {
  console.log('Before revision: '+report.prior.status+' · '+report.development+' accepted records · '+report.excluded+' excluded');
  for (const step of report.history) {
    const forecasts=step.predictions.map(p=>p.value).join(', ');
    console.log(step.purpose+' · '+step.trace+' · forecasts ['+forecasts+'] · observed '+(step.value??'missing')+
      (step.used?'':' · ignored, control '+step.control)+' · remaining '+step.remaining);
  }
  console.log('Revision: '+report.status+' · '+report.count+(report.count===1?' fit · ':' fits · ')+report.originalFits+' using only symbols and pairs');
  if (report.rule) console.log(report.rule+' · '+report.retests+(report.retests===1?' fresh match':' fresh matches')+' since selection');
  else if (report.count) console.log(report.candidates.join(', ')+(report.count>report.candidates.length?' …':''));
  if (report.next) console.log('Suggested input ('+report.next.purpose+') · '+report.next.trace+' · forecasts '+
    report.next.predictions.map(p=>p.value+' ('+p.count+')').join(', '));
  const outside=report.next?.boundary;
  if (outside) console.log('Outside rival '+outside.rival+' also fits the accepted inputs and predicts '+outside.prediction+'.');
  console.log('Only the specified family was searched. Longer patterns may remain invisible.');
}

function describeDecode(result) {
  console.log('URLSearchParams · A = %, B = 4. Count occurrences after local decoding.');
  for (const {symbol,start,report,check,status} of Object.values(result)) {
    console.log('\nCounting '+symbol+' · '+start.count+' initial '+(start.count===1?'fit':'fits')+' after widening');
    describeRevision(report);
    console.log('Reserved check: '+status);
    if (!check) console.log('No rule qualified for validation.');
    else {
      console.log('Reserved length-nine traces: '+check.matched+'/'+check.total+' matched.');
      if (check.failure) console.log('First failure: '+JSON.stringify(check.failure));
    }
  }
}

function describeExpansion(report,historical=false) {
  const {prior,status,terms,retests,focus,next,boundary,runRival,coverage,blocked}=report;
  console.log('Before expansion: '+prior.status+' · '+report.development+' accepted · '+report.excluded+' excluded');
  console.log('Expansion: '+status+' · '+retests+' fresh matches · five-symbol coverage '+coverage.five+'/32');
  console.log('Terms: '+(terms.map(t=>(t.weight>0?'+':'')+t.weight+' × '+t.pattern).join(' ')||'0'));
  if (focus) console.log('Unresolved input: '+focus);
  if (blocked.length) console.log('Unavailable readings: '+blocked.join(', '));
  if (next && !historical) console.log('Suggested input ('+next.purpose+') · '+next.trace+' · forecast '+next.prediction);
  if (boundary) console.log('Adding '+boundary.pattern+' changes its forecast from '+boundary.prediction+' to '+boundary.rival+'.');
  if (runRival) console.log('Repeating increments '+JSON.stringify(runRival.cycles)+' on '+runRival.trace+
    ' predict '+runRival.runs+' against '+runRival.windows+'.');
}

function describeSegments({report,withdrawals,check}) {
  console.log('Intl.Segmenter · A = one regional indicator, B = x. Count grapheme clusters.');
  if (withdrawals.length) console.log('Earlier survivors withdrawn at steps '+withdrawals.map(h=>h.step).join(', '));
  if (!check) {
    describeExpansion(report);
    return console.log('No comparison qualified. Review the readings and controls.');
  }
  console.log('Historical snapshot before the contrast and validation grid:');
  describeExpansion(report.prior,true);
  console.log('Observed on '+check.contrast.trace+': '+check.contrast.value+' · '+check.contrast.status);
  for (const key of ['windows','runs']) {
    const {status,matched,failure}=check[key];
    console.log(key+' · '+status+' · '+matched+'/'+check.total+' matched on length eleven.');
    if (failure) console.log('First failure: '+JSON.stringify(failure));
  }
}

function describeStructure(report,priorOnly=false) {
  const {status,count,model,next,prior,development,excluded,retests,memory}=report;
  console.log('Before structure: '+prior.status+' · '+development+' accepted · '+excluded+' excluded');
  console.log('Structure: '+status+' · '+(report.missing.length?'missing '+report.missing.join(', '):count+' fits'));
  if (model) console.log(labelStructure(model)+' · '+retests+' fresh matches');
  if (memory) console.log('Append '+memory.suffix+' after '+memory.prefixes.join(' / ')+
    ' · increments '+memory.deltas.join(' / ')+'. Distinct states required under cumulative deterministic output.');
  if (next && !priorOnly) {
    console.log('Suggested input ('+next.purpose+') · '+next.trace);
    for (const p of next.predictions) console.log('  '+p.value+' · '+p.count+' predictions including '+p.example);
  }
  console.log('Limited to the declared structures. A matching model may still fail beyond these tests.');
}

function describeUTF16(trial) {
  console.log('UTF-16LE · prefix: A = FF, B = FE · alignment: A = 41 00, B = 42');
  for (const {kind,report,status,validation} of Object.values(trial)) {
    console.log('\n'+kind+' · before validation');
    describeStructure(report,true);
    console.log('Validation: '+status);
    if (!validation) continue;
    console.log('Length twelve: '+validation.matched+'/'+validation.total+' matched.');
    if (validation.failure) console.log('First failure: '+JSON.stringify(validation.failure));
  }
}

function describe(report) {
  if (report.phase==='structure') return describeStructure(report);
  if (report.phase==='contrast') {
    const {trace,value,control,windows,rival,kind}=report.contrast;
    console.log('Contrast: '+report.status+' · '+trace+' · control '+control+' · observed '+(value??'missing'));
    console.log('Windows: '+windows.prediction+' · '+windows.status+' · '+kind+': '+rival.prediction+' · '+rival.status);
    return;
  }
  if (report.phase==='expansion') return describeExpansion(report);
  if (report.phase==='revision') return describeRevision(report);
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
  const decode=rest.length===1 && rest[0]==='decode';
  const utf16=rest.length===1 && rest[0]==='utf16';
  const segments=rest.length===1 && rest[0]==='segments';
  const live=rest.length===1 && rest[0]==='breaks';
  const file=rest.length===2 && rest[0]==='--file' && rest[1];
  if (!live && !file && !decode && !segments && !utf16) throw Error('Use --measure breaks, --measure decode, --measure segments, --measure utf16 or --measure --file PLAN.json, optionally followed by --json');
  const plan=file ? await loadPlan(file,readStdin) : null;
  const result=decode ? decoderTrial() : live ? await breakTrial(lineReader) :
    segments ? segmentTrial() : utf16 ? utf16Trial() : planMeasurement(plan);
  if (json) return console.log(JSON.stringify(result,null,2));
  if (utf16) return describeUTF16(result);
  if (segments) return describeSegments(result);
  if (decode) return describeDecode(result);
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
