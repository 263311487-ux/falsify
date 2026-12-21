// All channels get at least p/q. The remaining mass can go to any channel.
import { readFileSync } from 'node:fs';
import { fraction, display } from './decomposition.mjs';

const ratio = (n,d) => fraction(n,d).join('/');
const unpack = x => x.split('/').map(BigInt);
const sum = numbers => numbers.reduce((a,b) => a+b, 0n);
const dot = (weights, values) => sum(weights.map((w,i) => w*values[i]));

export function parseFloor(numerator, denominator, count) {
  if (numerator.length > 400 || denominator.length > 400) return { reason: 'floor-too-long' };
  const [p,q] = [BigInt(numerator),BigInt(denominator)];
  if (!q) return { reason: 'invalid-floor' };
  if (p*BigInt(count) > q) return { reason: 'infeasible-floor' };
  return { floor: ratio(p,q), raw: [p,q] };
}

export function weightBounds(rows, { floor, raw }, claim) {
  const [p,q] = unpack(floor);
  const denominator = rows.reduce((acc, { counts: [,b,,d] }) => acc*b*d, 1n);
  const before = rows.map(({ counts: [a,b] }) => a*(denominator/b));
  const after = rows.map(({ counts: [,,c,d] }) => c*(denominator/d));
  const delta = after.map((n,i) => n-before[i]);
  const remainder = q - BigInt(rows.length)*p;

  function extreme(less) {
    let index = 0;
    for (let i=1; i<delta.length; i++) if (less(delta[i],delta[index])) index = i;
    const weights = rows.map((_,i) => i === index ? p+remainder : p);
    const old = dot(weights,before), current = dot(weights,after);
    const point = {
      weights: rows.map(({ label },i) => ({ label, value: ratio(weights[i],q) })),
      comparison: {
        old: ratio(old,q*denominator), new: ratio(current,q*denominator),
        trend: current > old ? 'up' : current < old ? 'down' : 'equal',
      },
      change: ratio(current-old,q*denominator),
    };
    return { index, weights, old, current, point };
  }
  const minimum = extreme((a,b) => a < b), maximum = extreme((a,b) => a > b);
  const failure = [minimum, maximum].find(v => v.point.comparison.trend !== claim);
  return {
    bounds: { floor, minimum: minimum.point, maximum: maximum.point },
    proofData: { p, q, raw, denominator, before, after, minimum, maximum, failure },
  };
}

// Generate closed equalities connecting the raw inputs to a common denominator,
// both feasible extremizers, the displayed reduced fractions and signed changes.
// Pin the first operand of each closed comparison. Leaving all numerals
// polymorphic makes type inference dominate a six-channel certificate.
const nat = x => '(' + x + ' : Nat)';
const add = xs => xs.join(' + ');
const linear = (ws, values) => add(ws.map((w,i) => w + ' * ' + values[i]));
function pointFacts(v, data) {
  const { p,q,denominator,before,after } = data;
  const { old,current,weights,point } = v;
  const same = (numerator, value) => {
    const [a,b] = unpack(value);
    return nat(0) + ' < ' + b + ' ∧ ' + nat(numerator) + ' * ' + b + ' = ' + a + ' * (' + q + ' * ' + denominator + ')';
  };
  const [n,d] = unpack(point.change);
  const typed = [nat(weights[0]), ...weights.slice(1)];
  return [
    add(typed) + ' = ' + q,
    ...weights.map((w,i) => {
      const [a,b] = unpack(point.weights[i].value);
      return nat(p) + ' ≤ ' + w + ' ∧ ' + nat(0) + ' < ' + b + ' ∧ ' + nat(w) + ' * ' + b + ' = ' + a + ' * ' + q;
    }),
    linear(typed,before) + ' = ' + old, linear(typed,after) + ' = ' + current,
    nat(current) + ' ' + { up: '>', down: '<', equal: '=' }[point.comparison.trend] + ' ' + old,
    same(old, point.comparison.old), same(current, point.comparison.new),
    nat(0) + ' < ' + d + ' ∧ (' + current + ' : Int) * ' + d + ' = ' + old + ' * ' + d +
      ' + (' + n + ') * (' + q + ' * ' + denominator + ')',
  ].join(' ∧\n      ');
}

// For the upper bound, swap old and new and bound the negative change from below.
function side(data, ws, reverse) {
  const { p,q } = data;
  const v = reverse ? data.maximum : data.minimum;
  const [a,b] = reverse ? [data.after,data.before] : [data.before,data.after];
  const [E,F] = reverse ? [v.current,v.old] : [v.old,v.current];
  const c = a[v.index], d = b[v.index];
  const terms = ws.map((w,i) => {
    const z = b[i]+c-a[i]-d;
    return '(boundStep ' + [p,q,'W',w,a[i],b[i],c,d,z].join(' ') + ' h' + i + ' (by decide))';
  });
  const merged = terms.reduce((left,right) =>
    '(boundJoin _ _ _ _ _ _ _ _ _ _ _ _ _ ' + left + '\n      ' + right + ')');
  const command = 'boundFinish _ _ _ _ _ _ _ _ ' + E + ' ' + F + ' ' + merged + ' (by decide)';
  const expr = values => '(' + linear(ws,values) + ')';
  const goal = q + ' * ' + expr(a) + ' + W * ' + F + ' ≤ ' + q + ' * ' + expr(b) + ' + W * ' + E;
  return { goal, command };
}

export function boundsSource(table, source, base, prelude, symbol) {
  const { p,q,denominator,before,after,minimum,maximum,failure } = table.proofData;
  const ws = table.rows.map((_,i) => 'w' + i);
  const scaled = table.rows.flatMap(({ counts: [a,b,c,d] }, i) => [
    nat(before[i]) + ' * ' + b + ' = ' + a + ' * ' + denominator,
    nat(after[i]) + ' * ' + d + ' = ' + c + ' * ' + denominator,
  ]);
  const [rawP,rawQ] = table.proofData.raw;
  const concrete = [
    '(' + base + ')',
    '(' + [
      nat(0) + ' < ' + rawQ, nat(rawP) + ' * ' + q + ' = ' + p + ' * ' + rawQ,
      nat(0) + ' < ' + denominator, nat(0) + ' < ' + q, nat(ws.length) + ' * ' + p + ' ≤ ' + q,
      ...scaled,
    ].join(' ∧\n    ') + ')',
    '(' + pointFacts(minimum,table.proofData) + ')', '(' + pointFacts(maximum,table.proofData) + ')',
  ].join(' ∧\n    ');
  const conditions = ['0 < W', ...ws.map(w => p + ' * W ≤ ' + q + ' * ' + w)];
  const prefix = '∀ ' + ws.join(' ') + ' : Nat, let W := ' + add(ws) + '; ' +
    conditions.join(' → ') + ' →\n      ';
  const compare = weights => linear(weights,after) + ' ' + symbol + ' ' + linear(weights,before);
  const lo = side(table.proofData,ws,false), hi = side(table.proofData,ws,true);
  const bounds = lo.goal + ' ∧\n      ' + hi.goal;
  const statement = '(' + concrete + ') ∧\n    (' + prefix + bounds +
    (failure ? ') ∧\n    ¬ (' + prefix + compare(ws) : ' ∧\n      ' + compare(ws)) + ')';
  const proof = [
    'constructor', '· exact ⟨by decide, by decide, by decide, by decide⟩',
    ...(failure ? ['constructor'] : []),
    '· intro ' + ws.join(' ') + ' W hw ' + ws.map((_,i) => 'h' + i).join(' '),
    '  have lo := ' + lo.command,
    '  have hi := ' + hi.command,
  ];
  if (failure) {
    proof.push('  exact ⟨lo, hi⟩',
      '· intro rule',
      '  have observed := rule ' + failure.weights.join(' ') + ' (by decide)'.repeat(ws.length+1),
      '  exact (by decide : Not (' + compare(failure.weights) + ')) observed');
  } else {
    const result = symbol === '=' ? 'Eq.symm (boundEqual _ _ _ _ _ _ lo hi (by decide))' :
      'boundStrict _ _ _ _ _ _ ' + (symbol === '>' ? 'lo' : 'hi') + ' (by decide) hw';
    proof.push('  exact ⟨lo, hi, ' + result + '⟩');
  }
  const lemmas = readFileSync(new URL('./WeightBounds.lean', import.meta.url),'utf8');
  return source(statement, proof.join('\n  '), prelude + lemmas + '\n\n');
}

export function renderBounds(result, zh) {
  const { minimum, maximum } = result.bounds;
  const describe = point => point.weights.map(w => w.label + ' ' + w.value).join(zh ? '、' : ', ');
  const extreme = point => display(point.change,true) + (zh ? ' 个百分点 · ' : ' pp · ') + describe(point);
  const lines = [
    zh ? '固定渠道内转化率，检验所有满足下限的共同有理占比。' :
      'Channel rates are fixed across all common rational mixes satisfying the floor.',
    (zh ? '最小变化 ' : 'Minimum change ') + extreme(minimum),
    (zh ? '最大变化 ' : 'Maximum change ') + extreme(maximum),
  ];
  if (result.counterexample) {
    const { comparison } = result.counterexample;
    const before = display(comparison.old), after = display(comparison.new);
    const trend = zh ? { up: '上升', equal: '持平', down: '下降' }[comparison.trend] : comparison.trend;
    const rounded = before === after && comparison.trend !== 'equal';
    const note = rounded ? (zh ? '（显示值经舍入）' : ' (rounded percentages)') : '';
    lines.push((zh ? '反例 · ' : 'Counterexample · ') + describe(result.counterexample) +
      ' · ' + before + '% → ' + after + '% · ' + trend + note);
  }
  return lines;
}
