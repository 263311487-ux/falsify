// Conservative scan of displayed percentages. This module and counts.mjs also
// run unchanged (minus module declarations) in the standalone HTML editor.
import { errors, decodeReport, matchEvidence, summarize } from './counts.mjs';

const headers = [
  ['metric', 'id', '指标', '项目'],
  ['count', 'events', '数量', '次数', '分子'],
  ['total', '总数', '分母'],
  ['rate', 'percentage', '占比', '比例', '百分比'],
];

function cells(line) {
  return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(cell => cell.trim());
}

function header(line) {
  if (!line.includes('|')) return false;
  const columns = cells(line);
  return columns.length === 4 && columns.every((c,i) => headers[i].includes(c.toLowerCase()));
}

const skipped = (row, reason) => ({ ...row, status: 'skipped', reason });

function tableRow(line, text) {
  const row = { line, input: text.trim() };
  const fields = cells(text);
  const [name, a, b, p] = fields;
  if (fields.length !== 4 || !name || /[%％]/.test(name)) return skipped(row, 'bad-row');
  if (/^[a-z][a-z0-9_-]{0,47}$/i.test(name)) row.id = name;
  if (!/^\d+(?:\.\d+)?\s*[%％]$/.test(p))
    return skipped(row, 'bad-row');
  return { ...row, a, b, p: p.slice(0,-1).trim() };
}

// A candidate must consume a whole numeric token. In particular, never read
// the tail of "-1/2", "1.5/10", "1,200/400" or a date as a valid fraction.
const fraction = /(\d+(?:,\d{3})*)(?:\s*\/\s*|\s+(?:out\s+)?of\s+)(\d+(?:,\d{3})*)/;
const percent = /(\d+(?:\.\d+)?)\s*[%％]/;
const separator = /(?:[=≈＝]\s*|([(（])\s*(?:占\s*)?)/;
const inline = new RegExp('(?<![0-9.])(?<![0-9],)(?:' +
  fraction.source + '\\s*' + separator.source + percent.source + '|' +
  percent.source + '\\s*([(（])\\s*' + fraction.source + ')', 'gi');
const badPrefix = /(?:[\w./+\-−%％０-９]|[0-9][,，]|[0-9][ \t]+)$/;

function* prose(line, text) {
  let end = 0;
  // Skip starting positions inside a comma-separated run before matching it.
  for (const match of text.matchAll(inline)) {
    const [, left, right, open, shown, reverse, otherOpen, first, second] = match;
    const start = match.index;
    const before = text.slice(end, start);
    yield* unpaired(line, before, end);
    const bracket = open || otherOpen;
    end = start + match[0].length;
    let invalid = badPrefix.test(before) || /[\/−+]\s*$/.test(before) || /\d\s*[-,]\s*$/.test(before);
    if (bracket) {
      while (end < text.length && /\s/.test(text[end])) end++;
      if (text[end] !== (bracket === '(' ? ')' : '）')) invalid = true;
      else end++;
    }
    // A second fraction attached to the same percentage is ambiguous.
    if (/^\s*[(（]\s*\d+\s*\//.test(text.slice(end)) ||
        /^[\d%％/]/.test(text.slice(end,end+1))) invalid = true;
    const row = { line, column: start+1, input: text.slice(start,end) };
    if (invalid) yield skipped(row, 'ambiguous');
    else yield { ...row, a: left || first, b: right || second, p: shown || reverse };
  }
  yield* unpaired(line, text.slice(end), end);
}

function* unpaired(line, text, offset) {
  for (const m of text.matchAll(/(?<![\d.０-９])[\d.０-９]+\s*[%％]|[%％]/g)) {
    yield skipped({ line, column: offset + m.index + 1, input: m[0] }, 'unpaired');
  }
}

function* candidates(text) {
  const lines = text.split(/\r\n?|\n/);
  for (let i=0; i<lines.length; i++) {
    if (!header(lines[i])) {
      yield* prose(i+1, lines[i]);
      continue;
    }
    const divider = cells(lines[i+1] || '');
    if (divider.length !== 4 || divider.some(cell => !/^:?-{3,}:?$/.test(cell))) {
      yield skipped({ line: i+1, input: lines[i] }, 'bad-divider');
      continue;
    }
    i++;
    if (!lines[i+1]?.includes('|') || header(lines[i+1])) yield skipped({ line: i, input: lines[i-1] }, 'empty-table');
    while (lines[i+1]?.includes('|') && !header(lines[i+1])) {
      i++;
      yield tableRow(i+1, lines[i]);
    }
  }
}

function calculate(a, b, p, places, verify) {
  // Round half up only at the displayed precision. No binary floating point.
  const scale = 10n ** BigInt(places);
  const rounded = (2n * a * 100n * scale + b) / (2n * b);
  const digits = rounded.toString().padStart(places+1, '0');
  const expectedPercent = (places ? digits.slice(0,-places) + '.' + digits.slice(-places) : digits) + '%';
  const status = rounded === BigInt(p.replace('.', '')) ? 'pass' : 'fail';
  const formula = a + '/' + b + ' → ' + p + '%';
  const proof = verify?.(formula);
  if (verify && proof?.checked !== true) return { reason: proof?.reason || 'lean-check-failed' };
  if (verify && (proof.formula !== formula || proof.verdict !== (status === 'pass' ? 'proved' : 'refuted')))
    return { reason: 'proof-mismatch' };
  return { formula, expectedPercent, status, ...(proof ? { proof } : {}) };
}

function evaluateScan({ a, b, p, ...row }, verify, entry) {
  if (row.reason) return row;
  const count = /^(?:\d+|\d{1,3}(?:,\d{3})+)$/;
  if (!count.test(a) || !count.test(b)) return skipped(row, 'invalid-count');
  a = a.replace(/,/g, '');
  b = b.replace(/,/g, '');
  if (a.length > 30 || b.length > 30) return skipped(row, 'count-too-long');
  const n = BigInt(a), d = BigInt(b);
  if (!d) return skipped(row, 'zero-denominator');
  if (n > d) return skipped(row, 'events-exceed-total');
  const [integer, fraction = ''] = p.split('.');
  const places = fraction.length;
  if (places > 6) return skipped(row, 'precision');
  if (integer.length > 3 || BigInt(integer + fraction) > 100n * 10n ** BigInt(places))
    return skipped(row, 'invalid-percent');
  const original = calculate(n,d,p,places,verify);
  if (original.reason) return skipped(row,original.reason);
  const result = { ...row, ...original, percent: p+'%', arithmetic: original.status };
  if (!entry) return result;
  const observed = n + '/' + d;
  const match = observed === entry.expected;
  const [x,y] = entry.expected.split('/').map(BigInt);
  const rebuilt = match ? original : calculate(x,y,p,places,verify);
  if (rebuilt.reason) return skipped(row,rebuilt.reason);
  return {
    ...result, status: match ? original.status : 'fail',
    evidence: { ...entry, observed, match, ...rebuilt },
  };
}

export function scanReport(input, verify, evidence) {
  const engine = verify ? 'lean' : 'exact';
  const limit = verify ? 10 : 100;
  const { text, reason } = decodeReport(input);
  const finish = (results,problem = {}) => ({ mode: 'scan', ...summarize(engine, results, problem) });
  if (reason) return finish([], { reason });
  const rows = [];
  for (const row of candidates(text)) {
    if (rows.length === limit) return finish([], { reason: 'too-many-assertions' });
    rows.push(row);
  }
  if (!rows.length) return finish([], { reason: 'no-percentages' });
  if (evidence === undefined) return finish(rows.map(row => evaluateScan(row,verify)));
  const { counts, ...problem } = matchEvidence(evidence, rows);
  if (problem.reason) return finish([], problem);
  return finish(rows.map(row => evaluateScan(row, verify, counts.get(row.id))));
}

const scanErrors = {
  'no-percentages': ['No supported percentages. Try 7/20 (35%).', '未找到可检查的百分比。试试 7/20（35%）。'],
  'unpaired': ['Add the counts next to the percentage, e.g. 7/20 (35%).', '百分比缺少可识别的计数，请写成 7/20（35%）。'],
  'ambiguous': ['Check number boundaries and parentheses.', '无法确定数字边界，请检查数字和括号。'],
  'bad-row': ['Use four cells with a label, count, total and percentage.', '每行应有指标、数量、总数、占比四项。'],
  'bad-divider': ['Add a Markdown divider with four cells, such as |---|---|---|---|.', '请在表头下方加四列分隔行，例如 |---|---|---|---|。'],
  'empty-table': ['The table has no data rows.', '表格中没有数据行。'],
  'invalid-count': ['Use whole counts with valid thousands separators.', '请用非负整数，千位分隔符须每三位一组。'],
  'invalid-percent': ['Enter a percentage from 0 to 100.', '请输入 0 到 100 之间的百分数。'],
  'precision': ['Use at most six decimal places.', '百分比最多支持六位小数。'],
  'missing-id': ['With evidence, every item needs a table row with an ASCII ID.', '使用独立计数时，每条都须在表格内，首列用英文标识符。'],
  'unused-id': ['No table row for this ID.', '表格中找不到此名称。'],
  'duplicate-id': ['Duplicate table ID.', '表格中的名称重复。'],
  'proof-mismatch': ['Proof and percentage disagree.', '证明和百分比判断不一致。'],
};

export function scanReason(code, zh) {
  return (scanErrors[code] || errors[code])?.[zh ? 1 : 0] || code;
}

export function renderScan(report, zh) {
  const label = state => zh ? { pass:'通过', fail:'需核对', skipped:'未核验', incomplete:'未完成' }[state] :
    state.toUpperCase();
  const { status, engine, results, summary, reason, id, line, evidenceLine } = report;
  const at = n => zh ? '第 ' + n + ' 行' : 'Line ' + n;
  const lines = ['falsify · ' + (engine === 'lean' ? 'Lean 4' : zh ? '百分比' : 'Percentages') + ' · ' + label(status)];
  if (reason) lines.push([id, line && at(line), evidenceLine && (zh ? '计数行 ' : 'Evidence line ') + evidenceLine,
    scanReason(reason,zh)].filter(Boolean).join(' · '));
  for (const row of results) {
    // Only print normalized terms or validated IDs to the terminal.
    const location = at(row.line) + (row.column ? (zh ? '，第 ' + row.column + ' 列' : ', col ' + row.column) : '');
    const prefix = [location, row.id, label(row.status)].filter(Boolean).join(' · ') + ' · ';
    if (row.reason) { lines.push(prefix + scanReason(row.reason,zh)); continue; }
    lines.push(prefix + row.formula + (row.arithmetic === 'fail' ?
      (zh ? '  应为 ' : '  Expected ') + row.expectedPercent : ''));
    if (row.evidence && !row.evidence.match) {
      const e = row.evidence;
      lines.push('  ' + (zh ? '原始计数不符' : 'Count mismatch') + ' · ' + e.observed + ' → ' + e.expected +
        (zh ? '  按原始计数应为 ' : '  From source ') + e.expectedPercent);
    }
  }
  if (summary.total) lines.push(zh ?
    summary.passed + ' 条通过，' + summary.failed + ' 条需核对，' + summary.skipped + ' 条未核验。' :
    summary.passed + ' passed, ' + summary.failed + ' flagged, ' + summary.skipped + ' unchecked.');
  lines.push(zh ? '只检查识别出的表达式，按显示位数四舍五入。另请核实正文与数据来源。' :
    'Recognized expressions only. Rounded half up as displayed. Review prose and sources separately.');
  return lines.join('\n');
}
