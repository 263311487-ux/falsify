// Controlled replay of old failures plus a longer-window challenge. See revision.md.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { designMeasurement } from '../../bin/measure.mjs';
import { reviseMeasurement } from '../../bin/revise.mjs';
import { initial, probes, validation, inside, stress, longer, lock, score } from './measure-core.mjs';

const check=process.argv.includes('--check');
const plan=readFileSync(new URL('./revision.md',import.meta.url),'utf8').replace(/\r\n/g,'\n').split('## Results')[0];
assert.equal(createHash('sha256').update(plan).digest('hex'),
  '9f40a402fd0491883f92634675534620b78cba75f86a587fa48a09e93b7ddf18');

const words=n=>n ? words(n-1).flatMap(s=>[s+'A',s+'B']) : [''];
const signed=patterns=>patterns.flatMap(s=>['+'+s,'-'+s]);
const small=signed([...words(1),...words(2)]);
const quintuples=signed(words(5)).flatMap(p=>['',...small].map(q=>p+q));
const pair=['AAABBABB','AABAABBB'];
const checks=['AAAABABBB','BBBBABAAA'];
const grid=words(10);
const budget=6;
const populations={family:inside,triples:stress,quadruples:longer,quintuples};

// Independent oracle. Advance one character after a match, even for a five-symbol term.
const parsed=new Map();
function read(rule,trace) {
  if (!parsed.has(rule)) {
    const parts=rule.match(/[+-][AB]{1,5}/g);
    assert.equal(parts.join(''),rule);
    parsed.set(rule,parts.map(p=>({pattern:p.slice(1),sign:p[0]==='+'?1:-1})));
  }
  let value=0;
  for (const {pattern,sign} of parsed.get(rule))
    for (let i=trace.indexOf(pattern);i>=0;i=trace.indexOf(pattern,i+1)) value+=sign;
  return value;
}

const patterns=[1,2,3,4].flatMap(words);
const expressions=new Set([...inside,...signed(patterns)]);
for (const [i,p] of patterns.entries())
  for (const a of signed([p]))
    for (const b of signed(patterns.slice(i+1))) expressions.add(a+b);
const family=[...expressions];
assert.equal(family.length,1960);

// Refine a partition of predictions without consulting any subject or scoring trace.
function partition(groups,trace) {
  const counts=new Map();
  let largest=0,squares=0;
  const ids=family.map((rule,i)=>{
    const key=groups[i]+','+read(rule,trace);
    if (!counts.has(key)) counts.set(key,{id:counts.size,n:0});
    const group=counts.get(key);
    group.n++;
    largest=Math.max(largest,group.n);
    squares+=2*group.n-1;
    return group.id;
  });
  return {ids,largest,squares};
}

function selectFixed() {
  const traces=[],covered=new Set();
  const quads=words(4),pool=words(8).filter(w=>!pair.includes(w));
  let groups=family.map(()=>0);
  for (const t of [...initial,validation]) groups=partition(groups,t).ids;
  for (let i=0;i<budget;i++) {
    let best;
    for (const trace of pool) {
      if (traces.includes(trace)) continue;
      const fresh=quads.filter(w=>!covered.has(w) && trace.includes(w));
      if (best && fresh.length<best.fresh.length) continue;
      const {ids,squares,largest}=partition(groups,trace);
      if (!best || fresh.length>best.fresh.length || squares<best.squares ||
          (squares===best.squares && largest<best.largest))
        best={trace,fresh,ids,squares,largest};
    }
    traces.push(best.trace);
    for (const w of best.fresh) covered.add(w);
    groups=best.ids;
  }
  assert.equal(covered.size,16);
  return traces;
}
const fixed=selectFixed();

// measure-core.lock only accepts generators up to length four. For quintuples,
// replay the same three steps with the wider oracle. Keep fallback reads as records.
function lockFive(target) {
  const records=initial.map(trace=>({trace,value:read(target,trace)}));
  const input={version:1,alphabet:'AB',records,events:[]};
  const readings=[];
  let fallback=0;
  for (let i=0;i<3;i++) {
    let trace=designMeasurement(input).next?.trace;
    if (!trace) {
      fallback++;
      trace=probes.find(t=>!readings.some(r=>r.trace===t));
    }
    assert.ok(probes.includes(trace) && !readings.some(r=>r.trace===trace));
    const row={trace,value:read(target,trace)};
    readings.push(row);
    if (!fallback) input.events.push({...row,control:'pass'});
    else {
      input.records=records.concat(readings);
      input.events=[];
    }
  }
  const fit=designMeasurement(input);
  const rule=fit.count===1 ? fit.candidates[0] : null;
  const prediction=rule ? read(rule,validation) : null;
  const actual=read(target,validation);
  const reason=!fit.count?'no-fit':!rule?'tie':prediction!==actual?'validation':undefined;
  return {readings,fallback,rule,prediction,actual,reason};
}

function previous(target,isFive) {
  const base=isFive ? lockFive(target) : lock(target,null);
  if (check && !isFive) assert.deepEqual(lockFive(target),{reason:undefined,...base});
  const records=initial.map(trace=>({trace,value:read(target,trace)}))
    .concat(base.readings,{trace:validation,value:base.actual});
  for (const {trace,value} of records) assert.equal(read(target,trace),value);
  let reason=base.reason;
  const predictions=[];
  if (!reason) {
    for (const trace of pair) {
      const value=read(target,trace),forecast=read(base.rule,trace);
      records.push({trace,value});
      predictions.push(forecast);
      if (forecast!==value) reason='pair';
    }
  }
  assert.ok(records.every(r=>r.trace.length<=8));
  return {records,base,predictions,reason};
}

const fits=new Map();
function fit(records) {
  const key=JSON.stringify(records);
  if (!fits.has(key)) {
    const {count,rule,next}=reviseMeasurement({version:1,alphabet:'AB',records,events:[]});
    assert.equal(!!rule,count===1);
    if (rule) assert.ok(expressions.has(rule) && records.every(r=>read(rule,r.trace)===r.value));
    fits.set(key,{count,rule,next:next && {trace:next.trace,purpose:next.purpose}});
  }
  return fits.get(key);
}

function revise(target,history,schedule) {
  const records=history.slice(),probes=[];
  let state=fit(records);
  while (state.count && probes.length<budget) {
    const {count,rule,next}=state;
    if (!schedule && !next) break;
    const trace=schedule ? schedule[probes.length] : next.trace;
    assert.ok(/^[AB]{1,8}$/.test(trace) && !records.some(r=>r.trace===trace));
    const value=read(target,trace);
    probes.push({trace,value,count,rule,purpose:schedule?'fixed':next.purpose});
    records.push({trace,value});
    state=fit(records);
    assert.ok(state.count<=count);
  }
  const {count,rule}=state;
  if (check) {
    // Confirm the number of fits independently before either validation label is read.
    const exact=family.filter(f=>records.every(r=>read(f,r.trace)===r.value));
    assert.equal(exact.length,count);
    if (rule) assert.equal(exact[0],rule);
  }
  const trial=rule ? checks.map(trace=>({trace,forecast:read(rule,trace)})) : [];
  for (const row of trial) row.value=read(target,row.trace);
  const reason=!count?'no-fit':!rule?'tie':trial.some(r=>r.value!==r.forecast)?'validation':undefined;
  return {probes,count,rule,trial,reason};
}

function evaluate(target,decision) {
  const {rule,reason}=decision;
  if (reason) return {...decision,outcome:'defer'};
  assert.ok(rule);
  for (const trace of grid) {
    const forecast=read(rule,trace),value=read(target,trace);
    if (forecast!==value) return {...decision,outcome:'wrong',witness:{trace,forecast,value}};
  }
  return {...decision,outcome:'correct'};
}

function run(target,group) {
  const history=previous(target,group==='quintuples');
  const {records,base,reason}=history;
  const unchanged={rule:base.rule,reason};
  const batch=revise(target,records,fixed);
  const adaptive=revise(target,records,null);
  const oldMiss=group==='quadruples' && !reason && score(target,base).outcome==='wrong';
  return {target,history,oldMiss,unchanged:evaluate(target,unchanged),
    fixed:evaluate(target,batch),adaptive:evaluate(target,adaptive)};
}

function summarize(rows) {
  const totals={},paired={};
  for (const arm of ['unchanged','fixed','adaptive']) {
    const counts={correct:0,wrong:0,defer:0,discovery:0,validation:0};
    for (const row of rows) {
      const trial=row[arm];
      counts[trial.outcome]++;
      counts.discovery+=trial.probes?.length??0;
      counts.validation+=trial.trial?.length??0;
    }
    totals[arm]=counts;
  }
  for (const row of rows) {
    const key=row.fixed.outcome+'->'+row.adaptive.outcome;
    paired[key]=(paired[key]??0)+1;
  }
  const {adaptive,fixed:batch}=totals;
  const improved=adaptive.correct>batch.correct && adaptive.wrong<=batch.wrong;
  return {subjects:rows.length,totals,paired,improved};
}

assert.deepEqual(Object.values(populations).map(a=>new Set(a).size),[232,208,416,832]);
assert.equal(read('+AAAAA-B','AAAAAAB'),1);
assert.ok(checks.every(t=>t.length===9) && new Set(checks).size===2);
assert.ok(grid.every(t=>t.length===10) && new Set(grid).size===1024);
const cases={},summary={fixed,checks,gridSize:grid.length};
for (const [group,targets] of Object.entries(populations)) {
  cases[group]=targets.map(target=>run(target,group));
  summary[group]=summarize(cases[group]);
}
const oldMisses=cases.quadruples.filter(r=>r.oldMiss);
assert.equal(oldMisses.length,144);
summary.oldMisses=summarize(oldMisses);

if (check) {
  assert.deepEqual(fixed,['AAAABBBB','AABABAAA','BBBABBAA','AAAABAAB','BBBBAAAA','AABABBBA']);
  // Ordered target IDs from the matched-pair failures in blind-pairs.mjs --json.
  assert.equal(createHash('sha256').update(oldMisses.map(r=>r.target).join(',')).digest('hex'),
    '4ce2ad2ad89c85b334818ceefcc89555a385839f9ca8299e1cc61a975f88bccb');
  for (const [group,expected,improved] of [
    ['family',[[232,0,0],[232,0,0],[232,0,0]],false],
    ['triples',[[0,0,208],[198,0,10],[208,0,0]],true],
    ['quadruples',[[0,144,272],[396,0,20],[416,0,0]],true],
    ['oldMisses',[[0,144,0],[144,0,0],[144,0,0]],false],
    ['quintuples',[[0,528,304],[0,224,608],[0,78,754]],false]
  ]) {
    const {totals}=summary[group];
    assert.deepEqual(['unchanged','fixed','adaptive'].map(arm=>{
      const {correct,wrong,defer}=totals[arm];
      return [correct,wrong,defer];
    }),expected);
    assert.equal(summary[group].improved,improved);
  }
  assert.deepEqual(summary.quintuples.paired,{
    'defer->wrong':52,'wrong->defer':198,'defer->defer':556,'wrong->wrong':26
  });
  const failure=cases.quintuples.find(r=>r.target==='+AAAAA');
  assert.equal(failure.fixed.outcome,'defer');
  assert.equal(failure.adaptive.rule,'+AABB');
  assert.deepEqual(failure.adaptive.witness,{trace:'AAAAAAAAAA',forecast:0,value:6});
  const repaired=oldMisses.find(r=>r.target==='+AAAA+A');
  assert.equal(repaired.adaptive.rule,'+A+AAAA');
  assert.deepEqual(repaired.unchanged.witness,{trace:'AAAAAAAAAA',forecast:10,value:17});
  console.log('PASS revision replay on 1,688 generators including 144 previous errors');
} else console.log(JSON.stringify(process.argv.includes('--json') ? {summary,cases} : summary,null,2));
