// The same fresh inputs go to both arms. See expansion.md for the locked plan.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expandMeasurement, expansionSteps } from '../../bin/expand.mjs';
import { inside } from './measure-core.mjs';

const hash=data=>createHash('sha256').update(data).digest('hex');
const plan=readFileSync(new URL('./expansion.md',import.meta.url),'utf8')
  .replace(/\r\n/g,'\n').split('## Results')[0];
assert.equal(hash(plan),'cfe1c973f6c732733f388256b5af9e9a85d19e9e114aef5597524898109ef9f8');
const budget=24;
const words=n=>n ? words(n-1).flatMap(s=>[s+'A',s+'B']) : [''];
const grid=words(11);
assert.equal(new Set(grid).size,2048);

function parse(id) {
  const tokens=id.match(/[+-][AB]+/g);
  assert.equal(tokens.join(''),id);
  return tokens.map(t=>({pattern:t.slice(1),weight:t[0]==='+'?1:-1}));
}

// Score by a one-position advance after every match, including overlaps.
function predict(terms,trace) {
  let y=0;
  for (const {pattern,weight} of terms)
    for (let i=trace.indexOf(pattern);i>=0;i=trace.indexOf(pattern,i+1)) y+=weight;
  return y;
}

// Generate the comparison catalog independently of the expansion algorithm.
const signed=p=>['+'+p,'-'+p];
const patterns=[1,2,3,4,5].flatMap(words);
const ids=new Set([...inside,...patterns.flatMap(signed)]);
for (const [i,p] of patterns.entries())
  for (const a of signed(p))
    for (const b of patterns.slice(i+1).flatMap(signed)) ids.add(a+b);
const catalog=[...ids].map(id=>({id,terms:parse(id)}));
assert.equal(catalog.length,7848);
function enumerate(records,probes) {
  let fits=catalog.filter(rule=>records.every(r=>predict(rule.terms,r.trace)===r.value));
  let retests=0;
  for (const p of probes) {
    const sole=fits.length===1;
    fits=fits.filter(rule=>predict(rule.terms,p.trace)===p.value);
    retests=sole && fits.length===1 ? retests+1 : 0;
  }
  const rule=fits.length===1 ? fits[0].id : null;
  return {count:fits.length,rule,retests};
}

function score(read,terms) {
  if (!terms) return {outcome:'defer'};
  let witness=null,misses=0;
  for (const trace of grid) {
    const forecast=predict(terms,trace),value=read(trace);
    if (forecast!==value) {
      witness??={trace,forecast,value};
      misses++;
    }
  }
  return {outcome:misses?'wrong':'correct',misses,witness};
}

function collect(records,read) {
  const events=[],probes=[];
  const seen=new Set(records.map(r=>r.trace));
  assert.equal(seen.size,records.length);
  const plan={version:1,alphabet:'AB',records,events};
  const steps=expansionSteps({...plan,events:[]});
  let report=steps.next().value;
  let withdrawals=0;
  for (let i=0;i<budget && report.next;i++) {
    const {trace,purpose,prediction}=report.next;
    assert.ok(/^[AB]{1,10}$/.test(trace) && !seen.has(trace));
    seen.add(trace);
    const value=read(trace);
    events.push({trace,value,control:'pass'});
    const prior=report.status;
    report=steps.next(events[i]).value;
    if (prior==='survived' && report.status!=='survived') {
      assert.notEqual(value,prediction);
      withdrawals++;
    }
    probes.push({trace,purpose,prediction,value,status:report.status});
  }
  assert.deepEqual(expandMeasurement(plan),report);
  const {status,terms,retests}=report;
  if (status==='survived') {
    for (const {pattern,weight} of terms) {
      assert.match(pattern,/^[AB]{1,10}$/);
      assert.ok(Number.isSafeInteger(weight) && weight!==0);
    }
    assert.ok(retests>=2 && probes.length>=retests);
    for (const row of [...records,...probes]) assert.equal(predict(terms,row.trace),row.value);
    for (const row of probes.slice(-2)) {
      assert.equal(row.purpose,'retest');
      assert.equal(row.prediction,row.value);
    }
  }
  return {probes,expansion:{status,terms,retests,withdrawals}};
}

function trial(target,read,records,prior) {
  for (const {trace,value} of records) {
    assert.match(trace,/^[AB]{1,9}$/);
    assert.equal(read(trace),value);
  }
  const {probes,expansion}=collect(records,read);
  const enumeration=enumerate(records,probes);
  if (prior) assert.ok(enumeration.count>0);
  Object.assign(enumeration,score(read,enumeration.retests>=2 ? parse(enumeration.rule) : null));
  Object.assign(expansion,score(read,expansion.status==='survived' ? expansion.terms : null));
  const previous=prior && {...prior,...score(read,prior.rule ? parse(prior.rule) : null)};
  return {target,records,probes,previous,enumeration,expansion};
}

function replay({target,history,adaptive}) {
  const terms=parse(target);
  const records=[...history.records,...adaptive.probes,...adaptive.trial].map(({trace,value})=>({trace,value}));
  const prior={original:adaptive.outcome,rule:adaptive.reason ? null : adaptive.rule};
  return trial(target,t=>predict(terms,t),records,prior);
}

function fresh(target,read) {
  return trial(target,read,['AB','BA'].map(trace=>({trace,value:read(trace)})));
}

function local(pattern,weight) {
  const terms=[{pattern:'A',weight:1},{pattern,weight}];
  return fresh('+A+'+weight+'*'+pattern,t=>predict(terms,t));
}

function summarize(rows) {
  const paired={},totals={};
  const reads=rows.reduce((n,row)=>n+row.probes.length,0);
  const withdrawn=rows.filter(row=>row.expansion.withdrawals).length;
  for (const arm of ['previous','enumeration','expansion']) {
    if (!rows[0][arm]) continue;
    const counts={correct:0,wrong:0,defer:0};
    for (const row of rows) counts[row[arm].outcome]++;
    totals[arm]=counts;
  }
  for (const {enumeration,expansion} of rows) {
    const key=enumeration.outcome+'->'+expansion.outcome;
    paired[key]=(paired[key]??0)+1;
  }
  const {enumeration:a,expansion:b}=totals;
  const improved=b.correct>a.correct && b.wrong<=a.wrong;
  return {subjects:rows.length,reads,withdrawn,totals,paired,improved};
}

// Preserve the original input histories and the identity of the 78 previous mistakes.
const previous=fileURLToPath(new URL('./revision.mjs',import.meta.url));
const old=JSON.parse(execFileSync(process.execPath,[previous,'--json'],{maxBuffer:16*1024*1024,windowsHide:true})).cases;
const canonical=Object.values(old).flat().map(({target,history,adaptive})=>
  [target,[...history.records,...adaptive.probes,...adaptive.trial].map(({trace,value})=>[trace,value])]);
assert.equal(hash(JSON.stringify(canonical)),'53a5d8edf4c37915f998cab786b6afbc9c3d24b044d9ecf66d030af8744a2616');
const cases={};
for (const [group,rows] of Object.entries(old)) cases[group]=rows.map(replay);
const oldErrors=cases.quintuples.filter(r=>r.previous.original==='wrong');
const oldDeferrals=cases.quintuples.filter(r=>r.previous.original==='defer');
assert.equal(hash(oldErrors.map(r=>r.target).join(',')),'68b6ecc8e204aea5815f9cc46aeccb1801a0fa4285b88ee8f3b4723f46662ab6');

for (const n of [5,6])
  for (const w of [1,2]) cases['width'+n+'weight'+w]=words(n).map(p=>local(p,w));
const base=trace=>trace.split('A').length-1;
cases.endpoints=words(4).map(p=>fresh('+A+ends('+p+')',
  t=>base(t)+Number(t.length>=4 && t.slice(0,2)+t.slice(-2)===p)));
cases.base=[fresh('+A',base)];
cases.hidden=words(4).map(p=>local('AAAAAAA'+p,1));
for (const row of cases.hidden) {
  assert.deepEqual(row.probes,cases.base[0].probes);
  assert.deepEqual(row.expansion.terms,cases.base[0].expansion.terms);
  assert.equal(row.enumeration.rule,cases.base[0].enumeration.rule);
}
assert.equal(Object.values(cases).flat().length,1913);

const summary={budget,gridSize:grid.length,catalog:catalog.length};
for (const [name,rows] of Object.entries({...cases,oldErrors,oldDeferrals})) summary[name]=summarize(rows);

if (process.argv.includes('--check')) {
  for (const [group,subjects,paired,withdrawn,gain] of [
    ['family',232,{'correct->correct':232},0,false],
    ['triples',208,{'correct->correct':208},0,false],
    ['quadruples',416,{'correct->correct':416},0,false],
    ['quintuples',832,{'correct->correct':832},0,false],
    ['oldErrors',78,{'correct->correct':78},0,false],
    ['oldDeferrals',754,{'correct->correct':754},0,false],
    ['width5weight1',32,{'correct->correct':32},0,false],
    ['width5weight2',32,{'defer->correct':32},0,true],
    ['width6weight1',64,{'defer->correct':57,'defer->defer':7},24,true],
    ['width6weight2',64,{'defer->correct':57,'defer->defer':7},24,true],
    ['endpoints',16,{'defer->wrong':5,'wrong->wrong':5,'defer->defer':6},9,false],
    ['base',1,{'correct->correct':1},0,false],
    ['hidden',16,{'wrong->wrong':16},0,false]
  ]) {
    const s=summary[group];
    assert.deepEqual([s.subjects,s.reads,s.paired,s.withdrawn,s.improved],
      [subjects,subjects*budget,paired,withdrawn,gain]);
  }
  for (const group of Object.keys(old))
    for (const {previous} of cases[group]) assert.equal(previous.outcome,previous.original);
  const repaired=cases.quintuples.find(row=>row.target==='+AAAAA');
  assert.equal(repaired.previous.rule,'+AABB');
  assert.deepEqual(repaired.expansion.terms,[{pattern:'AAAAA',weight:1}]);
  const six=cases.width6weight2[0];
  assert.equal(six.target,'+A+2*AAAAAA');
  assert.equal(six.probes[8].status,'survived');
  assert.deepEqual(six.probes[10],{trace:'BABBAAAAAA',purpose:'retest',prediction:7,value:9,status:'open'});
  assert.equal(six.probes[22].status,'survived');
  assert.equal(six.expansion.outcome,'correct');
  assert.deepEqual(six.expansion.terms,[{pattern:'A',weight:1},{pattern:'AAAAAA',weight:2}]);
  const mistaken=cases.endpoints.find(row=>row.target==='+A+ends(ABAA)');
  assert.equal(mistaken.enumeration.outcome,'defer');
  assert.equal(mistaken.expansion.misses,136);
  assert.deepEqual(mistaken.expansion.witness,{trace:'AAABAABBBAA',forecast:8,value:7});
  for (const row of cases.hidden) {
    assert.equal(row.expansion.misses,1);
    assert.equal(row.enumeration.misses,1);
  }
  console.log('PASS expansion on 1,688 old and 225 new trials, including 16 indistinguishable rivals');
} else console.log(JSON.stringify(process.argv.includes('--json') ? {summary,cases} : summary,null,2));
