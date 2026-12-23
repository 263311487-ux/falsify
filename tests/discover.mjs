import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { discover } from '../bin/discover.mjs';
import { chooseObservation } from '../bin/discover-choice.mjs';

const base = {version:1,prefix:[1,2,4,8,16],horizon:6,events:[]};
const obs = (index,value,source='probe'+index,extra={}) =>
  ({index,value,source,control:'pass',independent:true,...extra});
const replay = (...events) => discover({...base,events});
const seed = replay();
assert.deepEqual(seed.remaining,['H1','H2']);
assert.equal(seed.status,'open');
assert.equal(seed.purpose,'distinguish');
assert.deepEqual(seed.candidates.map(h=>h.predictions[6]),['32','31']);
assert.equal(seed.candidates[0].aliases.length,1);
assert.deepEqual(seed.witness,{index:6,first:'31',alternative:'32'});
assert.deepEqual(seed.ranking[0],{index:6,guaranteed:1,possible:1});
assert.equal(chooseObservation(seed,11,true),6);

const controls = [
  [obs(6,31,'same',{independent:false}),'shared-source'],
  [obs(6,31,'test',{control:'fail'}),'failed-control'],
  [obs(6,31,'test',{control:'unknown'}),'unknown-control'],
  [obs(6,null),'missing']
];
for (const [e,reason] of controls) {
  const s = replay(e);
  assert.equal(s.history[0].reason,reason);
  assert.deepEqual(s.remaining,seed.remaining);
  assert.equal(s.confirmed,0);
  assert.equal(s.next,7);
}
assert.equal(discover({...base,horizon:1,events:[obs(6,null)]}).status,'indistinguishable');
const match = obs(6,'32');
const keep = replay(match);
assert.deepEqual(keep.remaining,['H1']);
assert.equal(keep.confirmed,1);
assert.deepEqual(keep.dependencies,['probe6']);
assert.deepEqual(replay(obs(6,31)).remaining,['H2']);
assert.equal(keep.purpose,'retest');
assert.equal(chooseObservation(keep,11),7);
assert.equal(chooseObservation(keep,9,true),9);
assert.equal(chooseObservation(keep,6,true),null);
const withdrawn = {withdraw:'probe6'};
for (const last of [withdrawn,obs(7,64,'probe6',{control:'fail'})]) {
  const reopened = replay(match,last);
  assert.deepEqual(reopened.remaining,seed.remaining);
  assert.equal(reopened.history[0].reason,'invalid-source');
  assert.equal(reopened.confirmed,0);
}
const sameSource = replay(match,obs(7,64,'probe6'));
assert.deepEqual(sameSource.sources,['probe6']);
assert.equal(sameSource.confirmed,2);
assert.deepEqual(replay(match,obs(7,64)).dependencies,[]);
assert.deepEqual(replay(match,obs(7,64),withdrawn).remaining,['H1']);

// A skipped position can be more informative. A sparse reading is never
// promoted to a contiguous term or to a fresh check of the revised model.
const skip = discover({...base,prefix:[0,0,1,2]});
assert.equal(skip.next,6);
assert.equal(skip.ranking[0].guaranteed,4);
assert.equal(skip.ranking[skip.ranking.length-1].guaranteed,3);
const bad = obs(6,33), expand = {expand:true}, fresh = obs(7,69);
assert.equal(replay(bad).status,'conflict');
assert.equal(replay(bad).canExpand,true);
assert.equal(chooseObservation(replay(bad),11,true),null);
const revised = replay(bad,expand);
assert.deepEqual(revised.prior.candidates,seed.candidates);
assert.equal(revised.prior.status,'conflict');
assert.equal(revised.fitThrough,6);
assert.equal(revised.candidates[0].predictions[7],'69');
assert.equal(revised.confirmed,0);
assert.equal(chooseObservation(revised,11,true),7);
assert.equal(replay(bad,expand,fresh).confirmed,1);
assert.equal(replay(bad,fresh,expand).confirmed,0);
const sparse = replay(obs(8,141),bad,expand);
assert.equal(sparse.fitThrough,6);
assert.equal(sparse.confirmed,0);
assert.deepEqual(sparse.refitSources,['probe8','probe6']);
assert.equal(replay(obs(8,142),bad,expand).status,'conflict');
const lost = replay(bad,expand,fresh,withdrawn);
assert.equal(lost.history[1].reason,'invalid-expansion');
assert.equal(lost.expanded,false);
assert.equal(lost.status,'conflict');
assert.equal(lost.canExpand,false);
assert.equal(replay(bad,expand,withdrawn).status,'open');
assert.equal(replay(obs(6,'9'.repeat(60))).canExpand,false);
assert.equal(replay(obs(6,'-9007199254740993')).witness.first,'-54043195528446087');
const mod = {...base,prefix:[11,18,25,32,39,46],events:[obs(7,3),expand,obs(8,10)]};
const wrapped = discover(mod);
assert.equal(wrapped.candidates.find(h=>h.family==='modular').predictions[12],'38');
assert.equal(wrapped.confirmed,1);
const outside = {...base,prefix:[9,10,0,1,2,3,4,5,6]};
assert.equal(discover(outside).status,'unsupported');
assert.equal(discover({...outside,events:[expand]}).candidates[0].family,'modular');
assert.deepEqual(replay(),seed);

for (const delta of [
  {version:2},{prefix:[1,2]},{prefix:[1,2,null]},{prefix:[1,2,1e9+1]},
  {prefix:Array(17).fill(0)},{horizon:0},{horizon:9},{events:null},{extra:0},
  {events:[obs(6,1.1)]},{events:[obs(6,Number.MAX_SAFE_INTEGER+1)]},
  ...['-0','+1','00','3.0','1e3','3'.repeat(61),''].map(v=>({events:[obs(6,v)]})),
  {events:[obs(6,31,'bad source')]},{events:[obs(5,16)]},{events:[obs(12,0)]},
  {events:[match,match]},{events:[match,obs(7,64,'probe6',{independent:false})]},
  {events:[withdrawn]},{events:[match,withdrawn,withdrawn]},
  {events:[expand]},{events:[bad,expand,expand]},{events:[{expand:1}]},
  {events:[bad,expand],horizon:1},{events:[null]},{events:[obs(6,31,'a',{extra:1})]}
]) {
  assert.throws(()=>discover({...base,...delta}));
}

const local = path => fileURLToPath(new URL('../'+path,import.meta.url));
function cli(code,args,input='') {
  const r = spawnSync(process.execPath,[local('bin/falsify-skill.mjs'),'--discover',...args],
    {input,encoding:'utf8',timeout:15000});
  assert.equal(r.error,undefined);
  assert.equal(r.status,code,r.stderr || r.stdout);
  if (r.stderr) assert.ok(code===1 && !r.stdout);
  return r.stdout;
}
const fromStdin = (code,plan,...args) =>
  JSON.parse(cli(code,['--file','-','--json',...args],JSON.stringify(plan)));
assert.match(cli(0,['--help']),/--discover/);
assert.match(cli(2,[]),/→ 32[\s\S]*→ 31/);
assert.deepEqual(JSON.parse(cli(0,['template'])),base);
assert.match(cli(0,['bytes']),/100 \/ 292 \/ 293 \/ 293/);
assert.equal(JSON.parse(cli(0,['bytes','--json'])).ascending.state.status,'unsupported');
assert.equal(cli(1,['bytes','--far']),'');
assert.equal(JSON.parse(cli(2,['--json','-1, -2, -4'])).confirmed,0);
assert.equal(JSON.parse(cli(2,['--json','0,0,1,2'])).selected,6);
assert.equal(fromStdin(2,outside).status,'unsupported');
const far = fromStdin(0,{...base,events:[match]},'--far');
assert.deepEqual([far.next,far.selected,far.witness.index],[7,11,11]);
assert.deepEqual(far.matchSources,['probe6']);
const linear = {...base,prefix:[1,2,3,4,5],events:[obs(6,6)]};
assert.deepEqual(fromStdin(0,linear).dependencies,[]);
assert.equal(fromStdin(2,{...linear,events:[...linear.events,withdrawn]}).confirmed,0);

let plan = base;
for (const [name,code,status,count] of [
  ['outside',1,'conflict',0],['expand',2,'narrowed',0],
  ['check69',0,'narrowed',1],['withdraw',1,'conflict',0]
]) {
  plan = JSON.parse(cli(0,['append','-',local('docs/discover/'+name+'.json')],JSON.stringify(plan)));
  const result = fromStdin(code,plan);
  assert.deepEqual([result.status,result.confirmed],[status,count]);
}
for (const args of [['--file'],['--json','--json'],['--far','--far'],['--bogus'],['--file','--json'],
  ['1,,2,3'],['1,2,3','4,5,6'],['--file',local('docs/discover/demo.json'),'1,2,3'],
  ['append','-','-'],['append','-'],['template','--far']]) assert.equal(cli(1,args),'');
for (const input of ['',Buffer.from([0xff]),'{}',' '.repeat(65537),'{'])
  assert.equal(cli(1,['--file','-'],input),'');
console.log('PASS discovery forecasts, controls, source withdrawal, bounded refit, retest and CLI');
