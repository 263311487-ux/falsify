// Learn an integer weight for a word from the four readings that isolate it.
// The empty trace is assumed to give zero. See docs/Expansion.lean.
const exactKeys=(row,keys)=>row!==null && typeof row==='object' && !Array.isArray(row) &&
  Object.keys(row).length===keys.length && keys.every(k=>Object.prototype.hasOwnProperty.call(row,k));
const exactValue=v=>Number.isInteger(v) && Math.abs(v)<=1e9;

function validateExpansion(plan,excluded) {
  if (!exactKeys(plan,['version','alphabet','records','events']) || plan.version!==1)
    throw Error('Supply expansion version 1, alphabet, records and events');
  const {alphabet,records,events}=plan;
  if (typeof alphabet!=='string' || !/^[A-Z]{2}$/.test(alphabet) || alphabet[0]===alphabet[1])
    throw Error('Expansion requires two different uppercase symbols');
  const trace=t=>typeof t==='string' && t.length>=1 && t.length<=16 && [...t].every(c=>alphabet.includes(c));
  if (!Array.isArray(records) || records.length<2 || records.length>64 ||
      !Array.isArray(events) || events.length>64 ||
      !Array.isArray(excluded) || excluded.length>26 || !excluded.every(trace))
    throw Error('Use 2–64 records and up to 64 expansion events');
  for (const r of records) {
    if (!exactKeys(r,['trace','value']) || !trace(r.trace) || !exactValue(r.value))
      throw Error('Use ordered traces and exact integer readings');
  }
}

export function predictExpansion(terms,trace) {
  let sum=0;
  for (const {pattern,weight} of terms) {
    if (!pattern) throw Error('Expected a nonempty pattern');
    for (let i=0;i<trace.length;i++) if (trace.startsWith(pattern,i)) sum+=weight;
  }
  return sum;
}

const trims=w=>[w.slice(0,-1),w.slice(1),w.slice(1,-1)];

// A position inside the trace contributes once to this weight, even when
// a shorter piece occurs on both sides. Keep only forced nonzero weights.
function derive(known) {
  const derivations=[],terms=[];
  for (const [pattern,value] of known) {
    if (!pattern) continue;
    const parts=trims(pattern);
    if (!parts.every(t=>known.has(t))) continue;
    const readings=[value,...parts.map(t=>known.get(t))];
    const weight=value-readings[1]-readings[2]+readings[3];
    if (!weight) continue;
    derivations.push({pattern,weight,readings});
    terms.push({pattern,weight});
  }
  return {terms,derivations};
}

// Every new test has length at most ten. A longer pattern absent even
// from the original records gives a concrete rival for the entire pool.
function hiddenPattern(alphabet,records,excluded) {
  for (let i=0;i<2048;i++) {
    const pattern=i.toString(2).padStart(11,'0').replace(/[01]/g,b=>alphabet[b]);
    if (!excluded.includes(pattern) && records.every(row=>!row.trace.includes(pattern))) return pattern;
  }
}

function contexts(t,alphabet) {
  const masks=new Int32Array(7);
  let bits=0;
  for (let i=0;i<t.length;i++) {
    bits=(bits<<1) | Number(t[i]===alphabet[1]);
    if (i>=4) masks[0]|=1<<(bits&31);
    if (i>=5) masks[1+((bits>>5)&1)]|=1<<(bits&31);
    if (i>=6) masks[3+((bits>>5)&3)]|=1<<(bits&31);
  }
  return masks;
}
function ones(n) {
  n-=(n>>>1)&0x55555555;
  n=(n&0x33333333)+((n>>>2)&0x33333333);
  return (((n+(n>>>4))&0x0f0f0f0f)*0x01010101)>>>24;
}
let poolAlphabet,pool;
function survey(alphabet,seen,covered) {
  if (poolAlphabet!==alphabet) {
    poolAlphabet=alphabet;
    pool=Array.from({length:1024},(_,i)=>{
      const trace=i.toString(2).padStart(10,'0').replace(/[01]/g,b=>alphabet[b]);
      return {trace,masks:contexts(trace,alphabet)};
    });
  }
  // Maximize distinct unseen 5-, then 6-, then 7-symbol windows.
  // At most six fresh windows per width. Alphabet order resolves ties.
  let best=null,score=-1;
  for (const {trace,masks} of pool) {
    const five=ones(masks[0]&~covered[0]);
    const six=ones(masks[1]&~covered[1])+ones(masks[2]&~covered[2]);
    let value=64*five+8*six;
    for (let k=3;k<7;k++) value+=ones(masks[k]&~covered[k]);
    if (value>score && !seen.has(trace)) {
      best=trace;
      score=value;
    }
  }
  return best;
}

// Only one run is kept in memory by a caller of this iterator. The public
// CLI and MCP requests always replay their own full plan from scratch.
export function* expansionSteps(plan,excluded=[]) {
  validateExpansion(plan,excluded);
  const {alphabet,records}=plan;
  const known=new Map([['',0]]),seen=new Set(excluded);
  const covered=new Int32Array(7),history=[];
  const accept=(trace,value)=>{
    known.set(trace,value);
    const masks=contexts(trace,alphabet);
    for (let k=0;k<7;k++) covered[k]|=masks[k];
  };
  const hidden=hiddenPattern(alphabet,records,excluded);
  let conflict=null,retests=0;
  for (const [i,{trace,value}] of records.entries()) {
    if (known.has(trace) && known.get(trace)!==value) {
      conflict=[records.findIndex(r=>r.trace===trace)+1,i+1];
      break;
    }
    seen.add(trace);
    accept(trace,value);
  }

  for (;;) {
    const {terms,derivations}=conflict?{terms:[],derivations:[]}:derive(known);
    const predict=t=>predictExpansion(terms,t);
    const coverage={five:ones(covered[0]),six:ones(covered[1])+ones(covered[2])};
    const misses=conflict?[]:[...known].filter(([t,y])=>predict(t)!==y)
      .map(([t])=>t).sort((a,b)=>a.length-b.length);
    let focus=misses[0]??null,next=null,blocked=[],status;
    if (conflict) status='same-trace-conflict';
    else if (history.length===64) status=!focus && retests>=2?'survived':'exhausted';
    else if (focus) {
      // Seek the shortest discrepancy first. Shorten by two if possible.
      // If a control blocks that path, a different discrepancy may
      // still isolate a shared missing term.
      for (const word of misses) {
        const [left,right,middle]=trims(word);
        const missing=[...new Set([middle,left,right])].filter(t=>!known.has(t));
        const unavailable=missing.filter(t=>seen.has(t) || t.length>10);
        if (word===focus) blocked=unavailable;
        const trace=missing.find(t=>!unavailable.includes(t));
        if (!trace) continue;
        focus=word;
        blocked=unavailable;
        next={trace,purpose:'isolate',prediction:predict(trace)};
        break;
      }
      status=next?'open':'blocked';
    } else {
      const trace=survey(alphabet,seen,covered);
      const purpose=coverage.five<32?'survey':'retest';
      next={trace,purpose,prediction:predict(trace)};
      status=retests>=2?'survived':'pending';
    }
    const boundary=conflict || focus?null:{pattern:hidden,prediction:predict(hidden),rival:predict(hidden)+1};
    const report={phase:'expansion',status,terms,derivations,focus,conflict,blocked,coverage,
      boundary,retests,history:history.map(h=>({...h})),next:next && {...next}};
    // A duplicate, skipped or out-of-order measurement cannot be replayed.
    const event=yield report;
    if (!next || !exactKeys(event,['trace','control','value']) || event.trace!==next.trace ||
        !['pass','fail','unknown'].includes(event.control) ||
        !(exactValue(event.value) || (event.control!=='pass' && event.value===null)))
      throw Error('Expansion event '+(history.length+1)+' needs the next fresh trace, a control and a reading');
    const {trace,control,value}=event,used=control==='pass';
    seen.add(trace);
    if (used) {
      accept(trace,value);
      retests=next.purpose==='retest' && value===next.prediction ? retests+1 : 0;
    }
    history.push({...next,control,value,used});
  }
}

export function expandMeasurement(plan,excluded=[]) {
  const steps=expansionSteps(plan,excluded);
  let report=steps.next().value;
  for (const event of plan.events) report=steps.next(event).value;
  return report;
}
