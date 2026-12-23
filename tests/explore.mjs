import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { explore, challenge } from '../bin/explore.mjs';

const path = name => fileURLToPath(new URL('../docs/explore/'+name+'.json',import.meta.url));
const read = name => JSON.parse(readFileSync(path(name)));
const alarm = read('alarm');
const {tests:[echo,ref,rep]} = alarm;
const observe = (value, control='pass', test='reference') => ({test,value,control});
const replay = (...observations) => explore({...alarm,observations});
const before = JSON.stringify(alarm);
const start = replay();
assert.equal(start.status,'open');
assert.equal(start.next,'reference');
assert.deepEqual(start.target,{decision:'unknown',next:'reference',dependencies:[]});
assert.deepEqual(start.ranking.map(t => [t.id,t.guaranteed,t.possible,t.reason]),
  [['reference',1,1,'separates'],['repeat',1,1,'separates'],['reread',0,0,'shared-source']]);
const simulate = (...tests) => explore({ ...alarm, target:undefined, tests });
const model = (...tests) => {
  const {target,...plain} = alarm;
  return explore({...plain,tests});
};
assert.throws(() => simulate(echo)); // Only JSON values. Omit optional fields.
assert.equal(model(echo).status,'indistinguishable');
assert.equal(model({...rep,cost:2},ref).next,'repeat');
const overlap = {...ref,predictions:{accurate:[78,80],low:[80,82]}};
assert.deepEqual(model(overlap).ranking[0],{id:'reference',guaranteed:0,possible:1,cost:2,eligible:true,reason:'partial'});
assert.equal(model({...overlap,cost:1},rep).next,'repeat');
assert.equal(model({...ref,predictions:{accurate:['A','B'],low:['B','A']}}).next,null);
const cache = read('cache');
assert.deepEqual(explore(cache).remaining,['cache']);
assert.equal(explore({...cache, observations:[observe('third','pass','bypass')]}).status,'conflict');
assert.deepEqual(replay(observe([79,79],'pass','reread')).remaining,start.remaining);
for (const [value,control,reason] of [[null,'pass','missing'],[[81,81],'fail','failed-control'],[[81,81],'unknown','unknown-control']]) {
  const r = replay(observe(value,control));
  assert.deepEqual(r.remaining,start.remaining);
  assert.equal(r.next,'repeat');
  assert.equal(r.target.decision,'unknown');
  assert.equal(r.history[0].reason,reason);
}
for (const [value,decision,status] of [
  [[78.8,79.2],'below','narrowed'],[[79,80],'unknown','narrowed'],[[80,80],'reached','conflict'],
  [[80.8,81.2],'reached','narrowed'],[[79,81],'unknown','open'],[[83,84],'reached','conflict']
]) {
  const report = replay(observe(value));
  assert.equal(report.status,status);
  assert.equal(report.target.decision,decision);
  assert.equal(report.target.next,decision === 'unknown' ? 'repeat' : null);
}
const a = read('independent'), b = observe([81,81],'pass','repeat');
assert.deepEqual(replay(a).dependencies,['probe']);
assert.deepEqual(replay(a,b).dependencies,[]);
assert.deepEqual(replay(a,b).target.dependencies,[]);
const withdrawn = replay(a,read('withdraw'));
assert.deepEqual(withdrawn.history.map(o => o.reason),['invalid-source','withdrawn']);
assert.deepEqual(withdrawn.remaining,start.remaining);
assert.equal(withdrawn.target.decision,'unknown');
assert.equal(withdrawn.next,'repeat');
assert.deepEqual(replay(a,b,read('withdraw')).dependencies,['second']);
const copies = {...alarm,tests:[ref,{...rep,source:'probe'}]};
assert.deepEqual(explore({...copies,observations:[a,b]}).dependencies,['probe']);
assert.deepEqual(explore({...copies,observations:[a,{...b,control:'fail'}]}).remaining,start.remaining);
const joint = {...alarm,tests:[overlap,{...overlap,id:'repeat',source:'second'}]};
const clash = explore({...joint,observations:[observe([78,78]),{...b,value:[79,79]}]});
assert.deepEqual(clash.remaining,[]);
assert.deepEqual(clash.dependencies,['probe','second']);
assert.deepEqual(clash.target,{decision:'inconsistent',next:null,dependencies:['probe','second']});
const point = explore({...joint,observations:[observe([80,80])]});
assert.equal(point.status,'indistinguishable');
assert.equal(point.target.decision,'reached');
const audit = challenge(alarm);
assert.deepEqual(audit.pairs,[{left:'accurate',right:'low',separating:['reference','repeat'],
  partial:[],sources:['probe','second']}]);
assert.deepEqual(audit.failures,[]);
assert.equal(audit.checks,23);
assert.deepEqual(challenge({...alarm,observations:[a]}),audit);
assert.deepEqual(challenge(copies).pairs[0].sources,['probe']);
assert.equal(challenge(cache).failures.length,0);
assert.deepEqual(challenge(joint).pairs[0].partial,['reference','repeat']);
const blind = {...cache,tests:[cache.tests[0]],observations:[]};
assert.deepEqual(challenge(blind).pairs[0],{left:'cache',right:'origin',separating:[],partial:[],sources:[]});
assert.equal(JSON.stringify(alarm),before);
const invalid = [
  null, {}, {...alarm,version:2}, {...alarm,question:' '}, {...alarm,hypotheses:alarm.hypotheses.slice(1)},
  {...alarm,extra:false}, {...alarm,tests:[]}, {...alarm,tests:[echo,ref,ref]}, {...alarm,tests:[echo,ref,{...rep,source:'sensor'}]},
  {...alarm,tests:[echo,ref,{...rep,cost:0}]}, {...alarm,tests:[echo,ref,{...rep,id:'not ok'}]},
  {...alarm,tests:[echo,ref,overlap]}, {...alarm,tests:[echo,ref,{...rep,predictions:overlap.predictions}]},
  {...alarm,target:{tests:['reread'],atLeast:80}}, {...alarm,target:{tests:['reference','reference'],atLeast:80}},
  {...alarm,target:{tests:['reference'],atLeast:Infinity}}, {...alarm,target:{tests:['reference'],atLeast:2**53}},
  ...[[a,a],[read('withdraw')],[a,read('withdraw'),read('withdraw')],[observe([3,2])],[observe([1])],
    [observe([2**53,2**53])],[observe([NaN,NaN])],[observe('81')],[{...a,path:'private'}],
    [observe([81,81],'yes')],[observe([0,0],'pass','bad')]].map(observations => ({...alarm,observations})),
  ...[{accurate:[1,2],low:['a']},{accurate:[2**53,2**53],low:[1,2]},{accurate:['a','a'],low:['b']},
    {accurate:['a'],low:[' ']},{accurate:[1,2],other:[0,1]}].map(predictions =>
      ({...cache,tests:[{...ref,predictions}],observations:[]})),
  {...cache,tests:Array.from({length:32},(_,i)=>({...ref,id:'q'+i,
    predictions:{cache:Array.from({length:32},(_,j)=>'长'.repeat(90)+j),origin:['b']}})),observations:[]}
];
for (const p of invalid) assert.throws(() => explore(p));

const cli = fileURLToPath(new URL('../bin/falsify-skill.mjs',import.meta.url));
function call(args, code, input='', bad=false) {
  const r = spawnSync(process.execPath,[cli,'--explore',...args],{
    encoding:'utf8', input:typeof input === 'object' && !Buffer.isBuffer(input) ? JSON.stringify(input) : input,
    timeout:10000, windowsHide:true
  });
  assert.equal(r.error,undefined);
  assert.equal(r.status,code,r.stderr || r.stdout);
  if (bad) {
    assert.equal(r.stdout,'');
    assert.ok(r.stderr);
    return;
  }
  assert.equal(r.stderr,'');
  return r.stdout.startsWith('{') ? JSON.parse(r.stdout) : r.stdout;
}
assert.match(call([],2),/Next observation · reference/);
assert.deepEqual(call(['template'],0),alarm);
assert.deepEqual(call(['--json','--file','-'],2,alarm),start);
assert.deepEqual(call(['--file',path('cache'),'--json'],0),explore(cache));
const incomplete = call(['--file','-','--json'],2,{...alarm,observations:[observe([79,80])]});
assert.equal(incomplete.status,'narrowed');
assert.equal(incomplete.target.decision,'unknown');
const snap = call(['freeze',path('alarm')],0);
assert.deepEqual(call(['challenge','-'],0,snap),audit);
assert.deepEqual(call(['challenge','-'],2,blind),challenge(blind));
const first = call(['append','-',path('independent')],0,snap);
const back = call(['append','-',path('withdraw')],0,first);
const show = (file,code) => call(['--file','-','--json'],code,file);
assert.equal(show(back,2).target.decision,'unknown');
assert.equal(show(first,0).target.decision,'reached');
const conflict = call(['append','-',path('unexpected')],0,snap);
assert.equal(show(conflict,1).target.decision,'reached');
const revision = call(['revise','-',path('fresh')],0,conflict);
assert.equal(show(revision,2).next,'heldout');
const retest = call(['append','-',path('heldout')],0,revision);
assert.deepEqual(retest.rounds[0],conflict.rounds[0]);
assert.deepEqual(show(retest,0).rounds.map(r => [r.status,r.remaining]),[['conflict',[]],['narrowed',['persistent']]]);
assert.match(call(['--file','-'],0,retest),/Round 1 · conflict · reached/);
for (const [args,input] of [
  [['freeze',path('cache')]], [['--file','-'],'{'], [['--file','-'],''], [['--file','-'],Buffer.from([255])],
  [['--file','-'],' '.repeat(65537)], [['--trial']], [['--json','--json']], [['--file']], [['--file','--json']],
  [['append','-','-']], [['append','-',path('ambiguous')],first], [['revise','-',path('fresh')],snap],
  [['revise','-',path('alarm')],first], [['revise','-',path('cache')],first],
  [['--file','-'],{...first,rounds:[alarm]}], [['append','-',path('unexpected')],{...snap,sha256:'different'}]
]) call(args,1,input,true);
console.log('PASS exploration, direct bounds, joint readings, retractions, choices, snapshots and fresh round');
