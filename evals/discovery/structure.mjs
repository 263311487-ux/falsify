// See structure.md for the locally locked plan. Keep generators outside both planners.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expandMeasurement, expansionSteps, predictExpansion } from '../../bin/expand.mjs';
import { structureMeasurement, structureSteps, predictStructure } from '../../bin/structure.mjs';

const hash=text=>createHash('sha256').update(text).digest('hex');
const design=readFileSync(new URL('./structure.md',import.meta.url),'utf8')
  .replace(/\r\n/g,'\n').split('## Results')[0];
assert.equal(hash(design),'fd5557048e41106cd8ab022541d0ad6b0a83092fc1e43ab26e416e6c567fa251');

const budget=24;
const words=n=>n ? words(n-1).flatMap(t=>[t+'A',t+'B']) : [''];
const grid=words(12);
assert.equal(new Set(grid).size,4096);
const arms={
  expansion:{steps:expansionSteps,replay:expandMeasurement,predict:predictExpansion,field:'terms'},
  structure:{steps:structureSteps,replay:structureMeasurement,predict:predictStructure,field:'model'}
};
const observe=(trace,read)=>({trace,value:read(trace)});
const initial=read=>['AB','BA'].map(t=>observe(t,read));

function collect({steps,replay,predict,field},records,read) {
  const seen=new Set(records.map(r=>r.trace)),probes=[],events=[];
  assert.equal(seen.size,records.length);
  const plan={version:1,alphabet:'AB',records:records.map(r=>({...r})),events:[]};
  const iterator=steps(plan);
  let report=iterator.next().value,withdrawals=0;
  while (probes.length<budget && report.next) {
    const {trace}=report.next;
    assert.match(trace,/^[AB]{1,10}$/);
    assert.ok(!seen.has(trace));
    seen.add(trace);
    const probe={...report.next};
    const prior=report.status==='survived' ? predict(report[field],trace) : null;
    const event={trace,value:read(trace),control:'pass'};
    events.push({...event});
    report=iterator.next(event).value;
    if (prior!==null && report.status!=='survived') {
      assert.notEqual(prior,event.value);
      withdrawals++;
    }
    probes.push({...probe,value:event.value,status:report.status});
  }
  assert.deepEqual(plan.records,records);
  assert.deepEqual(report,replay({...plan,events}));
  const {status,retests}=report;
  const model=status==='survived' ? report[field] : null;
  if (status==='survived') {
    assert.ok(model && retests>=2 && retests<=probes.length);
    for (const {trace,value} of [...records,...probes]) assert.equal(predict(model,trace),value);
    for (const p of probes.slice(-2)) {
      assert.equal(p.purpose,'retest');
      const forecasts=p.predictions ? p.predictions.map(f=>f.value) : [p.prediction];
      assert.deepEqual(forecasts,[p.value]);
    }
  }
  return {status,retests,withdrawals,probes,model};
}

function score(arm,{model},read) {
  if (!model) return {outcome:'defer'};
  let misses=0,witness=null;
  for (const trace of grid) {
    const forecast=arm.predict(model,trace),value=read(trace);
    if (value!==forecast) {
      witness??={trace,forecast,value};
      misses++;
    }
  }
  return {outcome:misses?'wrong':'correct',misses,witness};
}

function trial(target,read,records=initial(read)) {
  for (const {trace,value} of records) {
    assert.match(trace,/^[AB]{1,10}$/);
    assert.equal(read(trace),value);
  }
  const expansion=collect(arms.expansion,records,read);
  const structure=collect(arms.structure,records,read);
  // Finish both adaptive paths before examining even the first scoring word.
  Object.assign(expansion,score(arms.expansion,expansion,read));
  Object.assign(structure,score(arms.structure,structure,read));
  return {target,records,expansion,structure};
}

// Reference generators. Count matches at every position, including overlaps.
function count(t,word) {
  let n=0;
  for (let i=t.indexOf(word);i>=0;i=t.indexOf(word,i+1)) n++;
  return n;
}
const baseline=t=>2*count(t,'A')-count(t,'B');
const endpoints=(t,p,s)=>Number(t.length>=p.length+s.length && t.slice(0,p.length)===p && t.slice(-s.length)===s);
const old=words(4).map(w=>{
  const read=t=>count(t,'A')+endpoints(t,w.slice(0,2),w.slice(2));
  const records=initial(read);
  const {probes}=collect(arms.expansion,records,read);
  assert.equal(probes.length,24);
  return {target:'+A+ends('+w+')',read,records:records.concat(probes.map(({trace,value})=>({trace,value})))};
});
const observations=hash(JSON.stringify(old.map(r=>r.records)));
assert.equal(observations,'7a2fd1ae36609b29bc21e629dc831fe8276ef9036f2a05479ae02eb1d6943295');
const cases={replay:old.map(({target,read,records})=>trial(target,read,records))};

function add(group,feature,weight,compute) {
  const target='2a-b'+(weight>0?'+':'')+weight+'*'+feature;
  (cases[group]??=[]).push(trial(target,t=>baseline(t)+weight*compute(t)));
}
const cycle=i=>[1,-2,3,-4][i%4];
for (let width=2;width<=6;width++) {
  const ranked=words(width).map(word=>[hash('local:'+word),word]).sort();
  const selected=ranked.slice(0,16).map(x=>x[1]).sort();
  for (const [i,w] of selected.entries()) add('local','count('+w+')',cycle(i),t=>count(t,w));
}
for (const width of [2,3,4])
  for (const [i,w] of words(width).entries()) {
    add('prefix','prefix('+w+')',cycle(i),t=>Number(t.slice(0,width)===w));
    add('suffix','suffix('+w+')',cycle(i),t=>Number(t.slice(-width)===w));
  }
for (const [left,right] of [[1,1],[1,2],[2,1]])
  for (const [i,w] of words(left+right).entries()) {
    const p=w.slice(0,left),s=w.slice(left);
    add('endpoints','ends('+p+','+s+')',cycle(i),t=>endpoints(t,p,s));
  }

const globals={
  product:(a,b)=>a*b,
  minority:(a,b)=>Math.min(a,b),
  pairs:a=>a*(a-1)/2,
  halves:a=>Math.floor(a/2),
  inversions:(a,b,t)=>[...t].reduce((n,c,i)=>c==='A'?n+count(t.slice(0,i),'B'):n,0)
};
for (const weight of [3,-2]) {
  for (const [feature,compute] of Object.entries(globals))
    add('global',feature,weight,t=>compute(count(t,'A'),count(t,'B'),t));
  for (const period of [2,3])
    for (const toggle of ['B','A'])
      add(period===2?'switches':'cycles','gate('+toggle+','+period+')',weight,t=>
        [...t].filter((c,i)=>c!==toggle && count(t.slice(0,i),toggle)%period===1).length);
}

cases.mixtures=words(2).map(w=>trial('2a-b+count(A'+w+')-2*count(B'+w+')',
  t=>baseline(t)+count(t,'A'+w)-2*count(t,'B'+w)));
cases.base=[trial('2a-b',baseline)];
for (const w of words(3).slice(0,6)) {
  const p='AAAAAAAA'+w;
  add('hidden','count('+p+')',1,t=>count(t,p));
}
for (const row of cases.hidden)
  for (const arm of Object.keys(arms)) {
    assert.deepEqual(row.records,cases.base[0].records);
    assert.deepEqual(row[arm].probes,cases.base[0][arm].probes);
    assert.deepEqual(row[arm].model,cases.base[0][arm].model);
    if (cases.base[0][arm].outcome==='correct') assert.equal(row[arm].outcome,'wrong');
  }
assert.equal(Object.values(cases).flat().length,181);

function summarize(rows) {
  const totals={},paired={};
  for (const arm of Object.keys(arms)) {
    const counts={correct:0,wrong:0,defer:0,reads:0,withdrawn:0};
    for (const row of rows) {
      counts[row[arm].outcome]++;
      counts.reads+=row[arm].probes.length;
      if (row[arm].withdrawals) counts.withdrawn++;
    }
    totals[arm]=counts;
  }
  for (const {expansion,structure} of rows) {
    const key=expansion.outcome+'->'+structure.outcome;
    paired[key]=(paired[key]??0)+1;
  }
  const {expansion:a,structure:b}=totals;
  return {subjects:rows.length,totals,paired,improved:b.correct>a.correct && b.wrong<=a.wrong};
}

const summary={budget,gridSize:grid.length,design:hash(design),observations};
for (const [group,rows] of Object.entries(cases)) summary[group]=summarize(rows);

if (process.argv.includes('--check')) {
  for (const [group,paired,withdrawn,reads,revoked,improved] of [
    ['replay',{'defer->correct':6,'wrong->correct':10},8,384,0,true],
    ['local',{'correct->correct':58,'defer->correct':2},7,1440,0,true],
    ['prefix',{'correct->correct':2,'defer->correct':19,'wrong->correct':7},9,672,0,true],
    ['suffix',{'correct->correct':2,'defer->correct':23,'wrong->correct':3},10,672,0,true],
    ['endpoints',{'defer->correct':13,'wrong->correct':7},10,480,0,true],
    ['global',{'defer->correct':10},0,240,0,true],
    ['switches',{'defer->correct':4},0,96,0,true],
    ['cycles',{'defer->defer':4},0,28,2,false],
    ['mixtures',{'correct->defer':3,'defer->defer':1},0,24,1,false],
    ['base',{'correct->correct':1},0,24,0,false],
    ['hidden',{'wrong->wrong':6},0,144,0,false]
  ]) {
    const s=summary[group],{expansion,structure}=s.totals;
    assert.deepEqual(s.paired,paired,group);
    assert.deepEqual([expansion.reads,expansion.withdrawn,structure.reads,structure.withdrawn,s.improved],
      [budget*s.subjects,withdrawn,reads,revoked,improved],group);
  }
  // Keep the identity, error count and first counterexample of every decision.
  const results=Object.values(cases).flat().map(r=>[r.target,
    ...Object.keys(arms).map(a=>[r[a].outcome,r[a].misses,r[a].witness])]);
  assert.equal(hash(JSON.stringify(results)),'61c4a9bb10882be097328f77e7e68e18b819bac619c5ad98d185d350910f2399');
  const repair=cases.replay.find(r=>r.target==='+A+ends(ABAA)');
  const split=repair.structure.probes[1];
  assert.deepEqual([split.trace,split.predictions.map(p=>p.value),split.value],['ABAA',[3,4],4]);
  assert.equal(repair.structure.probes[3].status,'survived');
  assert.equal(repair.expansion.retests,12);
  assert.equal(repair.expansion.misses,424);
  assert.deepEqual(repair.expansion.witness,{trace:'AAAAAABBABAA',forecast:10,value:9});
  for (const {structure} of [...cases.mixtures,...cases.cycles]) assert.equal(structure.status,'out-of-family');
  const cycle=cases.cycles.find(r=>r.target==='2a-b+3*gate(A,3)').structure.probes;
  assert.equal(cycle[5].status,'survived');
  assert.deepEqual([cycle[8].trace,cycle[8].predictions[0].value,cycle[8].value],['ABAAAAAABA',17,20]);
  for (const arm of Object.keys(arms)) {
    assert.deepEqual(cases.hidden.map(r=>r[arm].misses),[3,4,4,4,4,4]);
    assert.deepEqual(cases.hidden[0][arm].witness,{trace:'AAAAAAAAAAAA',forecast:24,value:26});
  }
  console.log('PASS structure on 16 restarts and 165 new trials, including six indistinguishable rivals');
} else console.log(JSON.stringify(process.argv.includes('--json') ? {summary,cases} : summary,null,2));
