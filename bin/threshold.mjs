// Two channels at one common reference distribution, including its endpoints.
import { readFileSync } from 'node:fs';
import { fraction } from './decomposition.mjs';

const ratio = (n,d) => fraction(n,d).join('/');
const unpack = value => value.split('/').map(BigInt);
const abs = n => n < 0n ? -n : n;
const sign = n => n > 0n ? 'up' : n < 0n ? 'down' : 'equal';

// Use the same positive denominator for all four rates. None are rounded.
function scaled(rows) {
  const [a,b,c,d] = rows[0].counts;
  const [e,f,g,h] = rows[1].counts;
  return { old: [a*d*f*h, e*b*d*h], current: [c*b*f*h, g*b*d*f], denominator: b*d*f*h };
}

export function findThreshold(rows) {
  const { old, current } = scaled(rows);
  const first = current[0] - old[0], second = current[1] - old[1];
  const label = rows[0].label;
  if (sign(first) === sign(second)) {
    return { label, constant: sign(first), cut: null, below: null, at: null, above: null };
  }
  // x * first + (1-x) * second = 0. A zero change puts the tie at an endpoint.
  return {
    label, constant: null, cut: ratio(abs(second), abs(first) + abs(second)),
    below: second ? sign(second) : null, at: 'equal', above: first ? sign(first) : null,
  };
}

export function parseShare(rows, name, numerator, denominator) {
  if (rows.length !== 2) return { reason: 'share-needs-two-channels' };
  const row = rows.find(r => r.label.toLowerCase() === name.toLowerCase());
  if (!row) return { reason: 'unknown-channel' };
  if (numerator.length > 400 || denominator.length > 400) return { reason: 'share-too-long' };
  const n = BigInt(numerator), d = BigInt(denominator);
  if (!d || n > d) return { reason: 'invalid-share' };
  return { label: row.label, value: ratio(n,d) };
}

function weights(rows, share) {
  const [n,d] = unpack(share.value);
  return rows[0].label === share.label ? [n, d-n, d] : [d-n, n, d];
}

export function atShare(rows, share) {
  const [x,y,d] = weights(rows, share);
  const { old, current, denominator } = scaled(rows);
  const weighted = ([a,b]) => ratio(x*a + y*b, d*denominator);
  return { old: weighted(old), new: weighted(current) };
}

// Check the requested point separately, using the original channel rates in input order.
export function shareFacts(rows, evidence, symbols) {
  const { share, comparison, claim } = evidence;
  const [x,y,total] = weights(rows, share);
  const [n] = unpack(share.value);
  const [a,b,c,d] = rows[0].counts;
  const [e,f,g,h] = rows[1].counts;
  const term = (quantity, total) => '(' + quantity + ',' + total + ')';
  const rate = (j,k,l,m) => '(add (mul ' + term(x,total) + ' ' + term(j,k) + ') (mul ' +
    term(y,total) + ' ' + term(l,m) + '))';
  const compare = trend => 'after.1 * before.2 ' + symbols[trend] + ' before.1 * after.2';
  const parts = [
    'let before : Rate := ' + term(...unpack(comparison.old)),
    'let after : Rate := ' + term(...unpack(comparison.new)),
    '0 < ' + total + ' ∧ ' + x + ' + ' + y + ' = ' + total + ' ∧ ' +
      (rows[0].label === share.label ? x : y) + ' = ' + n + ' ∧',
    'same before ' + rate(a,b,e,f) + ' ∧',
    'same after ' + rate(c,d,g,h) + ' ∧',
    compare(comparison.trend) + (comparison.trend === claim ? '' : ' ∧'),
  ];
  if (comparison.trend !== claim) parts.push('¬ (' + compare(claim) + ')');
  return '(' + parts.join('\n     ') + ')';
}

// The first conjunct ties the common-denominator numerators to the raw counts.
// The second proves the signs at every possible pair of nonnegative integer weights.
export function thresholdCertificate(rows, threshold) {
  const { old, current, denominator } = scaled(rows);
  const normalized = rows.flatMap(({ counts: [a,b,c,d] }, i) => [
    old[i] + ' * ' + b + ' = ' + a + ' * ' + denominator,
    current[i] + ' * ' + d + ' = ' + c + ' * ' + denominator,
  ]);
  const linear = ([a,b]) => 'x * ' + a + ' + y * ' + b;
  const prelude = readFileSync(new URL('./MixThreshold.lean', import.meta.url), 'utf8') + '\n\n';
  const facts = ['0 < ' + denominator, ...normalized];
  const left = linear(current), right = linear(old);
  const reverse = threshold.constant === 'down' || threshold.above === 'down' || threshold.below === 'up';
  const [a,b] = reverse ? current : old;
  const [c,d] = reverse ? old : current;
  const u = c-a, v = abs(d-b);
  const args = [a,b,c,d,u,v].join(' ');
  if (threshold.constant) {
    const op = { up: '>', down: '<', equal: '=' }[threshold.constant];
    return {
      prelude, facts,
      statement: '∀ x y : Nat, 0 < x + y → ' + left + ' ' + op + ' ' + right,
      proof: threshold.constant === 'equal' ? 'exact fun _ _ _ => rfl' :
        'exact mixRises ' + args + ' (by decide) (by decide) (by decide) (by decide)',
    };
  }
  const [p,q] = unpack(threshold.cut);
  facts.push(p + ' ≤ ' + q, '0 < ' + q);
  const comparison = (op, shareOp) => '(' + left + ' ' + op + ' ' + right +
    ' ↔ x * ' + q + ' ' + shareOp + ' (x + y) * ' + p + ')';
  const statement = '∀ x y : Nat,\n      ' + [
    comparison(reverse ? '>' : '<', '<'), comparison('=', '='), comparison(reverse ? '<' : '>', '>'),
  ].join(' ∧\n      ');
  const apply = 'mixBoundary ' + args + ' ' + p + ' ' + q +
    ' (by decide) (by decide) (by decide) (by decide) (by decide)';
  const proof = reverse ? 'intro x y\n    obtain ⟨lt, eq, gt⟩ := ' + apply + ' x y\n' +
    '    exact ⟨lt, ⟨fun h => eq.mp h.symm, fun h => (eq.mpr h).symm⟩, gt⟩' : 'exact ' + apply;
  return { prelude, facts, statement, proof };
}

// A strict universal comparison fails at any tie. For a proposed universal
// equality, choose an interior point away from the tie.
export function counterShare(threshold, claim) {
  if (threshold.constant === claim) return null;
  const { label, cut } = threshold;
  if (!cut) return { label, value: '1/2' };
  if (claim !== 'equal') return { label, value: cut };
  return { label, value: cut === '1/2' ? '1/3' : '1/2' };
}

export function refuteEveryMix(rows, share, symbol) {
  const [x,y] = weights(rows, share);
  const { old, current } = scaled(rows);
  const compare = (i,j) => {
    const sum = ([a,b]) => i + ' * ' + a + ' + ' + j + ' * ' + b;
    return sum(current) + ' ' + symbol + ' ' + sum(old);
  };
  return {
    statement: '¬ (∀ x y : Nat, 0 < x + y → ' + compare('x','y') + ')',
    proof: 'intro rule\n    have bad : Not (' + compare(x,y) + ') := by decide\n' +
      '    exact bad (rule ' + x + ' ' + y + ' (by decide))',
  };
}

export function renderThreshold(t, zh) {
  const labels = zh ? { up: '新版更高', down: '新版更低', equal: '两版持平' } :
    { up: 'new higher', down: 'new lower', equal: 'equal rates' };
  if (t.constant) return (zh ? '两版采用任意相同的渠道占比，结果均为' : 'At every common mix · ') + labels[t.constant];
  const parts = [];
  if (t.below) parts.push((zh ? '低于' : 'below ') + t.cut + (zh ? ' 时' : ' · ') + labels[t.below]);
  parts.push((zh ? '等于' : 'at ') + t.cut + (zh ? ' 时持平' : ' · equal rates'));
  if (t.above) parts.push((zh ? '高于' : 'above ') + t.cut + (zh ? ' 时' : ' · ') + labels[t.above]);
  return (zh ? '两版共同的' + t.label + '渠道占比 · ' : 'Common ' + t.label + ' share · ') +
    parts.join(zh ? '，' : ' / ');
}
