import { planMeasurement } from './measurement-plan.mjs';
import { predictStructure } from './structure.mjs';

// Two measured outputs of the same local UTF-16LE decoder. For the prefix
// experiment, A=FF and B=FE. For alignment, A=41 00 and B=42 (one byte).
export function decodeCount(kind,trace) {
  if (kind==='prefix') {
    const data=Uint8Array.from(trace,s=>s==='A'?255:254);
    const preserve=new TextDecoder('utf-16le',{ignoreBOM:true}).decode(data);
    const ordinary=new TextDecoder('utf-16le').decode(data);
    return preserve.length-ordinary.length;
  }
  if (kind!=='alignment') throw Error('Unknown UTF-16 experiment');
  const data=Uint8Array.from([...trace].flatMap(s=>s==='A'?[65,0]:[66]));
  return new TextDecoder('utf-16le').decode(data).split('A').length-1;
}

function run(kind,measure) {
  const read=trace=>{
    const value=measure(kind,trace);
    if (!Number.isInteger(value) || value<0 || value>(kind==='prefix'?1:trace.length))
      throw Error('Invalid UTF-16 reading. Discard this run');
    return value;
  };
  const controls=kind==='prefix'?[['AB'+'A'.repeat(11),1],['BA'+'A'.repeat(11),0]]:
    [['B'+'A'.repeat(12),0],['BB'+'A'.repeat(11),11]];
  const check=()=>{
    for (const [t,y] of controls) if (read(t)!==y) throw Error('UTF-16 control failed. Discard this run');
  };
  check();
  const records=['AB','BA'].map(trace=>({trace,value:read(trace)}));
  const plan={version:1,alphabet:'AB',records,events:[],structure:[]};
  check();
  let report=planMeasurement(plan);
  while (report.next && report.status!=='survived') {
    const {trace}=report.next;
    const value=read(trace);
    check();
    plan.structure.push({trace,value,control:'pass'});
    report=planMeasurement(plan);
  }
  if (report.status!=='survived') return {kind,plan,report,status:'unresolved',validation:null};
  const forecasts=Array.from({length:4096},(_,i)=>{
    const trace=i.toString(2).padStart(12,'0').replace(/0/g,'A').replace(/1/g,'B');
    return {trace,prediction:predictStructure(report.model,trace)};
  });
  const validation={total:forecasts.length,matched:0,failure:null};
  for (const {trace,prediction} of forecasts) {
    const value=read(trace);
    if (value===prediction) validation.matched++;
    else validation.failure??={trace,prediction,value};
  }
  check();
  return {kind,plan,report,status:validation.failure?'refuted':'matched',validation};
}

export function utf16Trial(measure=decodeCount) {
  return {prefix:run('prefix',measure),alignment:run('alignment',measure)};
}
