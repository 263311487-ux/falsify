import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext, Script } from 'node:vm';
import { breakTrial, stepBreaks, startBreaks, verifyBreaks } from '../bin/measure-live.mjs';

const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8').replace(/\r\n/g,'\n');
const page=read('docs/measure.html');
const begin='// BEGIN MEASUREMENT\n', end='\n// END MEASUREMENT';
for (const marker of [begin,end]) assert.equal(page.split(marker).length,2);
const source=['bin/measure.mjs','bin/measure-live.mjs'].map(file=>read(file)
  .replace(/^import .*$/gm,'').replace(/^export /gm,'').trim()).join('\n');
assert.doesNotMatch(source,/<\/script/i);
const synced=page.split(begin)[0]+begin+source+end+page.split(end)[1];
if (process.argv[2]==='--print') process.stdout.write(synced);
else {
  assert.ok(page===synced,'Refresh docs/measure.html with node tests/measure-page.mjs --print');
  assert.doesNotMatch(page,/<script[^>]+src=|\.innerHTML\s*=|\bfetch\(/i);
  new Script(page.split('<script>')[1].split('</script>')[0]);
  const web=runInNewContext(source+'\n({breakTrial,startBreaks,stepBreaks,verifyBreaks})');
  const plain=obj=>JSON.parse(JSON.stringify(obj));
  const reference=trace=>trace.replace(/CL/g,'L').replace(/X/g,'').length;
  const cli=await breakTrial(reference);
  assert.deepEqual(plain(await web.breakTrial(reference)),cli);
  assert.deepEqual(cli.check,{rule:'+C+L-CL',matched:729,total:729,failure:null});
  let initial=await startBreaks(reference);
  assert.deepEqual(plain(await web.startBreaks(reference)),initial);
  for (const fault of [true,false,false,false]) {
    const next=await stepBreaks(initial.plan,reference,fault);
    assert.deepEqual(plain(await web.stepBreaks(initial.plan,reference,fault)),next);
    initial=next;
  }
  const other=trace=>trace==='LLLLLL'?1:reference(trace);
  const result=await verifyBreaks(initial.report,other);
  assert.deepEqual(plain(await web.verifyBreaks(initial.report,other)),result);
  assert.deepEqual(result.failure,{trace:'LLLLLL',prediction:6,value:1});
  console.log('PASS standalone measurement search, fault handling and fresh counterexample parity');
}
