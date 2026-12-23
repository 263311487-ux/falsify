// Exact, finite search over event counts. No user-supplied expressions run.
// A trace is a sequence, not a set. Count overlapping adjacent pairs.
function keys(row, names) {
  return row !== null && typeof row === 'object' && !Array.isArray(row) &&
    Object.keys(row).length === names.length && names.every(k => Object.prototype.hasOwnProperty.call(row,k));
}

function validate(plan) {
  const required=['version','alphabet','records','events'];
  if ((!keys(plan,required) && !keys(plan,[...required,'challenge'])) || plan.version!==1)
    throw Error('Expected version 1, alphabet, records and events');
  const {alphabet,records,events}=plan;
  const audit=Object.prototype.hasOwnProperty.call(plan,'challenge');
  if (audit && (!Array.isArray(plan.challenge) || plan.challenge.length>2))
    throw Error('Use zero to two readings for the optional challenge');
  if (typeof alphabet!=='string' || !/^[A-Z]{2,4}$/.test(alphabet) || new Set(alphabet).size!==alphabet.length)
    throw Error('Supply 2–4 distinct uppercase ASCII symbols');
  if (!Array.isArray(records) || records.length<2 || records.length>32 || !Array.isArray(events) || events.length>12)
    throw Error('Expected 2–32 original records and at most 12 events');
  const exact=n=>Number.isInteger(n) && Math.abs(n)<=1e9;
  const trace=s=>typeof s==='string' && s.length>=1 && s.length<=16 && [...s].every(c=>alphabet.includes(c));
  const counts=a=>Array.isArray(a) && a.length===alphabet.length && [...a].every(n=>exact(n) && n>=0) &&
    a.reduce((x,y)=>x+y,0)>=1 && a.reduce((x,y)=>x+y,0)<=16;
  const raw=keys(records[0],['trace','value']);
  const field=raw?'trace':'counts';
  for (const r of records) {
    if (!keys(r,[field,'value']) || !exact(r.value) || !(raw?trace(r.trace):counts(r.counts)))
      throw Error('Use exact integer outputs and either all traces or all aligned counts, length 1–16');
  }
  if (!raw && (events.length || audit)) throw Error('Obtain traces before proposing experiments');
  for (const e of events.concat(audit?plan.challenge:[])) {
    if (!keys(e,['trace','control','value']) || !trace(e.trace) || !['pass','fail','unknown'].includes(e.control) ||
        !(exact(e.value) || (e.control!=='pass' && e.value===null)))
      throw Error('Each event needs a trace, control and exact integer reading or null on failed or unknown control');
  }
  return raw;
}

function collision(rows,key) {
  const first=new Map();
  for (const [i,row] of rows.entries()) {
    const k=key(row);
    if (!first.has(k)) first.set(k,i);
    else if (rows[first.get(k)].value!==row.value) return [first.get(k)+1,i+1];
  }
  return null;
}

function words(symbols,depth) {
  let level=[''];
  const result=[];
  for (let i=0;i<depth;i++) {
    level=level.flatMap(prefix=>symbols.map(s=>prefix+s));
    result.push(...level);
  }
  return result;
}

function counter(patterns) {
  const index=new Map(patterns.map((p,i)=>[p,i]));
  return trace=>{
    const counts=patterns.map(()=>0);
    for (let i=0;i<trace.length;i++) {
      counts[index.get(trace[i])]++;
      if (i) counts[index.get(trace.slice(i-1,i+1))]++;
    }
    return counts;
  };
}

// Signed, one-based indices. Each pattern occurs at most once in a rule.
function predict(rule,counts) {
  let value=0;
  for (const term of rule) value+=term>0 ? counts[term-1] : -counts[-term-1];
  return value;
}

function fit(patterns,examples) {
  const fits=[];
  function extend(prefix,start) {
    if (prefix.length && examples.every(r=>predict(prefix,r.counts)===r.value)) fits.push(prefix);
    if (prefix.length===3) return;
    for (let i=start;i<=patterns.length;i++) {
      extend([...prefix,i],i+1);
      extend([...prefix,-i],i+1);
    }
  }
  extend([],1);
  return fits.sort((a,b)=>a.length-b.length);
}

function groups(rules,counts) {
  const sizes=new Map();
  for (const rule of rules) {
    const value=predict(rule,counts);
    sizes.set(value,(sizes.get(value)??0)+1);
  }
  return sizes;
}

// Among equally short fits, minimize the largest group that could remain.
// If only one leads, use the broader family to challenge the lone favorite.
function choose(leaders,fits,pool,seen,name) {
  const rivals=leaders.length===1 ? fits : leaders;
  let best=null;
  for (const trial of pool) {
    if (seen.has(trial.trace)) continue;
    const score=Math.max(...groups(rivals,trial.counts).values());
    if (!best || score<best.score) best={...trial,score};
    if (score===1) break;
  }
  if (!best || (leaders.length>1 && best.score===leaders.length)) return null;
  const {trace,counts}=best;
  const sizes=groups(leaders,counts);
  return {
    trace,purpose:leaders.length>1?'distinguish':'retest',
    worst:Math.max(...sizes.values()),allWorst:Math.max(...groups(fits,counts).values()),
    predictions:[...sizes].sort(([a],[b])=>a-b).map(([value,count])=>({
      value,count,example:name(leaders.find(rule=>predict(rule,counts)===value))
    }))
  };
}

// Hold every input to the search fixed while varying a feature it cannot
// see. Search binary subalphabets so the cost stays bounded with 4 symbols.
function blindPair(alphabet,seen,count) {
  let best=null;
  for (let i=0;i<alphabet.length;i++) for (let j=i+1;j<alphabet.length;j++) {
    const symbols=[alphabet[i],alphabet[j]];
    const triples=words(symbols,3).filter(s=>s.length===3);
    const groups=new Map();
    for (const t of words(symbols,8)) {
      if (t.length!==8 || seen.has(t)) continue;
      const reading=count(t);
      const key=reading.join(',');
      const raw=new Map(triples.map(s=>[s,0]));
      for (let k=0;k<t.length-2;k++) {
        const triple=t.slice(k,k+3);
        raw.set(triple,raw.get(triple)+1);
      }
      if (!groups.has(key)) groups.set(key,[]);
      const group=groups.get(key);
      for (const other of group) {
        const changed=triples.filter(s=>other.raw.get(s)!==raw.get(s));
        if (!changed.length || (best && best.changed.length>=changed.length)) continue;
        best={traces:[other.trace,t],changed,reading};
        if (changed.length===8) return best;
      }
      group.push({trace:t,raw});
    }
  }
  return best;
}

function challengeReport(report,plan,seen,count,rule) {
  if (!rule) throw Error('Choose a unique shortest rule before the optional challenge');
  const pair=blindPair(plan.alphabet,seen,count);
  if (!pair) throw Error('No fresh matched pair available');
  const {traces,changed,reading}=pair;
  const prediction=predict(rule,reading);
  const observations=plan.challenge.map((event,i)=>{
    if (traces[i]!==event.trace) throw Error('Use the two proposed challenge traces in order');
    return {...event,used:event.control==='pass'};
  });
  const used=observations.filter(o=>o.used);
  const refuted=used.some(o=>o.value!==prediction);
  // A single mismatch can defeat the leader. Only unequal trusted readings
  // on both traces can defeat every function of the shared features.
  const split=used.length===2 && used[0].value!==used[1].value;
  const pending=observations.length<2;
  const status=split?'family-refuted':refuted?'rule-refuted':pending?'challenge-pending':
    used.length<2?'inconclusive':'challenge-matched';
  const challenge={traces,changed,prediction,observations,split,
    nextTrace:pending?traces[observations.length]:null};
  return {status,challenge,prior:report,next:null};
}

export function designMeasurement(plan) {
  const raw=validate(plan);
  const {alphabet,records,events}=plan;
  const patterns=words([...alphabet],2);
  const count=counter(patterns);
  const witness=collision(records,r=>(raw?count(r.trace).slice(0,alphabet.length):r.counts).join(','));
  const history=[];
  const base={witness,history,terms:null,count:0,total:0,candidates:[],next:null,retests:0};
  if (!raw) return {...base,status:'need-traces'};
  const conflict=collision(records,r=>r.trace);
  if (conflict) {
    if (events.length || plan.challenge) throw Error('No probe is available on contradictory traces');
    return {...base,status:'same-trace-conflict',conflict};
  }

  const seen=new Set(records.map(r=>r.trace));
  const pool=words([...alphabet],4).map(trace=>({trace,counts:count(trace)}));
  const name=rule=>rule.map(t=>(t>0?'+':'-')+patterns[Math.abs(t)-1]).join('');
  let fits=fit(patterns,records.map(r=>({counts:count(r.trace),value:r.value})));
  let retests=0;
  for (let i=0;i<=events.length;i++) {
    const terms=fits[0]?.length??null;
    const leaders=fits.filter(rule=>rule.length===terms);
    const next=fits.length && i<12 ? choose(leaders,fits,pool,seen,name) : null;
    if (i===events.length) {
      let status;
      if (!fits.length) status='out-of-family';
      else if (!next) status=i===12 || pool.every(t=>seen.has(t.trace))
        ? 'exhausted' : 'indistinguishable';
      else if (leaders.length>1) status='open';
      else status=retests?'survived':'pending';
      const report={...base,status,terms,count:leaders.length,total:fits.length,retests,
        candidates:leaders.slice(0,12).map(name),next};
      if (!plan.challenge) return report;
      return challengeReport(report,plan,seen,count,leaders.length===1 ? leaders[0] : null);
    }
    const event=events[i];
    if (!next || event.trace!==next.trace) throw Error('Event '+(i+1)+' must match the recommended fresh trace');
    seen.add(event.trace);
    const used=event.control==='pass';
    const matched=next.predictions.find(p=>p.value===event.value)?.count??0;
    const revised=used && matched===0;
    if (used) {
      const counts=count(event.trace);
      fits=fits.filter(rule=>predict(rule,counts)===event.value);
      // A probe that selected a new leader is development evidence for it.
      retests=leaders.length===1 && matched ? retests+1 : 0;
    }
    history.push({...next,terms,count:leaders.length,control:event.control,value:event.value,
      used,eliminated:used?leaders.length-matched:0,revised,remaining:fits.length});
  }
}
