import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext, Script } from 'node:vm';
import { reviseMeasurement, forecastRule } from '../bin/revise.mjs';

const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8').replace(/\r\n/g,'\n');
const page=read('docs/revise.html');
const begin='// BEGIN REVISION\n',end='\n// END REVISION';
for(const marker of [begin,end,'// BEGIN DISPLAY']) assert.equal(page.split(marker).length,2);
const source=['bin/measure.mjs','bin/revise.mjs'].map(file=>read(file)
  .replace(/^import .*$/gm,'').replace(/^export /gm,'').trim()).join('\n');
assert.doesNotMatch(source,/<\/script/i);
const synced=page.split(begin)[0]+begin+source+end+page.split(end)[1];
if(process.argv[2]==='--print') process.stdout.write(synced);
else {
  assert.ok(page===synced,'Refresh docs/revise.html with node tests/revise-page.mjs --print');
  assert.doesNotMatch(page,/<script[^>]+src=|\.innerHTML|\bfetch\(|\bhttps?:\/\//i);
  assert.match(page,/default-src 'none'/);
  const script=page.split('<script>')[1].split('</script>')[0];
  new Script(script);
  const web=runInNewContext(script.split('// BEGIN DISPLAY')[0]+'\n({start,advance,verify,instruments})');
  const plain=x=>JSON.parse(JSON.stringify(x));
  const specs=[
    ['+A+AAAA','+A','+A+AAAA'],
    ['+BB+BBB','+BB','+BB+BBB'],
    ['+A+AAAAA','+A',null],
    ['+A+ABABA','+A','+A+BABA']
  ];
  assert.equal(web.instruments.length,specs.length);
  for(const [i,[formula,old,selected]] of specs.entries()) {
    const sensor=web.instruments[i];
    assert.equal(sensor.formula,formula);
    // Check the native lookahead independently, including overlapping windows.
    const count=trace=>formula.slice(1).split('+').reduce((sum,pattern)=>
      sum+[...trace].filter((_,k)=>trace.startsWith(pattern,k)).length,0);
    for(let n=2;n<1024;n++) {
      const trace=n.toString(2).slice(1).replace(/0/g,'A').replace(/1/g,'B');
      assert.equal(sensor.read(trace),count(trace));
    }
    for(const fail of [false,true]) {
      const inputs=[];
      const instrument=t=>{inputs.push(t);return sensor.read(t);};
      let session=web.start(instrument);
      const probes=i===1?['AA','BB','A']:['A','AA','BB'];
      assert.deepEqual(inputs,['AB','BA',...probes,'ABBAAB','AAABBABB','AABAABBB']);
      assert.deepEqual(plain(session.plan.records),inputs.map(trace=>({trace,value:count(trace)})));
      assert.equal(session.prior.rule,old);
      assert.equal(session.prior.status,i===1?'family-refuted':'challenge-matched');
      assert.deepEqual(plain(session.prior.checks),inputs.slice(5).map(trace=>({
        trace,prediction:forecastRule(old,trace),value:count(trace)
      })));
      for(;;) {
        const {report,plan,batch}=session;
        assert.deepEqual(plain(report),reviseMeasurement(plain(plan)));
        if(batch || !report.next) break;
        assert.ok(!inputs.includes(report.next.trace));
        const before=inputs.length;
        const skip=fail&&!report.history.length;
        session=web.advance(session,instrument,skip);
        if(skip) {
          assert.equal(inputs.length,before);
          assert.equal(session.report.count,report.count);
          assert.equal(session.report.history[0].used,false);
          assert.notEqual(session.report.next.trace,report.next.trace);
        } else assert.deepEqual(inputs.slice(before),[report.next.trace]);
      }
      assert.ok(inputs.every(t=>t.length<=8));
      const {report,batch}=session;
      if(!selected || i===3&&fail) {
        assert.equal(report.status,'out-of-family');
        assert.equal(report.count,0);
        assert.equal(report.rule,null);
        assert.ok(!batch);
        assert.throws(()=>web.verify(session,instrument),/No untested forecasts/);
        continue;
      }
      assert.equal(report.status,'survived');
      assert.equal(report.rule,selected);
      assert.equal(report.retests,2);
      assert.deepEqual(plain(report.history.slice(-2).map(h=>h.purpose)),['retest','retest']);
      assert.equal(batch.length,512);
      assert.equal(new Set(batch.map(p=>p.trace)).size,512);
      for(const {trace,prediction} of batch) {
        assert.match(trace,/^[AB]{9}$/);
        assert.equal(prediction,forecastRule(selected,trace));
      }
      const before=inputs.length;
      const checked=web.verify(session,instrument);
      assert.deepEqual(inputs.slice(before),plain(batch.map(p=>p.trace)));
      assert.equal(checked.test.matched,i===3?401:512);
      assert.deepEqual(plain(checked.test.failure),i===3?{trace:'AAAABBABA',prediction:7,value:6}:null);
      assert.throws(()=>web.verify(checked,instrument),/No untested forecasts/);
      assert.throws(()=>web.advance(checked,instrument),/No fresh measurement/);
    }
  }
  console.log('PASS standalone revision, controls, fresh retests and post-hoc counterexample parity');
}
