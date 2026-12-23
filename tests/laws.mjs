import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { runInNewContext } from 'node:vm';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { tasks,models,lab,prompt,replay } from '../evals/paired/laws/run.mjs';
import { compare } from '../evals/paired/laws/core.mjs';
import { auditVariables } from '../bin/variables.mjs';

const path=name=>fileURLToPath(new URL('../evals/paired/laws/'+name,import.meta.url));
const read=name=>readFileSync(path(name),'utf8').replace(/\r\n/g,'\n');
const json=name=>JSON.parse(read(name));
const hash=text=>createHash('sha256').update(text).digest('hex');
const answers=json('answers.json'), design=json('design.json'), receipts=json('receipts.json');
const page=read('../../../docs/laws.html');
const begin='// BEGIN LAWS\n',end='\n// END LAWS';
for (const marker of [begin,end]) assert.equal(page.split(marker).length,2);
const source=['formula.mjs','core.mjs','../../../bin/variables.mjs','../../../bin/variables-live.mjs'].map(file=>read(file)
  .replace(/^import .*$/gm,'').replace(/^export /gm,'').trim()).join('\n')
  +'\nconst lab=createLab(...'+JSON.stringify([tasks,models,answers]).replace(/</g,'\\u003c')+');';
const synced=page.split(begin)[0]+begin+source+end+page.split(end)[1];
assert.doesNotMatch(source,/<\/script/i);
if (process.argv[2]==='--print') process.stdout.write(synced);
else {
  assert.ok(page===synced,'Run tests/laws.mjs --print and refresh the standalone page');
  assert.doesNotMatch(page,/<script[^>]+src=|\.innerHTML\s*=|\bfetch\(/i);
  assert.equal(hash(read('design.json')),'abadc733ac5d5767cea6e599a63a8f8ea6dcf0865f88983591be2a12c69fb2de');
  for (const [file,digest] of Object.entries(design.sha256LF)) assert.equal(hash(read(file)),digest,file);
  const web=runInNewContext(source+'\n({lab,auditVariables})');
  const plain=v=>JSON.parse(JSON.stringify(v));
  const result=replay(answers);
  assert.deepEqual(plain(web.lab.study),result.study);
  const sample={version:1,records:[{inputs:[4],value:7},{inputs:[4],value:8}],fields:[]};
  assert.deepEqual(plain(web.auditVariables(sample)),auditVariables(sample));
  const cli=(...args)=>execFileSync(process.execPath,[path('run.mjs'),...args],{encoding:'utf8'});
  assert.deepEqual(JSON.parse(cli()),result);
  for (const [tag,arm] of Object.entries(design.arms)) {
    const p=prompt(arm);
    assert.equal(hash(p),design.first[tag]);
    assert.equal(cli('prompt',arm),p);
    assert.ok(p.endsWith(prompt('baseline')));
    assert.doesNotMatch(p,/"formula"|"grid"|"explanation"/);
    const {first,second}=answers[arm];
    for (const [suffix,text] of [['1.json',JSON.stringify(first)],['2.json',JSON.stringify(second)],['2.txt',lab.follow(first)]])
      assert.equal(hash(text),receipts[tag+suffix]);
    const {totals,rows}=result.study[arm];
    assert.deepEqual(totals,{cases:8,heldCount:640,heldHits:640,checks:8,misses:0,deferred:0,invalid:0,
      bothFit:8,split:arm==='baseline'?7:8,bothFailed:1,firstExact:7,recovered:1,regressed:0,fitsSeen:8,exact:8});
    assert.deepEqual(rows.filter(r=>r.recovered).map(r=>r.id),['M03']);
    assert.deepEqual(rows.filter(r=>!r.split).map(r=>r.id),arm==='baseline'?['M06']:[]);
    if (arm!=='baseline') assert.deepEqual(result[arm],{gained:[],lost:[],improved:false});
  }
  const {first,second}=answers.skill;
  const bad=(arr,fields)=>[{...arr[0],...fields},...arr.slice(1)];
  for (const probe of [[9,9],[0,1],[2,2],[4,1],[1.5,2],null]) {
    const changed=bad(first,{probe});
    assert.equal(lab.score(changed,second).totals.invalid,1);
    assert.equal(JSON.parse(lab.follow(changed).split('\n\n')[1])[0].probe,null);
  }
  const missing=lab.score(first,second.slice(1));
  assert.equal(missing.totals.invalid,1);
  assert.equal(missing.totals.heldHits,560);
  assert.equal(compare(missing,result.study.skill).improved,false);
  const wrong=lab.score(first,bad(second,{law:'2*(x+y)+4+max(0,x-8)'}));
  assert.ok(wrong.rows[0].fitsSeen);
  assert.equal(wrong.rows[0].heldHits,32);
  assert.equal(wrong.totals.regressed,1);
  assert.equal(compare(wrong,result.study.skill).improved,true);
  assert.deepEqual(compare(result.study.skill,wrong).lost,['M01']);
  assert.equal(lab.score(first,bad(second,{law:null})).totals.deferred,1);
  assert.equal(lab.score(first,bad(second,{law:'1//(12-x)'})).totals.invalid,1);
  assert.equal(lab.score(bad(first,{b:'1//0'}),second).totals.invalid,1);
  assert.throws(()=>lab.follow(first.slice(1)));
  assert.throws(()=>lab.score(first,second.concat(second[0])));
  assert.throws(()=>lab.inspect('unknown','x'));
  assert.throws(()=>prompt('key'));
  console.log('PASS law collection, challenge, retest, three-arm replay and offline parity');
}
