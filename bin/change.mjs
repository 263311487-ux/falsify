import { decodeReport, errors, metricName, summarize } from './counts.mjs';

// Both periods use the same decimal scale. No intermediate rounding.
const amount = String.raw`((?:\d{1,30}|\d{1,3}(?:,\d{3}){1,9})(?:\.\d{1,12})?)(%?)`;
const equation = new RegExp('^' + amount + '[ \\t]*(?:->|→)[ \\t]*' + amount +
  '[ \\t]*=[ \\t]*([+-]?\\d{1,44}(?:\\.\\d{1,12})?)%$');

function decimal(value, places) {
  const digits = (value < 0n ? -value : value).toString().padStart(places + 1, '0');
  return (value < 0n ? '-' : '') +
    (places ? digits.slice(0, -places) + '.' + digits.slice(-places) : digits);
}

function relative(before, after, places) {
  const numerator = (after - before) * 100n * 10n ** BigInt(places);
  const magnitude = numerator < 0n ? -numerator : numerator;
  // Round the magnitude once, with ties away from zero.
  const rounded = (2n * magnitude + before) / (2n * before);
  return numerator < 0n ? -rounded : rounded;
}

export function checkChange(input) {
  const match = equation.exec(input);
  if (!match) return { status: 'skipped', reason: 'change-format' };
  const [, first, unit, last, otherUnit, claim] = match;
  if (unit !== otherUnit) return { status: 'skipped', reason: 'change-units' };
  const precision = value => value.split('.')[1]?.length || 0;
  const scale = Math.max(precision(first), precision(last));
  const fixed = value => BigInt(value.replace(/[,.]/g, '')) * 10n ** BigInt(scale - precision(value));
  const before = fixed(first), after = fixed(last);
  if (!before) return { status: 'skipped', reason: 'zero-base' };
  const places = precision(claim);
  const shown = BigInt(claim.replace('.', ''));
  const calculated = relative(before, after, places);
  const row = { status: calculated === shown ? 'pass' : 'fail', before: first + unit,
    after: last + unit, claimed: claim + '%', expected: decimal(calculated, places) + '%' };
  if (unit) row.points = decimal(after - before, scale).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
  if (row.status === 'fail' && after > 0n && relative(after, before, places) === shown)
    row.reversed = true;
  return row;
}

export function checkChanges(input) {
  const { text, reason } = decodeReport(input);
  const results = [];
  if (reason) return summarize('exact', results, { reason });
  for (const [index, line] of text.split(/\r\n?|\n/).entries()) {
    if (!line.trim()) continue;
    if (results.length === 100) return summarize('exact', [], { reason: 'too-many-assertions' });
    const parts = line.trim().split(/[:：]/);
    const named = parts.length === 2 && metricName.test(parts[0].trim());
    const row = checkChange(named ? parts[1].trim() : line.trim());
    results.push({ line: index + 1, ...(named ? { id: parts[0].trim() } : {}), ...row });
  }
  return summarize('exact', results, results.length ? {} : { reason: 'no-changes' });
}

const messages = {
  ...errors,
  'too-many-assertions': ['Check at most 100 changes at once.', '每次最多核对 100 条变化率。'],
  'no-changes': ['Enter one change per line.', '请每行输入一条变化率。'],
  'change-format': ['Use 8 -> 17 = 112.50% with nonnegative values.', '按 8 -> 17 = 112.50% 输入，两期数值均须非负。'],
  'change-units': ['Use % on both values or neither.', '两期值应同时带 % 或同时不带。'],
  'zero-base': ['Relative change is undefined for a zero base.', '基期为零，无法计算相对变化率。'],
};

export function renderChanges(report, zh) {
  const state = status => zh ? { pass: '通过', fail: '不符', skipped: '未核验', incomplete: '未完成' }[status] :
    status.toUpperCase();
  const explain = reason => messages[reason]?.[zh ? 1 : 0] || reason;
  const lines = ['falsify · ' + (zh ? '相对变化率' : 'Relative change') + ' · ' + state(report.status)];
  if (report.reason) lines.push(explain(report.reason));
  for (const row of report.results) {
    const parts = [(zh ? '行 ' : 'Line ') + row.line, row.id, state(row.status)];
    if (row.reason) parts.push(explain(row.reason));
    else {
      parts.push(row.before + ' → ' + row.after, row.claimed, (zh ? '应为 ' : 'expected ') + row.expected);
      if (row.points !== undefined) parts.push(row.points + (zh ? ' 个百分点' : ' percentage points'));
      if (row.reversed) parts.push(zh ? '反向计算吻合，请核对两期顺序' : 'Matches reverse calculation. Check period order.');
    }
    lines.push(parts.filter(Boolean).join(' · '));
  }
  return lines.join('\n');
}
