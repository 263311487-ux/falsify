// Exact comparison of two observed proportions. No floating point or model calls.
const comparisons = new Map([
  ['<', '<'], ['is lower than', '<'], ['低于', '<'], ['严格低于', '<'],
  ['<=', '≤'], ['≤', '≤'], ['is at most', '≤'], ['不高于', '≤'],
  ['=', '='], ['is equal to', '='], ['等于', '='],
  ['>=', '≥'], ['≥', '≥'], ['is at least', '≥'], ['不低于', '≥'],
  ['>', '>'], ['is higher than', '>'], ['高于', '>'], ['严格高于', '>'],
]);

export function compareRates(input) {
  if (typeof input !== 'string' || input.length > 256) return { reason: 'unsupported-claim' };
  const text = input.trim().toLowerCase().replace(/[ \t]+/g, ' ');
  const match = /^([0-9]+)\/([0-9]+) *([a-z]+(?: [a-z]+)*|[\u4e00-\u9fff]+|<=|>=|[<=>≤≥]) *([0-9]+)\/([0-9]+)$/u.exec(text);
  const op = comparisons.get(match?.[3]);
  if (!op) return { reason: 'unsupported-claim' };
  const counts = [match[1], match[2], match[4], match[5]];
  if (counts.some(n => n.length > 30)) return { reason: 'count-too-long' };
  const [a,b,c,d] = counts.map(BigInt);
  if (!b || !d) return { reason: 'zero-denominator' };
  if (a > b || c > d) return { reason: 'events-exceed-total' };
  const left = a * d, right = c * b;
  const holds = { '<': left < right, '≤': left <= right, '=': left === right,
    '≥': left >= right, '>': left > right }[op];
  return {
    counts: [a,b,c,d], op, holds,
    formula: a + '/' + b + ' ' + op + ' ' + c + '/' + d,
    crossProducts: { left: String(left), right: String(right) },
  };
}
