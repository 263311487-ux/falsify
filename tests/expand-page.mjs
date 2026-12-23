import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext, Script } from 'node:vm';
import { expandMeasurement } from '../bin/expand.mjs';
import { reviseMeasurement } from '../bin/revise.mjs';

const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8').replace(/\r\n/g,'\n');
const page=read('docs/expand.html');
const begin='// BEGIN EXPANSION\n',end='\n// END EXPANSION';
for(const marker of [begin,end,'// BEGIN DISPLAY']) assert.equal(page.split(marker).length,2);
const source=read('bin/expand.mjs').replace(/^export /gm,'').trim();
assert.doesNotMatch(source,/<\/script/i);
const synced=page.split(begin)[0]+begin+source+end+page.split(end)[1];
if(process.argv[2]==='--print') process.stdout.write(synced);
else {
  assert.ok(page===synced,'Refresh docs/expand.html with node tests/expand-page.mjs --print');
  assert.doesNotMatch(page,/<script[^>]+src=|\.innerHTML|\bfetch\(|\bhttps?:\/\//i);
  assert.match(page,/default-src 'none'/);
  const script=page.split('<script>')[1].split('</script>')[0];
  new Script(script);
  const web=runInNewContext(script.split('// BEGIN DISPLAY')[0]+'\n({start,advance,finish,verify,instruments})');
  const plain=x=>JSON.parse(JSON.stringify(x));
  const expected=[
    [['A',1],['ABABA',1]],
    [['A',1],['AAAABA',2],['BBBABBB',-3]],
    [['A',1],['AAAAAAAAAAA',1]]
  ];
  assert.equal(web.instruments.length,expected.length);
  for(const [i,sensor] of web.instruments.entries()) {
    const count=trace=>expected[i].reduce((sum,[word,weight])=>{
      for(let n=trace.indexOf(word);n!==-1;n=trace.indexOf(word,n+1)) sum+=weight;
      return sum;
    },0);
    for(let n=2;n<4096;n++) {
      const trace=n.toString(2).slice(1).replace(/0/g,'A').replace(/1/g,'B');
      assert.equal(sensor.read(trace),count(trace));
    }
    const inputs=[];
    const read=t=>{inputs.push(t);return sensor.read(t);};
    let session=web.start(sensor.traces,read);
    assert.deepEqual(inputs,plain(sensor.traces));
    assert.throws(()=>web.verify(session,read),/No untested forecasts/);
    if(i===0) {
      // Archive the actual discovery sequence and two retests in the previous lab.
      const rows=plain(session.plan.records);
      const prior={version:1,alphabet:'AB',records:rows.slice(0,8),
        events:rows.slice(8,12).map(r=>({...r,control:'pass'}))};
      const previous=reviseMeasurement(prior);
      assert.deepEqual([previous.rule,previous.status],['+A+BABA','survived']);
      assert.deepEqual(rows[12],{trace:'AAAABBABA',value:6});
    }
    const failed=web.advance(session,read,true);
    assert.deepEqual(inputs,plain(sensor.traces));
    assert.equal(failed.report.history[0].used,false);
    assert.equal(failed.report.retests,0);
    assert.notEqual(failed.report.next?.trace,session.report.next.trace);
    assert.deepEqual(plain(failed.report),expandMeasurement(plain(failed.plan)));
    const afterFault=web.finish(failed,sensor.read);
    if(i<2) {
      assert.equal(afterFault.report.status,'blocked');
      assert.deepEqual(plain(afterFault.report.blocked),[session.report.next.trace]);
      assert.equal(afterFault.batch,undefined);
    } else assert.equal(afterFault.report.status,'survived');
    const fast=web.finish(session,sensor.read);
    while(!session.batch && session.report.next) {
      const {trace,prediction}=session.report.next;
      assert.ok(!inputs.includes(trace) && trace.length<=10);
      const before=inputs.length;
      session=web.advance(session,read);
      assert.deepEqual(inputs.slice(before),[trace]);
      assert.deepEqual(plain(session.report),expandMeasurement(plain(session.plan)));
      assert.equal(session.report.history.at(-1).prediction,prediction);
    }
    assert.deepEqual(plain(session),plain(fast));
    const {report,batch}=session;
    assert.equal(report.status,'survived');
    assert.equal(report.retests,2);
    assert.equal(report.coverage.five,32);
    assert.ok(report.history.some(h=>h.purpose==='survey'));
    assert.deepEqual(plain(report.boundary),{pattern:'AAAAAAAAAAA',prediction:11,rival:12});
    assert.deepEqual(plain(report.history.slice(-2).map(h=>h.purpose)),['retest','retest']);
    assert.deepEqual(Object.fromEntries(report.terms.map(t=>[t.pattern,t.weight])),
      Object.fromEntries(expected[i].filter(([w])=>w.length<=10)));
    for(const {pattern,readings} of report.derivations) {
      const substrings=[pattern,pattern.slice(0,-1),pattern.slice(1),pattern.slice(1,-1)];
      assert.deepEqual(plain(readings),substrings.map(count));
    }
    assert.equal(batch.length,2048);
    assert.equal(new Set(batch.map(p=>p.trace)).size,2048);
    assert.ok(inputs.every(s=>s.length<=10));
    for(const {trace,prediction} of batch) {
      assert.match(trace,/^[AB]{11}$/);
      assert.equal(prediction,i===2?trace.split('A').length-1:count(trace));
    }
    const before=inputs.length;
    const checked=web.verify(session,read);
    assert.deepEqual(inputs.slice(before),plain(batch.map(p=>p.trace)));
    assert.equal(checked.test.matched,i===2?2047:2048);
    assert.deepEqual(plain(checked.test.failure),i===2?{trace:'AAAAAAAAAAA',prediction:11,value:12}:null);
    assert.throws(()=>web.verify(checked,read),/No untested forecasts/);
    assert.throws(()=>web.advance(checked,read),/No fresh measurement/);
  }
  console.log('PASS offline expansion, prior failure, signed weights, controls, fresh evidence and a withheld counterexample');
}
