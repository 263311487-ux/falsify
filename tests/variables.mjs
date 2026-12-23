import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { auditVariables } from '../bin/variables.mjs';
import { byteTrial } from '../bin/variables-live.mjs';
const trial=byteTrial();
const {initial,challenge,revision}=trial;
assert.deepEqual(trial.readings.map(r=>r.value),[6,7,7,8,7,7,8,8,8,8,8,7,7,8,8,8,10]);
assert.deepEqual(trial.readings.slice(12).map(r=>r.prediction),[7,8,8,8,10]);
assert.equal(trial.retest.result.solutions[0].retest,'survived');
assert.deepEqual(trial.retest.result.solutions[0].fields,['escapes','extra']);
assert.equal(initial.result.conflicts,5);
assert.deepEqual(initial.result.witness,[1,2]);
assert.deepEqual(initial.result.solutions,[
  {fields:['quotes','wide'],retest:'survived',testedPairs:3,witness:null},
  {fields:['lane'],retest:'refuted',testedPairs:4,witness:[1,5]},
  {fields:['ticket'],retest:'pending',testedPairs:0,witness:null}
]);
assert.deepEqual(challenge.result.solutions[0],
  {fields:['quotes','wide'],retest:'refuted',testedPairs:5,witness:[3,8]});
assert.deepEqual(revision.result.solutions,[
  {fields:['quotes','extra'],retest:'survived',testedPairs:5,witness:null},
  {fields:['ticket'],retest:'pending',testedPairs:0,witness:null}
]);
const slash={inputs:[4],value:Buffer.byteLength(JSON.stringify('a\\aa')),values:[0,0,2,12]};
const extended=auditVariables({...revision.plan,holdout:[...revision.plan.holdout,slash]});
assert.deepEqual(extended,trial.backslash.result);
assert.equal(extended.solutions[0].retest,'refuted');
assert.deepEqual(extended.solutions[0].witness,[1,12]);
const plan={version:1,records:[{inputs:[2],value:1},{inputs:[3],value:1}],fields:[]};
const pair={inputs:[4],value:1,values:[]};
const clash=auditVariables({...plan,holdout:[pair,{...pair,value:2}]});
assert.equal(clash.status,'consistent');
assert.deepEqual(clash.solutions,[{fields:[],retest:'refuted',witness:[3,4],testedPairs:1}]);
assert.deepEqual(auditVariables({...plan,records:[...plan.records,{inputs:[2],value:0}]}).solutions,[]);
for (const bad of [null,{},[],{...plan,version:2},{...plan,fields:null},{...plan,extra:1},
  {...plan,records:[]},{...plan,records:Array(129).fill(plan.records[0])},{...plan,holdout:[{...pair,values:[0]}]},
  {...plan,holdout:[{...pair,value:1e9+1}]},{...plan,records:[...plan.records,{inputs:[2,4],value:0}]},
  {...plan,fields:[{name:'id',values:[1,0]},{name:'id',values:[1,1]}]}])
  assert.throws(()=>auditVariables(bad));
const cli=fileURLToPath(new URL('../bin/falsify-skill.mjs',import.meta.url));
const run=(args,input='')=>spawnSync(process.execPath,[cli,'--variables',...args],{encoding:'utf8',input,timeout:12000});
assert.deepEqual(JSON.parse(run(['bytes','--json']).stdout),trial);
assert.match(run(['bytes']).stdout,/quotes \+ extra · survived/);
assert.match(run(['--help']).stdout,/variables/);
assert.deepEqual(JSON.parse(run(['--file','-','--json'],JSON.stringify(initial.plan)).stdout),initial.result);
for (const [args,input] of [[[], ''],[['bytes','other'],''],[['--file','-'],' '], [['--file','-'],'[]'],
  [['--file','-'],JSON.stringify(plan)+' '.repeat(65536)], [['--file','-'],Buffer.from([255])]]) {
  const p=run(args,input);
  assert.equal(p.status,1);
  assert.equal(p.stdout,'');
  assert.ok(p.stderr);
}
console.log('PASS missing variables, fresh conflicts, ignored row IDs, JSON byte challenge and CLI');
