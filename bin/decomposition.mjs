// All rates and changes are signed fractions. Only round at the display boundary.
export function fraction(n, d) {
  let a = n < 0n ? -n : n, b = d;
  while (b) [a,b] = [b,a % b];
  return [n / a, d / a];
}

const plus = ([a,b], [c,d]) => fraction(a*d + c*b, b*d);
const minus = ([a,b], [c,d]) => fraction(a*d - c*b, b*d);
const mean = (x, y) => {
  const [n,d] = plus(x,y);
  return fraction(n, 2n*d);
};

export function decompose(rows, [a,b,c,d]) {
  const oldRate = [a,b], newRate = [c,d];
  let newAtOld = [0n,1n], oldAtNew = [0n,1n];
  for (const { counts: [p,q,r,s] } of rows) {
    newAtOld = plus(newAtOld, [q*r,b*s]);
    oldAtNew = plus(oldAtNew, [s*p,d*q]);
  }
  // Average the two possible orders of changing channel rates and traffic shares.
  const within = mean(minus(newAtOld, oldRate), minus(newRate, oldAtNew));
  const mix = mean(minus(oldAtNew, oldRate), minus(newRate, newAtOld));
  return {
    newAtOldShares: newAtOld.join('/'), oldAtNewShares: oldAtNew.join('/'),
    within: within.join('/'), mix: mix.join('/'), total: minus(newRate, oldRate).join('/'),
  };
}

// Unreduced integer pairs avoid truncated division and subtraction on Nat.
// The theorem checks positivity of both denominators in every equality.
export const fractionPrelude = `private abbrev Rate := Int × Int
private def add (p q : Rate) : Rate := (p.1*q.2 + q.1*p.2, p.2*q.2)
private def sub (p q : Rate) : Rate := (p.1*q.2 - q.1*p.2, p.2*q.2)
private def mul (p q : Rate) : Rate := (p.1*q.1, p.2*q.2)
private abbrev same (p q : Rate) : Prop :=
  0 < p.2 ∧ 0 < q.2 ∧ p.1*q.2 = q.1*p.2

`;

// All terms come from normalized counts. No channel labels enter the certificate.
export function decompositionFacts({ rows, totals, evidence }, goals) {
  const [,b,,d] = totals;
  const { pooled, decomposition: split } = evidence;
  const sum = terms => terms.reduce((left,right) => '(add ' + left + ' ' + right + ')');
  const newAtOld = sum(rows.map(({ counts: [,q,r,s] }) => '(mul (' + q + ',' + b + ') (' + r + ',' + s + '))'));
  const oldAtNew = sum(rows.map(({ counts: [p,q,,s] }) => '(mul (' + s + ',' + d + ') (' + p + ',' + q + '))'));
  const term = (name, ratio) => 'let ' + name + ' : Rate := (' + ratio.replace('/', ',') + ')';
  return '(' + [
    term('oldRate', pooled.old), term('newRate', pooled.new),
    term('newAtOld', split.newAtOldShares), term('oldAtNew', split.oldAtNewShares),
    term('within', split.within), term('mix', split.mix), term('total', split.total),
    'same newAtOld ' + newAtOld + ' ∧',
    'same oldAtNew ' + oldAtNew + ' ∧',
    'same within (mul (1,2) (add (sub newAtOld oldRate) (sub newRate oldAtNew))) ∧',
    'same mix (mul (1,2) (add (sub oldAtNew oldRate) (sub newRate newAtOld))) ∧',
    'same total (sub newRate oldRate) ∧',
    'same total (add within mix) ∧',
    goals.join(' ∧\n     ') + ')',
  ].join('\n     ');
}

export function display(ratio, signed = false) {
  const [n,d] = ratio.split('/').map(BigInt);
  const abs = n < 0n ? -n : n;
  const rounded = (abs * 10000n + d/2n) / d;
  if (rounded === 0n && abs) return n < 0n ? '(-0.01, 0)' : '(0, 0.01)';
  if (rounded === 10000n && abs < d) return n < 0n ? '(-100, -99.99)' : '(99.99, 100)';
  const sign = n < 0n ? '−' : signed && n ? '+' : '';
  return sign + String(Number(rounded) / 100);
}

export function renderDecomposition(split, zh, example = false) {
  const { newAtOldShares, oldAtNewShares, within, mix, total } = split;
  const heading = example ? (zh ? '反例变化分解（百分点）' : 'Counterexample change (pp)') :
    (zh ? '实际变化分解（百分点）' : 'Observed change (pp)');
  const changes = [within, mix, total].map(x => display(x, true));
  return [
    (zh ? '按旧版占比重算新版 ' : 'New rates at old shares ') + display(newAtOldShares) + '%  ·  ' +
      (zh ? '按新版占比重算旧版 ' : 'Old rates at new shares ') + display(oldAtNewShares) + '%',
    heading + (zh ? '· 渠道内 ' : ' · Within channels ') + changes[0] +
      (zh ? '  流量结构 ' : '  Traffic mix ') + changes[1] + (zh ? '  合计 ' : '  Total ') + changes[2],
    zh ? '两种计算顺序取平均。显示值可能有舍入误差，分解不代表因果。' :
      'Average of both calculation orders. Displayed values may round. This decomposition is descriptive.',
  ];
}
