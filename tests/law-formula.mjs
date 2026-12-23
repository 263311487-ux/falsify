import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { compile } from '../evals/paired/laws/formula.mjs';

const source = readFileSync(new URL('../evals/paired/laws/formula.mjs',import.meta.url),'utf8');
const browser = runInNewContext(source.replace(/^export /m,'')+'\ncompile');

for (const parse of [compile,browser]) {
  for (const [formula,expected] of [
    [' x + 2 * y - 1 ',7], ['(x + 2) * y - 1',11], ['x-y-1',-2],
    ['20//3//2',3], ['20%6*2',4], ['20//6%2',1], ['20%6//2',1],
    ['min(20, max(x, y) * abs(1-(x+y)))',12], ['abs((0-x)*y)',6],
    ['\tmin (\nx,\ry) + 20 ',22], ['10*10*10*10*10*10',1000000],
    ['(0-10)*10*10*10*10*10',-1000000], ['(0-x)*0',0], ['(0-6)%3',0],
    ['x'.padEnd(120),2], ['('.repeat(59)+'y'+')'.repeat(59),3],
  ]) assert.equal(parse(formula)(2,3),expected,formula);

  const quotient = parse('(x-10)//y'), remainder = parse('(x-10)%y');
  for (let x=1; x<=12; x++) for (let y=1; y<=12; y++) {
    const q = quotient(x,y), r = remainder(x,y);
    assert.ok(Number.isInteger(q) && Number.isInteger(r) && r>=0 && r<y);
    assert.equal(q*y+r,x-10);
    assert.ok(!Object.is(r,-0) && !Object.is(q,-0));
  }

  for (const bad of [null,{},['x'],1,'',' ','x'.padEnd(121),'é','x\u00a0','x\0','x²',
    'X','xx','xy','2x','x(y)','2 0','01','00','21','1.2','1e1','-1','-x','+y','x+-y',
    'x**y','x/y','x / / y','x///y','x*/y','()','(x','x)','x+','x,y','min(x)','max(x,y,x)',
    'abs(x,y)','abs()','min(,y)','min(x,)','Math.min(x,y)','constructor(x)','x;1','x[0]'])
    assert.throws(()=>parse(bad));

  for (const bad of [undefined,null,NaN,Infinity,0,-1,13,'2',true,1.5]) {
    assert.throws(()=>parse('1')(bad,1));
    assert.throws(()=>parse('x')(1,bad));
  }
  for (const formula of ['x//0','y%(x-x)','1//(x-y)','x%(x-y)','max(1,x%0)'])
    assert.throws(()=>parse(formula)(2,3),/positive divisor/);
  for (const formula of ['10*10*10*10*10*10+1','0-10*10*10*10*10*10-1','20*20*20*20*20*0',
    'min(1,20*20*20*20*20)','abs((0-20)*20*20*20*20)'])
    assert.throws(()=>parse(formula)(2,3),/magnitude/);
}
console.log('PASS bounded integer formulas, signed floor and modulo, grammar and standalone script parity');
