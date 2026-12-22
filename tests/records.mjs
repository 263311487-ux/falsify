import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { scanReport, renderScan } from '../bin/scan.mjs';
import { recordHeaders } from '../bin/records.mjs';
import { verifyDisplay } from '../bin/lean-rate.mjs';

const path = name => fileURLToPath(new URL('../'+name,import.meta.url));
const read = name => readFileSync(path('docs/records/'+name),'utf8');
const orders = read('orders.csv'), draft = read('refunds.md');
const fields = { id: 'ID', outcome: 'refunded' };
const check = (text,data=orders,records=fields,pool) => scanReport(text,undefined,data,pool,records);
const rate = 'Refund rate: 40%';
const lines = { lines:[2,3,4,5,6], positiveLines:[3,5] };
const refund = check(draft);
assert.equal(refund.status,'fail');
assert.equal(refund.results[0].expectedPercent,'40%');
assert.deepEqual(refund.results[0].evidence.records,lines);
assert.equal(check(rate).status,'pass');
assert.equal(check('退款率：2/5（40%）').status,'pass');
const doubled = check('退款率：4/10（40%）').results[0];
assert.deepEqual([doubled.status,doubled.arithmetic,doubled.evidence.match],['fail','pass',false]);
assert.deepEqual(doubled.evidence.records,lines);
assert.equal(scanReport('1/2 (50%)',undefined,undefined,undefined,fields).reason,'records-required');
assert.equal(check('2/5 (40%)').reason,'records-single');
assert.equal(check(rate+'\nAnother: 40%').reason,'records-single');
assert.equal(check(rate,orders,fields,'Refund rate').reason,'records-single');

const data = '\ufeff\n"备注","编号","是否购买","渠道"\r\n"含,逗号","01",是,甲\r\n\n"双""引号",1,否,乙\r\n,"a,b",是,乙';
const config = { id:' 编号 ', outcome:'是否购买', yes:'是', no:'否', group:'渠道' };
assert.deepEqual(recordHeaders(data),['备注','编号','是否购买','渠道']);
const combined = check('甲：100%\n乙：50%\n合计：66.7%',data,config,'合计');
assert.equal(combined.status,'pass');
const total = combined.results[2].evidence;
assert.equal(total.expected,'2/3');
assert.deepEqual(total.pool.parts.map(p => p.records),[
  { lines:[3],positiveLines:[3] }, { lines:[5,6],positiveLines:[6] }
]);
assert.equal(check('甲：100%',data,config).evidenceLine,5);
assert.equal(check('合计：66.7%',data,config,'合计').status,'pass');
assert.equal(check('合计：66.7%\n乙：50%',data,config,'合计').reason,'unused-id');
for (const name of ['overall','OVER ALL','Over-All','over_all']) {
  const r = check('overall: 66.7%',data.replace('乙',name),config,'overall');
  assert.deepEqual([r.reason,r.evidenceLine],['records-total',5]);
}
const duplicate = check('合计：66.7%',data.replace(',"a,b",',', 01 ,'),config,'合计');
assert.deepEqual([duplicate.reason,duplicate.firstLine,duplicate.evidenceLine],['records-duplicate',3,6]);
for (const zh of [true,false]) {
  for (const r of [refund,combined,duplicate,{ ...refund,results:[doubled] }]) {
    const output = renderScan(r,zh);
    assert.doesNotMatch(output,/undefined|A0[1-5]|a,b|编号,|含,逗号/);
    if (r === duplicate) assert.match(output,/6.*3/);
    else assert.match(output,/命中行|Positive lines/);
  }
}
for (const mapping of [null,[],{},'no',{id:'ID'},{...fields,yes:'1'},{...fields,no:'0'},
  {...fields,yes:'yes',no:' yes '},{...fields,extra:'x'},{...fields,id:'refunded'},
  {...fields,group:' ID '},{...fields,group:''},{...fields,outcome:'a'.repeat(129)}])
  assert.equal(check(rate,orders,mapping).reason,'records-mapping');
assert.equal(check(rate,orders,{...fields,id:'id'}).reason,'records-column');
const ambiguous = 'ID,note\tID\trefunded\tdetail,refunded\na,x\ta\t1\ty,0\nb,x\tb\t1\ty,0';
assert.equal(check('Refund rate: 100%',ambiguous).reason,'records-header');
assert.equal(check('Rate: 100%','ID\trefunded\t"last, first"\na\t1\t"Jane, Doe"').status,'pass');
assert.equal(check('Rate: 100%','ID,refunded,"a\tb"\na,1,extra').status,'pass');
assert.equal(check(rate,'ID,refunded\na,refunded\nID,refunded\nb,no',
  {...fields,yes:'refunded',no:'no'}).reason,'records-repeated-header');
for (const header of ['ID','ID,','ID,refunded, ID','"ID",refunded,"bad','ID,refunded,'+'x'.repeat(129),
  Array.from({length:65},(_,i)=>'x'+i).join(',')]) {
  assert.deepEqual(recordHeaders(header),[]);
  assert.equal(check(rate,header+'\na,1').reason,'records-header');
}
for (const [source,reason,n] of [
  ['','empty-evidence'],['ID,refunded','empty-evidence'],
  ['ID,refunded\n ,1','records-id',2],['ID\trefunded\n\t','records-id',2],
  ['ID,refunded\nx,1\nx,0','records-duplicate',3],
  ['ID,refunded\nx,','records-outcome',2],['ID,refunded\nx,01','records-outcome',2],
  ['ID,refunded\nx,1\n\nz,unknown','records-outcome',4],
  ...['a,1,','a','"a""b,0','a"b"c,1','"a\nb",1'].map(row=>['ID,refunded\n'+row,'records-row',2])
]) {
  const r = check(rate,source);
  assert.deepEqual([r.status,r.reason,r.evidenceLine,r.results.length],['incomplete',reason,n,0]);
}
const many = 'ID,refunded,grp\n'+Array.from({length:2000},(_,i)=>i+',0,G'+i%11).join('\n');
assert.equal(check(rate,many+'\nextra,0,G1').reason,'records-limit');
assert.equal(scanReport('Total: 0%',()=>assert.fail('limit before proof'),many,'Total',{...fields,group:'grp'}).reason,'pool-limit');
assert.ok(renderScan(check('Total: 0%',many),false).length < 500);

const cli = path('bin/falsify-skill.mjs');
function run(args,status,real=false) {
  const r = spawnSync(process.execPath,[cli,...args],{encoding:'utf8',windowsHide:true,timeout:60000,
    env:real ? process.env : {...process.env,FALSIFY_LEAN:cli+'.missing'}});
  if (r.error) throw r.error;
  assert.equal(r.status,status,r.stderr || r.stdout.slice(0,500));
  return r;
}
const source = ['--evidence',path('docs/records/orders.csv')];
const flags = ['--records','--id','ID','--outcome','refunded'];
const args = ['--scan',...source,...flags,'--json'];
assert.deepEqual(JSON.parse(run([...args,rate],0).stdout).results[0].evidence.records,lines);
assert.equal(JSON.parse(run([...args,'--file',path('docs/records/refunds.md')],1).stdout).status,'fail');
assert.equal(JSON.parse(run([...args,rate,'--yes','Y','--no','N'],2).stdout).reason,'records-outcome');
assert.equal(JSON.parse(run([...args,rate,'--lean'],2).stdout).results[0].reason,'lean-unavailable');
for (const bad of [['--check',...source,...flags],['--scan',...flags],['--scan',...source,'--id','ID'],
  ['--scan',...source,'--records'],...['--records','--id ID','--outcome refunded','--group','--yes Y',
    '--no N','--pool total','--group ID','--yes Y --no Y'].map(s=>[...args,...s.split(' ')])])
  assert.match(run(bad,1).stderr,/--/);

const real = process.argv.includes('--real');
if (real) {
  const proof = JSON.parse(run([...args,'--lean',draft],1,true).stdout).results[0].evidence.proof;
  assert.equal(proof.verdict,'refuted');
  assert.equal(proof.formula,'2/5 → 50%');
  assert.doesNotMatch(proof.source,/A01|refunded|sorry|native_decide|^axiom /m);
  const pooled = scanReport('合计：66.7%',verifyDisplay,data,'合计',config);
  assert.equal(pooled.status,'pass');
  const sum = pooled.results[0].evidence.proof;
  assert.deepEqual(sum.terms,['1/1','1/2']);
  assert.match(sum.source,/1 \+ 2/);
}
console.log('PASS raw records, mapping, strict coverage, privacy, CLI'+(real?' and Lean 4.':'.'));
