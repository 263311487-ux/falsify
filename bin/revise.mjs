// Count overlapping windows on a two-symbol alphabet. Internally, A/B are
// the left/right branches of a binary tree. A node's breadth-first index
// (root excluded) represents its word, in shortlex order. Signs encode +/-.
import { designMeasurement } from './measure.mjs';

function revisionSpace() {
  const patterns=[''];
  for (let i=0;i<255;i++) patterns.push(patterns[i]+'A',patterns[i]+'B');
  const rules=[];
  function extend(terms,first) {
    if (terms.length) rules.push(terms);
    // All one/two-term rules up to width four, plus the original triples.
    const last=terms.length<2 ? 30 : terms.length===2 ? 6 : 0;
    for (let i=first;i<=last;i++) {
      extend([...terms,i],i+1);
      extend([...terms,-i],i+1);
    }
  }
  extend([],1);
  rules.sort((a,b)=>a.length-b.length);
  const old=rules.map(terms=>terms.every(n=>Math.abs(n)<=6));
  const pool=patterns.slice(1).map(word=>revisionRow(word,'AB',rules));
  return {patterns,rules,old,pool};
}

function revisionRow(trace,alphabet,rules) {
  const counts=new Uint8Array(31);
  let context=0;
  for (let i=0;i<trace.length;i++) {
    let index=0;
    for (let j=i;j<trace.length && j<i+5;j++) {
      index=index*2+(trace[j]===alphabet[0]?1:2);
      if (j-i===4) context|=1<<(index-31);
      else counts[index]++;
    }
  }
  const values=Int8Array.from(rules,terms=>{
    let y=0;
    for (const k of terms) y+=k>0 ? counts[k] : -counts[-k];
    return y;
  });
  return {counts,context,values};
}

let cachedSpace;
const revisionShape=(r,fields)=>r!==null && typeof r==='object' && !Array.isArray(r) &&
  Object.keys(r).length===fields.length && fields.every(key=>Object.prototype.hasOwnProperty.call(r,key));
function validateRevision(plan,excluded) {
  if (!revisionShape(plan,['version','alphabet','records','events']) || plan.version!==1)
    throw Error('Supply revision version 1, alphabet, records and events');
  const {alphabet,records,events}=plan;
  if (typeof alphabet!=='string' || !/^[A-Z]{2}$/.test(alphabet) || alphabet[0]===alphabet[1])
    throw Error('This revision search requires two distinct uppercase symbols');
  const trace=t=>typeof t==='string' && t.length>=1 && t.length<=16 && [...t].every(s=>alphabet.includes(s));
  const exact=n=>Number.isInteger(n) && Math.abs(n)<=1e9;
  if (!Array.isArray(records) || records.length<2 || records.length>46 ||
      !Array.isArray(events) || events.length>12 || !Array.isArray(excluded) || excluded.length>14)
    throw Error('Use 2–46 records and at most 12 revision events');
  for (const t of excluded) if (!trace(t)) throw Error('Invalid excluded trace');
  for (const row of records)
    if (!revisionShape(row,['trace','value']) || !trace(row.trace) || !exact(row.value))
      throw Error('Ordered traces and exact integers are required for revision');
  for (const e of events)
    if (!revisionShape(e,['trace','value','control']) || !trace(e.trace) || !['pass','fail','unknown'].includes(e.control) ||
        !(exact(e.value) || e.control!=='pass' && e.value===null))
      throw Error('Check the revision reading and control');
}

// Also evaluate the explicit outside rival (up to one extra width-five
// term). This helper never admits that rival into the searched family.
export function forecastRule(rule,trace) {
  if (typeof rule!=='string' || !/^(?:[+-][A-Z]{1,4}){1,3}(?:[+-][A-Z]{5})?$/.test(rule) ||
      typeof trace!=='string' || !/^[A-Z]{1,16}$/.test(trace)) throw Error('Invalid rule or trace');
  let value=0;
  for (const token of rule.match(/[+-][A-Z]{1,5}/g))
    for (let i=0;i<trace.length;i++)
      if (trace.startsWith(token.slice(1),i)) value+=token[0]==='+'?1:-1;
  return value;
}

function bitCount(bits) {
  let n=0;
  while (bits) { bits&=bits-1; n++; }
  return n;
}

function revisionProbe(fits,seen,covered,space,decode,name) {
  const {rules,pool,patterns}=space;
  const unique=fits.length===1;
  const sizes=new Uint16Array(33);
  let best=null;
  for (let i=0;i<pool.length;i++) {
    const word=patterns[i+1];
    if (seen.has(word)) continue;
    const row=pool[i];
    if (unique) {
      // A new context can reveal a missing interaction even when all
      // in-family rules already agree. Prefer exercising active terms.
      const fresh=bitCount(row.context & ~covered);
      let active=0;
      for (const k of rules[fits[0]]) active+=row.counts[Math.abs(k)];
      if (!best || fresh>best.fresh || (fresh===best.fresh && active>best.active))
        best={word,row,worst:1,fresh,active};
    } else {
      sizes.fill(0);
      let worst=0,squares=0;
      for (const id of fits) {
        const n=++sizes[16+row.values[id]];
        squares+=2*n-1;
        if (n>worst) worst=n;
        if (best && worst>best.worst) break;
      }
      if (!best || worst<best.worst || (worst===best.worst && squares<best.squares))
        best={word,row,worst,squares};
      if (worst===1) break;
    }
  }
  if (!best || !unique && best.worst===fits.length) return null;
  const buckets=new Map();
  for (const id of fits) {
    const value=best.row.values[id];
    if (!buckets.has(value)) buckets.set(value,{value,count:0,example:name(id)});
    buckets.get(value).count++;
  }
  // Exhibit an outside rival with exactly the same predictions on every
  // accepted row. The proposed probe, not the history, separates the two.
  const objective=unique?{newContexts:best.fresh,active:best.active,boundary:null}:{squares:best.squares};
  if (unique && best.fresh) {
    const pattern=patterns.slice(31,63).find((_,k)=>best.row.context & ~covered & (1<<k));
    let extra=0;
    for (let i=0;i<best.word.length;i++) if (best.word.startsWith(pattern,i)) extra++;
    const added=decode(pattern);
    objective.boundary={added,rival:name(fits[0])+'+'+added,prediction:best.row.values[fits[0]]+extra};
  }
  const next={trace:decode(best.word),purpose:unique?'retest':'distinguish',worst:best.worst,
    predictions:[...buckets.values()].sort((a,b)=>a.value-b.value),...objective};
  return {next,row:best.row,word:best.word};
}

export function reviseMeasurement(plan,excluded=[]) {
  validateRevision(plan,excluded);
  const {alphabet,records,events}=plan;
  const space=cachedSpace??=revisionSpace();
  const {patterns,rules,old}=space;
  const encode=t=>t.replace(/[A-Z]/g,s=>s===alphabet[0]?'A':'B');
  const decode=t=>t.replace(/[AB]/g,s=>alphabet[s==='A'?0:1]);
  const name=id=>rules[id].map(k=>(k>0?'+':'-')+decode(patterns[Math.abs(k)])).join('');
  const seen=new Set(excluded.map(encode));
  const history=[];
  let fits=rules.map((_,id)=>id),covered=0,retests=0,conflict=null;
  const prior=new Map();
  for (const [i,{trace,value}] of records.entries()) {
    const t=encode(trace);
    if (!prior.has(t)) prior.set(t,{i,value});
    else if (prior.get(t).value!==value) conflict??=[prior.get(t).i+1,i+1];
    seen.add(t);
    const idx=t.length<=8 ? patterns.indexOf(t)-1 : -1;
    const row=idx>=0 ? space.pool[idx] : revisionRow(trace,alphabet,rules);
    covered|=row.context;
    fits=fits.filter(id=>row.values[id]===value);
  }

  for (let i=0;i<=events.length;i++) {
    const probe=(fits.length && i<12) ? revisionProbe(fits,seen,covered,space,decode,name) : null;
    if (i===events.length) {
      let status;
      if (conflict) status='same-trace-conflict';
      else if (!fits.length) status='out-of-family';
      else if (!probe) status=i===12?'exhausted':'indistinguishable';
      else if (fits.length>1) status='open';
      else status=retests>=2?'survived':'pending';
      return {status,conflict,count:fits.length,originalFits:fits.filter(id=>old[id]).length,
        candidates:fits.slice(0,12).map(name),rule:fits.length===1?name(fits[0]):null,
        retests,history,next:probe?.next??null};
    }
    const event=events[i];
    if (!probe || event.trace!==probe.next.trace)
      throw Error('Revision event '+(i+1)+' must match the next fresh trace');
    const {next,row,word}=probe;
    seen.add(word);
    const count=fits.length;
    const used=event.control==='pass';
    if (used) {
      covered|=row.context;
      fits=fits.filter(id=>row.values[id]===event.value);
      retests=count===1 && fits.length ? retests+1 : 0;
    }
    history.push({...next,count,used,control:event.control,value:event.value,
      eliminated:count-fits.length,remaining:fits.length});
  }
}

// Preserve the entire previous replay as history. Earlier failed or unknown
// readings contribute no labels and cannot reappear as fresh tests.
export function reopenMeasurement(input) {
  if (!input || !Array.isArray(input.revision)) throw Error('Supply revision as an event array');
  const {revision,...plan}=input;
  const prior=designMeasurement(plan);
  if (prior.status==='need-traces' || (prior.challenge && prior.challenge.nextTrace))
    throw Error('Obtain ordered records and complete any matched pair before revision');
  const records=[...plan.records],excluded=[];
  for (const {trace,control,value} of [...plan.events,...(plan.challenge??[])]) {
    if (control==='pass') records.push({trace,value});
    else excluded.push(trace);
  }
  const result=reviseMeasurement({version:1,alphabet:plan.alphabet,records,events:revision},excluded);
  return {phase:'revision',prior,development:records.length,excluded:excluded.length,...result};
}
