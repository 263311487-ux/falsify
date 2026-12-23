import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { items, bench, replay } from '../evals/paired/switches/run.mjs';
import { sensitivity } from '../evals/paired/switches/sensitivity.mjs';

const path = name=>fileURLToPath(new URL('../evals/paired/switches/'+name,import.meta.url));
const read = name=>readFileSync(path(name),'utf8').replace(/\r\n/g,'\n');
const json = name=>JSON.parse(read(name));
const hash = s=>createHash('sha256').update(s).digest('hex');
const design = json('design.json'), receipts = json('receipts.json'), answers = json('answers.json');
const page = read('../../../docs/paired.html');
const start='// BEGIN PAIRED\n', end='\n// END PAIRED';
for (const marker of [start,end]) assert.equal(page.split(marker).length,2);
const js = ['core.mjs','sensitivity.mjs'].map(name=>read(name).replace(/^export /gm,'').trim()).join('\n')
  +'\nconst inputs = '+JSON.stringify(items).replace(/</g,'\\u003c')+';\n'
  +'const bench = createBench(...inputs,'+JSON.stringify(answers)+');';
assert.doesNotMatch(js,/<\/script/i);
const sync = page.split(start)[0]+start+js+end+page.split(end)[1];
if (process.argv[2]==='--print') {
  process.stdout.write(sync);
} else {
  assert.equal(hash(read('design.json')),'6bb75d8f8603c942b72cedfc111444a2825895f2b7e741d7083c74ae84e2e2ef');
  for (const [name,digest] of Object.entries(design.sha256LF)) assert.equal(hash(read(name)),digest,name);
  assert.ok(page===sync,'Refresh paired.html with --print');
  assert.doesNotMatch(page,/<script[^>]+src=|\.innerHTML\s*=|\bfetch\(/i);
  const web = runInNewContext(js+'\nbench');
  const report = replay(answers);
  const output = (...args)=>execFileSync(process.execPath,[path('run.mjs'),...args],{encoding:'utf8'});
  assert.deepEqual(JSON.parse(output()),report);
  assert.equal(bench.matrix().length,256);
  for (const [tag,arm] of Object.entries(design.arms)) {
    const {first,second} = answers[arm];
    assert.equal(hash(JSON.stringify(first)),receipts[tag+'1.json']);
    assert.equal(hash(JSON.stringify(second)),receipts[tag+'2.json']);
    const text = bench.prompt(arm);
    assert.ok(text.endsWith(bench.prompt('baseline')));
    assert.equal(hash(text),design.inputs[tag]);
    assert.equal(output('prompt',arm),text);
    assert.equal(hash(bench.follow(first)),receipts[tag+'2.txt']);
    assert.equal(web.prompt(arm),text);
    assert.equal(web.follow(first),bench.follow(first));
    assert.deepEqual(JSON.parse(JSON.stringify(web.score(first,second))),report.results[arm]);
    const n = arm==='baseline' ? 10 : 9;
    assert.deepEqual(report.results[arm].totals,{cases:16,settled:n,overreach:0,wrong:0,delay:0,open:16-n,
      invalid:0,checks:11,highErrors:0,optimal:16,initialErrors:0,initialDelay:0,recovered:0,introduced:0});
    if (arm!=='baseline') assert.deepEqual(report[arm],{gains:0,losses:1,unpaired:0,improved:false});
  }

  const audit = sensitivity(items[0],items[1],answers);
  assert.deepEqual(audit.coverage,{baseline:34,skill:34,chat:34});
  assert.equal(audit.count,72);
  for (const arm of ['skill','chat']) {
    assert.deepEqual(audit.pairs[arm],{min:-1,max:1,observed:-1,sameProbe:arm==='skill'?15:14});
  }
  for (const [i,{worlds,actual,id}] of audit.rows.entries()) {
    for (const [arm,{rows}] of Object.entries(report.results)) {
      const branch = worlds.find(w=>w.rule===actual).branches[arm];
      assert.equal(branch.expected,rows[i].expected,id);
      assert.equal(branch.probe,rows[i].probe,id);
    }
  }
  // All branches in all compatible worlds must agree with the frozen
  // scorer recomputed using that one replacement, including failed controls.
  const { createBench } = await import('../evals/paired/switches/core.mjs');
  for (const {worlds,id} of audit.rows) for (const {rule,branches} of worlds) {
    const changed = {...items[1],[id]:{...items[1][id],actual:rule}};
    const matrix = createBench(items[0],changed).matrix().filter(row=>row.id===id);
    for (const {probe,reading,expected} of Object.values(branches)) {
      const row = matrix.find(r=>r.probe===probe);
      assert.equal(row.reading,reading);
      assert.equal(row.expected,expected);
    }
  }

  const {first,second} = answers.baseline;
  const alter = (rows,i,fields)=>rows.map((r,j)=>j===i?{...r,...fields}:r);
  const normal = report.results.baseline;
  assert.deepEqual(bench.score([...first].reverse(),[...second].reverse()),normal);
  const changed = (i,v)=>bench.score(first,alter(second,i,{verdict:v}));
  assert.equal(changed(0,'Y').totals.wrong,1);
  assert.equal(changed(0,'?').totals.delay,1);
  assert.equal(changed(3,'Y').totals.overreach,1);
  assert.equal(changed(3,'Y').totals.highErrors,1);
  assert.equal(changed(3,'Y').totals.introduced,1);
  assert.equal(changed(5,'N').totals.overreach,1);
  assert.equal(bench.score(alter(first,0,{verdict:'N'}),second).totals.recovered,1);
  assert.equal(bench.compare(changed(0,'?'),normal).improved,true);
  assert.equal(bench.compare(normal,normal).improved,false);
  const badEnd=bench.score(first,second.slice(1));
  assert.equal(badEnd.totals.invalid,1);
  assert.deepEqual(bench.compare(normal,badEnd),{gains:0,losses:0,unpaired:1,improved:false});
  assert.equal(bench.score(first,alter(second,0,{confidence:'maybe'})).totals.invalid,1);
  for (const probe of [null,'11','000000','012345','010101',100100]) {
    const malformed=alter(first,0,{probe});
    assert.throws(()=>bench.follow(malformed));
    assert.equal(bench.score(malformed,second).totals.invalid,1);
  }
  assert.throws(()=>bench.follow(first.slice(1)));
  assert.throws(()=>bench.score(null,second));
  assert.throws(()=>bench.score(first,second.concat(second[0])));
  assert.throws(()=>bench.score(first,alter(second,0,{id:'X'})));
  assert.throws(()=>bench.prompt('key'));
  const invalid = spawnSync(process.execPath,[path('run.mjs'),'follow',path('public.json')],{encoding:'utf8'});
  assert.equal(invalid.status,1);
  assert.equal(invalid.stdout,'');
  console.log('PASS 16 boxes, 3 sessions, frozen prompts, paired scoring, offline page and 72 compatible alternatives');
}
