// Compare deterministic readings on a binary alphabet. A measurement on
// each single letter identifies the shared additive part of every model.
const exactShape=(row,keys)=>row!==null && typeof row==='object' && !Array.isArray(row) &&
  Object.keys(row).length===keys.length && keys.every(k=>Object.prototype.hasOwnProperty.call(row,k));
const bounded=(v,t)=>Number.isInteger(v) && Math.abs(v)<=(t.length===1?1e12:1e14);
const weights=[1,-1,2,-2,3,-3,4,-4];

function validateStructure(plan,excluded) {
  if (!exactShape(plan,['version','alphabet','records','events']) || plan.version!==1)
    throw Error('Supply version 1, alphabet, records and events');
  const {alphabet,records,events}=plan;
  if (typeof alphabet!=='string' || !/^[A-Z]{2}$/.test(alphabet) || alphabet[0]===alphabet[1])
    throw Error('Use two distinct uppercase symbols');
  const valid=t=>typeof t==='string' && t.length>=1 && t.length<=16 && [...t].every(c=>alphabet.includes(c));
  if (!Array.isArray(records) || records.length<2 || records.length>128 ||
      !Array.isArray(excluded) || excluded.length>91 || !excluded.every(valid) ||
      !Array.isArray(events) || events.length>40) throw Error('Use 2–128 records and up to 40 new tests');
  for (const row of records) if (!exactShape(row,['trace','value']) || !valid(row.trace) || !bounded(row.value,row.trace))
    throw Error('Expected ordered traces and bounded integer readings');
}

function countSymbol(trace,symbol) {
  let n=0;
  for (const c of trace) if (c===symbol) n++;
  return n;
}

function featureValue({kind,pattern,alphabet},trace) {
  switch (kind) {
    case 'base':return 0;
    case 'prefix':return Number(trace.startsWith(pattern));
    case 'suffix':return Number(trace.endsWith(pattern));
    case 'ends': {
      const [start,end]=pattern.split('|');
      return Number(trace.length>=start.length+end.length && trace.startsWith(start) && trace.endsWith(end));
    }
    case 'window': {
      let count=0;
      for (let i=0;i<trace.length;i++) if (trace.startsWith(pattern,i)) count++;
      return count;
    }
    case 'halves':return Math.floor(countSymbol(trace,pattern)/2);
    case 'pairs': {
      const n=countSymbol(trace,pattern);
      return n*(n-1)/2;
    }
    case 'product':
    case 'minimum': {
      const n=countSymbol(trace,alphabet[0]),m=trace.length-n;
      return kind==='product'?n*m:Math.min(n,m);
    }
    case 'ordered':
    case 'toggle': {
      let state=0,count=0;
      for (const c of trace) {
        if (c===pattern) count+=state;
        else state=kind==='toggle'?1-state:state+1;
      }
      return count;
    }
    default:throw Error('Unknown structural feature');
  }
}

function additive({alphabet,base},trace) {
  const n=countSymbol(trace,alphabet[0]);
  return n*base[0]+(trace.length-n)*base[1];
}

export function predictStructure(model,trace) {
  if (typeof trace!=='string' || trace.length>16 || ![...trace].every(c=>model.alphabet.includes(c)))
    throw Error('Expected up to sixteen declared symbols');
  return additive(model,trace)+model.weight*featureValue(model,trace);
}

export function labelStructure(model) {
  const {base,alphabet,kind,weight,pattern}=model;
  const parts=[];
  const add=(k,s)=>{
    if (k) parts.push((k<0?'-':'+')+(Math.abs(k)===1?'':Math.abs(k)+'*')+s);
  };
  add(base[0],alphabet[0]);
  add(base[1],alphabet[1]);
  add(weight,kind+'('+(pattern||alphabet)+')');
  return parts.join('')||'0';
}

function vocabulary(alphabet) {
  let level=[''];
  const words=[];
  for (let i=1;i<=10;i++) {
    level=level.flatMap(t=>[t+alphabet[0],t+alphabet[1]]);
    words.push(...level);
  }
  const features=[];
  const add=(family,kind,pattern='')=>features.push({family,kind,pattern,alphabet});
  for (const p of words.slice(2,126)) add('local','window',p);
  for (const p of words.slice(2,30)) {
    add('position','prefix',p);
    add('position','suffix',p);
  }
  for (const p of words.slice(0,6)) for (const q of words.slice(0,6)) add('position','ends',p+'|'+q);
  for (const kind of ['minimum','product']) add('global',kind);
  for (const s of alphabet) {
    for (const kind of ['pairs','halves','ordered']) add('global',kind,s);
    add('state','toggle',s);
  }
  // Only these public, fixed features are cached. No readings or extra
  // windows derived from the user's data persist between experiments.
  const values=features.map(f=>Uint8Array.from(words,t=>featureValue(f,t)));
  return {alphabet,words,features,values};
}

let fixed;
function prepare(alphabet,base,known) {
  if (fixed?.alphabet!==alphabet) fixed=vocabulary(alphabet);
  const {words,features,values}=fixed;
  const plain={alphabet,base,family:'additive',kind:'base',pattern:'',weight:0};
  const rows=[...known].map(([trace,y])=>({trace,residual:y-additive(plain,trace)}));
  const miss=rows.filter(r=>r.residual).sort((a,b)=>a.trace.length-b.trace.length)[0]?.trace;
  const extra=new Set();
  if (miss) for (let n=7;n<=10;n++)
    for (let i=0;i<=miss.length-n;i++) extra.add(miss.slice(i,i+n));
  const choices=features.concat([...extra].map(pattern=>({family:'local',kind:'window',pattern,alphabet})));
  const fits=[];
  if (!miss) fits.push({model:plain,values:new Uint8Array(words.length)});
  for (const [i,f] of choices.entries()) {
    // Any nonzero reading of the feature fixes its coefficient. If the
    // feature is always silent all eight coefficients are still possible.
    let weight=null,possible=true;
    for (const {trace,residual} of rows) {
      const amount=featureValue(f,trace);
      if (amount && weight===null) weight=residual/amount;
      if ((weight!==null && !weights.includes(weight)) || (weight??0)*amount!==residual) {
        possible=false;
        break;
      }
    }
    if (!possible) continue;
    const table=values[i]??Uint8Array.from(words,t=>featureValue(f,t));
    for (const k of weight===null?weights:[weight]) fits.push({model:{...f,base,weight:k},values:table});
  }
  return {fits,words,added:[...extra]};
}

// The additive part cancels when grouping forecasts. On a trace of length
// <=10 the largest feature is choose(10,2), with weight at most four.
function selectProbe(space,seen,retests) {
  const {fits,words}=space;
  const single=fits.length===1;
  const buckets=new Uint16Array(361);
  let best=null;
  for (let i=0;i<words.length;i++) {
    const t=words[i];
    if (seen.has(t)) continue;
    if (single) {
      // Alternate a trigger and a negative control when possible.
      const amount=fits[0].values[i];
      const rank=retests%2===0?amount:-amount;
      if (!best || rank>best.rank || (rank===best.rank && t.length>best.trace.length))
        best={i,trace:t,rank,worst:1};
      continue;
    }
    let worst=0,squares=0;
    buckets.fill(0);
    for (const {values,model} of fits) {
      const size=++buckets[180+values[i]*model.weight];
      worst=Math.max(worst,size);
      squares+=2*size-1;
      if (best && worst>best.worst) break;
    }
    if (!best || worst<best.worst || (worst===best.worst && squares<best.squares))
      best={i,trace:t,worst,squares};
    if (worst===1) break;
  }
  if (!best || (!single && best.worst===fits.length)) return null;
  const groups=new Map();
  for (const {model} of fits) {
    const value=predictStructure(model,best.trace);
    if (!groups.has(value)) groups.set(value,{value,count:0,example:labelStructure(model)});
    groups.get(value).count++;
  }
  return {trace:best.trace,purpose:single?'retest':'distinguish',worst:best.worst,
    predictions:[...groups.values()].sort((a,b)=>a.value-b.value)};
}

// Under a deterministic accumulated-output model, a common continuation
// giving different increments requires different states after the prefixes.
function memoryWitness(known) {
  const first=new Map();
  for (const [trace,y] of known) for (let i=trace.length-1;i>0;i--) {
    const prefix=trace.slice(0,i),suffix=trace.slice(i);
    if (!known.has(prefix)) continue;
    const x=known.get(prefix),delta=y-x;
    const prior=first.get(suffix);
    if (!prior) first.set(suffix,{prefix,x,y,delta});
    else if (prior.delta!==delta)
      return {prefixes:[prior.prefix,prefix],suffix,readings:[[prior.x,prior.y],[x,y]],deltas:[prior.delta,delta]};
  }
  return null;
}

export function* structureSteps(plan,excluded=[]) {
  validateStructure(plan,excluded);
  const {alphabet,records}=plan;
  const known=new Map(),seen=new Set(excluded),history=[];
  let conflict=null,space=null,retests=0;
  for (const [i,{trace,value}] of records.entries()) {
    if (known.has(trace) && known.get(trace)!==value)
      conflict??=[records.findIndex(r=>r.trace===trace)+1,i+1];
    known.set(trace,value);
    seen.add(trace);
  }
  const copy=m=>({...m,base:m.base.slice()});
  for (;;) {
    let status,next=null;
    const missing=[...alphabet].filter(s=>!known.has(s));
    const fresh=missing.find(s=>!seen.has(s));
    if (conflict) status='same-trace-conflict';
    else if (missing.length) {
      if (fresh && history.length<40) next={trace:fresh,purpose:'calibrate',predictions:[]};
      status=next?'calibrating':'blocked';
    } else {
      space??=prepare(alphabet,[...alphabet].map(s=>known.get(s)),known);
      const count=space.fits.length;
      if (count && history.length<40) next=selectProbe(space,seen,retests);
      if (!count) status='out-of-family';
      else if (count===1 && retests>=2) status='survived';
      else if (!next) status=history.length===40?'exhausted':'indistinguishable';
      else status=count===1?'pending':'open';
    }
    const fits=space?.fits??[],count=fits.length;
    const families={additive:0,local:0,position:0,global:0,state:0},examples={};
    for (const {model} of fits) {
      families[model.family]++;
      examples[model.family]??=copy(model);
    }
    const model=count===1?copy(fits[0].model):null;
    const snapshot=r=>({...r,predictions:r.predictions.map(v=>({...v}))});
    const report={phase:'structure',status,model,count,families,examples,conflict,missing,retests,
      memory:conflict?null:memoryWitness(known),added:space?.added.slice()??[],
      next:next && snapshot(next),history:history.map(snapshot)};
    const event=yield report;
    if (!next || !exactShape(event,['trace','control','value']) || event.trace!==next.trace ||
        !['pass','fail','unknown'].includes(event.control) ||
        !(bounded(event.value,event.trace) || (event.control!=='pass' && event.value===null)))
      throw Error('Structure event '+(history.length+1)+' needs the proposed input, a control and an integer reading');
    const {trace,control,value}=event,used=control==='pass';
    seen.add(trace);
    if (used) {
      known.set(trace,value);
      if (space) {
        space.fits=fits.filter(f=>predictStructure(f.model,trace)===value);
        retests=count===1 && space.fits.length===1?retests+1:0;
      } else if (missing.length===1) {
        space=prepare(alphabet,[...alphabet].map(s=>known.get(s)),known);
      }
    }
    history.push({...next,value,control,used,remaining:space?.fits.length??null});
  }
}

export function structureMeasurement(plan,excluded=[]) {
  const steps=structureSteps(plan,excluded);
  let report=steps.next().value;
  for (const event of plan.events) report=steps.next(event).value;
  return report;
}
