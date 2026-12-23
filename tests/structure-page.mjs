import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Script } from 'node:vm';
import { labelStructure, predictStructure, structureMeasurement } from '../bin/structure.mjs';
import { expandMeasurement } from '../bin/expand.mjs';

const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8').replace(/\r\n/g,'\n');
const page=read('docs/structure.html');
const begin='// BEGIN STRUCTURE\n',end='\n// END STRUCTURE';
for(const marker of [begin,end,'// BEGIN DISPLAY']) assert.equal(page.split(marker).length,2);
const source=read('bin/structure.mjs').replace(/^export /gm,'').trim();
assert.doesNotMatch(source,/<\/script/i);
const synced=page.split(begin)[0]+begin+source+end+page.split(end)[1];
if(process.argv[2]==='--print') process.stdout.write(synced);
else {
  assert.ok(page===synced,'Refresh docs/structure.html with node tests/structure-page.mjs --print');
  assert.doesNotMatch(page,/<script[^>]+src=|\.innerHTML|\bfetch\(|\bhttps?:\/\//i);
  assert.match(page,/default-src 'none'/);
  const script=page.split('<script>')[1].split('</script>')[0];
  new Script(script);
  // Keep the compute-heavy planner in Node's native realm, isolated by a function scope.
  const web=new Script('(()=>{\n'+script.split('// BEGIN DISPLAY')[0]+
    '\nreturn {start,advance,finish,verify,instruments,priorValue};})()').runInThisContext();
  const rules=['+A+ends(AB|AA)','+toggle(A)','+product(AB)','+A'];
  const allA=s=>[...s].filter(c=>c==='A').length;
  const oracles=[
    s=>allA(s)+Number(/^AB[AB]*AA$/.test(s)),
    s=>s.split('B').reduce((n,w,i)=>n+(i%2)*w.length,0),
    s=>allA(s)*s.split('B').slice(1).length,
    s=>allA(s)+s.split('B').reduce((n,w)=>n+Math.max(0,w.length-11),0)
  ];
  assert.equal(web.instruments.length,rules.length);
  for(const [i,sensor] of web.instruments.entries()) {
    const inputs=[];
    const observe=t=>{inputs.push(t);return sensor(t);};
    let session=web.start(i,observe);
    const saved=session.plan.records;
    assert.deepEqual(inputs,i?['AB','BA']:[]);
    assert.throws(()=>web.verify(session,observe),/No untested forecasts/);
    for(const {trace,value} of saved) assert.equal(value,oracles[i](trace));
    if(i===0) {
      // The old algorithm must reproduce the entire 24-probe sequence.
      assert.equal(saved.length,26);
      const old=expandMeasurement({version:1,alphabet:'AB',records:saved.slice(0,2),
        events:saved.slice(2).map(r=>({...r,control:'pass'}))});
      assert.equal(old.status,'survived');
      assert.deepEqual(old.terms,[{pattern:'A',weight:1},{pattern:'ABAABBBAA',weight:1}]);
      assert.ok(saved.every(r=>web.priorValue(r.trace)===r.value));
    } else assert.deepEqual(saved.map(r=>r.trace),['AB','BA']);
    const failed=web.advance(session,observe,true);
    assert.deepEqual(inputs,i?['AB','BA']:[]);
    assert.equal(failed.report.history[0].used,false);
    assert.equal(failed.report.history[0].value,null);
    assert.equal(failed.report.history[0].remaining,null);
    assert.equal(failed.report.retests,0);
    const blocked=web.finish(failed,sensor);
    assert.equal(blocked.report.status,'blocked');
    assert.equal(blocked.batch,undefined);
    const fast=web.finish(session,sensor);
    const seen=new Set(saved.map(r=>r.trace));
    while(!session.batch && session.report.next) {
      const {trace,purpose,predictions}=session.report.next;
      assert.match(trace,/^[AB]{1,10}$/);
      assert.ok(!seen.has(trace));
      seen.add(trace);
      if(purpose==='distinguish' && i===0) {
        assert.equal(trace,'ABAA');
        assert.equal(web.priorValue(trace),3);
        assert.deepEqual(predictions.map(p=>p.value),[3,4]);
      }
      if(purpose==='retest' && !session.report.retests) {
        const fault=web.advance(session,observe,true);
        assert.equal(fault.report.retests,0);
        assert.notEqual(fault.report.next.trace,trace);
        assert.equal(fault.batch,undefined);
      }
      const before=inputs.length;
      session=web.advance(session,observe);
      assert.deepEqual(inputs.slice(before),[trace]);
      const last=session.report.history.at(-1);
      assert.equal(last.value,oracles[i](trace));
      assert.deepEqual(last.predictions,predictions);
      assert.equal(last.remaining,session.report.missing.length?null:session.report.count);
    }
    assert.deepEqual(session,fast);
    const {report,batch}=session;
    assert.deepEqual(report,structureMeasurement(session.plan));
    assert.equal(report.status,'survived');
    assert.equal(report.retests,2);
    assert.equal(labelStructure(report.model),rules[i]);
    assert.deepEqual(report.history.slice(-2).map(h=>h.purpose),['retest','retest']);
    assert.equal(batch.length,4096);
    assert.equal(new Set(batch.map(p=>p.trace)).size,4096);
    assert.ok(inputs.every(s=>s.length<=10));
    for(const {trace,prediction} of batch) {
      assert.match(trace,/^[AB]{12}$/);
      assert.equal(prediction,predictStructure(report.model,trace));
      assert.equal(prediction,i===3?allA(trace):oracles[i](trace));
    }
    const before=inputs.length;
    const checked=web.verify(session,observe);
    assert.deepEqual(inputs.slice(before),batch.map(p=>p.trace));
    assert.ok(checked.test.results.every(r=>r.value===oracles[i](r.trace)));
    if(i===0) assert.equal(checked.test.results.filter(r=>web.priorValue(r.trace)!==r.value).length,278);
    assert.equal(checked.test.matched,i===3?4095:4096);
    assert.deepEqual(checked.test.failure,i===3?{trace:'AAAAAAAAAAAA',prediction:12,value:13}:null);
    assert.throws(()=>web.verify(checked,observe),/No untested forecasts/);
    assert.throws(()=>web.advance(checked,observe),/No fresh measurement/);
  }
  assert.equal(web.instruments[3]('A'.repeat(13)),15);
  console.log('PASS structure lab, 26 archived readings, controls, 4 locked trials and the 4095/4096 counterexample');
}
