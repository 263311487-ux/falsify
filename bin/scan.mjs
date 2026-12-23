// Conservative scan of displayed percentages. This module and its dependencies
// run unchanged (minus module declarations) in the standalone HTML editor.
import { errors, byteLimit, decodeReport, matchEvidence, evidenceGaps, summarize, metricName, wholeCount, columnType } from './counts.mjs';

function cells(line) {
  return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(cell => cell.trim());
}

function tableWidth(line) {
  if (!line?.includes('|')) return 0;
  const columns = cells(line).map(columnType);
  const order = columns.join(',');
  return order === '0,1,2,3' || order === '0,3' ? columns.length : 0;
}

const skipped = (row, reason) => ({ ...row, status: 'skipped', reason });

function tableRow(line, text, width) {
  const row = { line, input: text.trim() };
  const fields = cells(text);
  const [name, a, b] = fields, p = fields[width-1];
  if (fields.length !== width || !name || /[%％]/.test(name)) return skipped(row, 'bad-row');
  if (metricName.test(name)) row.id = name;
  if (!/^\d+(?:\.\d+)?\s*[%％]$/.test(p)) return skipped(row, 'bad-row');
  row.p = p.slice(0,-1).trim();
  if (width === 2) return { ...row, kind: 'source' };
  return { ...row, a, b };
}

// Only a complete, labelled line may borrow counts from another document.
// No nearest-number matching and no assumptions about unlabelled sentences.
function labelled(line, text) {
  const input = text.trim();
  const match = /^(?:[-*+][ \t]+)?([^:：]{1,52})[:：][ \t]*(.+)$/.exec(input);
  if (!match) return;
  const id = match[1].trim().replace(/^\*\*(.+)\*\*$/, '$1').trim();
  if (!metricName.test(id)) return;
  const value = match[2].replace(/[.。]$/, '');
  const shown = /^(\d+(?:\.\d+)?)[ \t]*[%％]$/.exec(value);
  if (shown) return { kind: 'source', line, id, input, p: shown[1] };
  // Reuse the normal inline grammar only when it covers the entire value.
  // Unrecognized suffixes or multiple claims must not inherit this metric.
  const first = prose(line, value).next().value;
  if (first && !first.reason && first.input === value)
    return { ...first, id, column: text.indexOf(input) + input.length - match[2].length + 1 };
}

// A candidate must consume a whole numeric token. In particular, never read
// the tail of "-1/2", "1.5/10", "1,200/400" or a date as a valid fraction.
const fraction = /(\d+(?:,\d{3})*)(?:\s*\/\s*|\s+(?:out\s+)?of\s+)(\d+(?:,\d{3})*)/;
const percent = /(\d+(?:\.\d+)?)\s*[%％]/;
const separator = /(?:[=≈＝]\s*|([(（])\s*(?:占\s*)?)/;
// A literal 100% is a scale factor only inside this complete expression.
// Keep both units for case-sensitive comparison even with a case-insensitive matcher.
const scaledFraction = /(\d+(?:,\d{3})*)(?:[ \t]+([a-z]{1,24}))?[ \t]*\/[ \t]*(\d+(?:,\d{3})*)(?:[ \t]+([a-z]{1,24}))?[ \t]*(?:[×*]|(?<![a-z])x)[ \t]*100%[ \t]*=[ \t]*/;
const inline = new RegExp('(?<![0-9.])(?<![0-9],)(?:' +
  fraction.source + '\\s*' + separator.source + percent.source + '|' +
  percent.source + '\\s*([(（])\\s*' + fraction.source + '|' +
  scaledFraction.source + percent.source + ')', 'gi');
// Only one standalone fraction can support a display. Detect another attached
// count even with unsupported grouping, signs or an unfinished denominator.
const secondFraction = /^\s*[(（]\s*[+−＋－-]?\s*[\d０-９][\d０-９,，.．'’\s]*(?:[a-z]{1,24}[ \t]*)?(?:[\/／]|\s(?:out\s+)?of\s+[\d０-９])/i;
// A numeric continuation changes the meaning of the expression. Ordinary
// population labels ("of respondents") can still follow a percentage.
const operator = /(?:[=＝<>≤≥≈+＋−－×✕✖⋅∗÷\/／x-]|\*{1,2}|of|times|multiplied\s+by|divided\s+by|plus|minus|乘以?|除以|加上?|减去?)/;
const writtenNumber = /(?:[零〇一二三四五六七八九十百千万亿两]|(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|(?:thir|four|fif|six|seven|eigh|nine)teen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|half|double)\b)/;
const operand = /(?:[+−＋－-]\s*)?(?:[(（]\s*(?:[+−＋－-]\s*)?)?(?:[$€£¥]\s*)?[.．]?/;
const continuedMath = new RegExp('^\\s*'+operator.source+'\\s*'+operand.source+
  '(?:[\\d０-９]|'+writtenNumber.source+')','i');
const exponent = /^\s*(?:[\^＾⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻]|(?:squared|cubed|raised\s+to|to\s+the\s+power)\b|的?\s*(?:平方|立方|[零一二三四五六七八九十\d０-９]+\s*次[方幂]))/i;

function badPrefix(before, first) {
  if (/[\w.．%％０-９]$/.test(before)) return true;
  const left = before.trimEnd();
  // A sign separated by a space is only a bullet at the start of the line.
  if (/[×✕✖⋅∗÷^＾]$|[\d０-９)）%％](?:[ \t]+[A-Za-z]{1,24})?\s*(?:[xX]|\*{1,2})$/.test(left)) return true;
  if (/[\/／+\-−＋－]$/.test(left)) return !(first && /^[ \t]*[+-][ \t]+$/.test(before));
  // A space, a nonbreaking space or an apostrophe can group thousands.
  return /[0-9０-９](?:\s*[,，'’])?$/.test(left);
}

// A complete claim may be surrounded by Markdown emphasis or list markers.
// Guard operations on either side before checking the arithmetic of a fragment.
const symbolicTail = /^\s*(?:[(（]\s*)?(?:[±∓≠≡≤≥≈＝=>×✕✖⋅∗÷^＾]|<(?!!--|\/?[a-zA-Z][\w-]*\s*\/?>|https?:\/\/)|(?:[+＋−－/／-]|\*{1,2}|[xX]\s+)\s*(?:[\d０-９(（√∛∜]|[a-zA-Zα-ω]\b|[α-ω]))/u;
const symbolicHead = /(?:[±∓≠≡≤≥≈＝=<>√∛∜]|(?:\b[a-zα-ω]|[\d０-９)）])\s*(?:\*{1,2}|[xX])|[\d０-９)）]\s+(?:plus|minus|times|multiplied by|divided by)|[\d０-９)）]\s*(?:加上?|减去?|乘以?|除以)|(?:\b(?:sqrt|sin|cos|tan|log|ln|abs)|[√∛∜])\s*[(（]?)$/i;
// Ambiguous ASCII list bullets and Markdown block quotes can start new lines.
const lineOperator = /^\s*(?:[±∓≠≡≤≥≈＝=×✕✖⋅∗÷^＾√∛∜−－＋/／]|[+-](?!\s))\s*[\d０-９(（√a-zA-Zα-ω]/u;
function* prose(line, text, nextLine = '') {
  let end = 0;
  // Skip starting positions inside a comma-separated run before matching it.
  for (const match of text.matchAll(inline)) {
    const [, left, right, open, shown, reverse, otherOpen, first, second,
      numerator, unit, denominator, otherUnit, display] = match;
    const start = match.index;
    const before = text.slice(end, start);
    yield* unpaired(line, before, end);
    const bracket = open || otherOpen;
    let invalid = badPrefix(before, end === 0);
    end = start + match[0].length;
    if (bracket) {
      while (end < text.length && /\s/.test(text[end])) end++;
      if (text[end] !== (bracket === '(' ? ')' : '）')) invalid = true;
      else end++;
    }
    // Match through a closing emphasis marker when it also opened the claim.
    const emphasis = before.match(/\*{1,2}$/)?.[0];
    const paired = emphasis && text.startsWith(emphasis,end);
    const prefix = paired ? before.slice(0,-emphasis.length) : before;
    const tail = text.slice(paired ? end+emphasis.length : end);
    if ((symbolicHead.test(prefix.trimEnd()) && !/^\s*>+\s+$/.test(prefix)) || symbolicTail.test(tail) ||
        (!tail.trim() && lineOperator.test(nextLine)) ||
        secondFraction.test(tail) || continuedMath.test(tail) || exponent.test(tail) ||
        /^[\d０-９%％/／]/.test(tail)) invalid = true;
    const row = { line, column: start+1, input: text.slice(start,end) };
    if (numerator) {
      row.kind = 'scaled';
      if (unit !== otherUnit || /[$€£¥]\s*$/.test(before)) invalid = true;
    }
    if (invalid) yield skipped(row, 'ambiguous');
    else yield { ...row, a: left || first || numerator, b: right || second || denominator, p: shown || reverse || display };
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
    const width = tableWidth(lines[i]);
    if (!width) {
      const row = labelled(i+1, lines[i]);
      if (row) yield lineOperator.test(lines[i+1] || '') ? skipped(row,'ambiguous') : row;
      else yield* prose(i+1, lines[i], lines[i+1]);
      continue;
    }
    const divider = cells(lines[i+1] || '');
    if (divider.length !== width || divider.some(cell => !/^:?-{3,}:?$/.test(cell))) {
      yield skipped({ line: i+1, input: lines[i] }, 'bad-divider');
      continue;
    }
    i++;
    if (!lines[i+1]?.includes('|') || tableWidth(lines[i+1])) yield skipped({ line: i, input: lines[i-1] }, 'empty-table');
    while (lines[i+1]?.includes('|') && !tableWidth(lines[i+1])) {
      i++;
      yield tableRow(i+1, lines[i], width);
    }
  }
}

function calculate(a, b, p, places, verify, pool) {
  // Round half up only at the displayed precision. No binary floating point.
  const scale = 10n ** BigInt(places);
  const rounded = (2n * a * 100n * scale + b) / (2n * b);
  const digits = rounded.toString().padStart(places+1, '0');
  const expectedPercent = (places ? digits.slice(0,-places) + '.' + digits.slice(-places) : digits) + '%';
  const status = rounded === BigInt(p.replace('.', '')) ? 'pass' : 'fail';
  const formula = a + '/' + b + ' → ' + p + '%';
  const proof = pool ? verify?.(formula, undefined, pool) : verify?.(formula);
  if (pool && proof?.checked === true &&
      (proof.supplied !== pool.supplied || proof.suppliedMatches !== pool.match ||
       !Array.isArray(proof.terms) || proof.terms.length !== pool.parts.length ||
       pool.parts.some((part,i) => proof.terms[i] !== part.expected))) return { reason: 'proof-mismatch' };
  if (verify && proof?.checked !== true) return { reason: proof?.reason || 'lean-check-failed' };
  if (verify && (proof.formula !== formula || proof.verdict !== (status === 'pass' ? 'proved' : 'refuted')))
    return { reason: 'proof-mismatch' };
  return { formula, expectedPercent, status, ...(proof ? { proof } : {}) };
}

function evaluateScan({ a, b, p, ...row }, verify, entry) {
  if (row.reason) return row;
  const [integer, fraction = ''] = p.split('.');
  const places = fraction.length;
  if (places > 6) return skipped(row, 'precision');
  if (integer.length > 3 || BigInt(integer + fraction) > 100n * 10n ** BigInt(places))
    return skipped(row, 'invalid-percent');

  // There is no original fraction here. Avoid a fictitious arithmetic pass
  // or count match when the only available counts come from the export.
  if (row.kind === 'source') {
    if (!entry) return skipped(row, 'source-required');
    const [x,y] = entry.expected.split('/').map(BigInt);
    const result = calculate(x,y,p,places,verify,entry.pool);
    if (result.reason) return skipped(row,result.reason);
    const { status, expectedPercent, formula } = result;
    return { ...row, status: entry.pool?.match === false ? 'fail' : status, percent: p+'%', expectedPercent, formula, evidence: { ...entry, ...result } };
  }
  if (!wholeCount.test(a) || !wholeCount.test(b)) return skipped(row, 'invalid-count');
  a = a.replace(/,/g, '');
  b = b.replace(/,/g, '');
  if (a.length > 30 || b.length > 30) return skipped(row, 'count-too-long');
  const n = BigInt(a), d = BigInt(b);
  if (!d) return skipped(row, 'zero-denominator');
  if (n > d) return skipped(row, 'events-exceed-total');
  const observed = n + '/' + d;
  const match = entry?.expected === observed;
  const original = calculate(n,d,p,places,verify,match ? entry.pool : undefined);
  if (original.reason) return skipped(row,original.reason);
  const result = { ...row, ...original, percent: p+'%', arithmetic: original.status };
  if (!entry) return result;
  const [x,y] = entry.expected.split('/').map(BigInt);
  const rebuilt = match ? original : calculate(x,y,p,places,verify,entry.pool);
  if (rebuilt.reason) return skipped(row,rebuilt.reason);
  return {
    ...result, status: match && entry.pool?.match !== false ? original.status : 'fail',
    evidence: { ...entry, observed, match, ...rebuilt },
  };
}

// Previously approved percentages define required names, never current counts.
// Validate the syntax of every old claim before trusting even one name.
function readBaseline(input) {
  if (input === undefined) return {};
  if (typeof input !== 'string') {
    const reason = ['baseline-unreadable','baseline-too-large'].includes(input?.reason) ?
      input.reason : 'baseline-invalid';
    return { reason };
  }
  if (input.length > byteLimit || new TextEncoder().encode(input).length > byteLimit)
    return { reason: 'baseline-too-large' };
  const required = new Map();
  for (const row of candidates(input.replace(/^\uFEFF/,''))) {
    if (!row.id || required.has(row.id) || required.size === 100 || reportProblem(row))
      return { reason: 'baseline-invalid', baselineLine: row.line };
    required.set(row.id,row.line);
  }
  return required.size ? { required } : { reason: 'baseline-empty' };
}

// An unavailable source must not mask a malformed claim in the same draft.
function reportProblem(row) {
  if (row.reason) return row.reason;
  const { reason } = evaluateScan(row);
  if (reason !== 'source-required') return reason;
}

// Produce an empty worksheet only for unambiguous, labelled claims.
// Never copy the draft's numbers into an independent source.
function countTemplate(rows, gaps) {
  if (!gaps || gaps.some(g => g.reason === 'duplicate-id')) return {};
  const missing = gaps.filter(g => g.reason === 'source-required' || g.reason === 'unknown-id' ||
    (g.reason === 'missing-metric' && !g.evidenceLine));
  if (!missing.length || rows.some(r => !r.id || reportProblem(r))) return {};
  const header = missing.some(g => /[\u3400-\u9fff]/.test(g.id)) ? '指标,数量,总数' : 'metric,count,total';
  return { template: [header,...missing.map(g => g.id + ',,')].join('\n') };
}

export function scanReport(input, verify, evidence, poolName, records, requireEvidence = false, baseline) {
  const engine = verify ? 'lean' : 'exact';
  const limit = verify ? 10 : 100;
  const { text, reason } = decodeReport(input);
  const finish = (results,problem = {}) => ({ mode: 'scan', ...summarize(engine, results, problem) });
  if (reason) return finish([], { reason });
  const prior = readBaseline(baseline);
  if (prior.reason) return finish([],prior);
  const rows = [];
  for (const row of candidates(text)) {
    if (rows.length === limit) return finish([], { reason: 'too-many-assertions' });
    rows.push(row);
  }
  const { required } = prior;
  if (!rows.length && !required) return finish([], { reason: 'no-percentages' });
  const pending = problem => {
    // The export can be empty or unreadable while omissions in the draft
    // are still knowable. Keep the source error and withhold any assumptions.
    if (!problem.gaps && problem.reason === 'empty-evidence' && !records && !poolName) {
      problem.gaps = evidenceGaps(rows,undefined,undefined,required);
    } else if (!problem.gaps && required) {
      const omissions = evidenceGaps(rows,undefined,undefined,required,false);
      if (omissions.length) return finish([], { ...problem, gaps: [problem,...omissions] });
    }
    if (problem.gaps) {
      for (const row of rows) {
        if (!row.id) continue;
        const error = reportProblem(row);
        if (error) problem.gaps.push({ reason: error, id: row.id, line: row.line });
      }
      if (poolName === undefined && records === undefined)
        Object.assign(problem,countTemplate(rows,problem.gaps));
    }
    return finish([],problem);
  };
  if (evidence === undefined && poolName === undefined && records === undefined) {
    if (requireEvidence || required) {
      const needsCounts = requireEvidence || rows.some(row => row.kind === 'source');
      const gaps = evidenceGaps(rows,undefined,undefined,required,needsCounts);
      if (gaps.length) return pending({ ...gaps[0], gaps });
    }
    const results = rows.map(row => evaluateScan(row,verify));
    return finish(results,results.some(r => r.reason === 'source-required') ?
      countTemplate(rows,evidenceGaps(rows)) : {});
  }
  const { counts, ...problem } = matchEvidence(evidence, rows, poolName, limit, records, true, required);
  if (problem.reason) return pending(problem);
  return finish(rows.map(row => evaluateScan(row, verify, counts.get(row.id))));
}

const scanErrors = {
  'baseline-invalid': ['Use up to 100 uniquely named, well-formed percentages in the reference report.', '参照报告最多 100 项，每个百分比须格式有效且有唯一指标名。'],
  'baseline-empty': ['The reference report contains no percentages.', '参照报告中没有百分比。'],
  'baseline-unreadable': ['Cannot read the reference report as UTF-8.', '无法读取 UTF-8 参照报告。'],
  'baseline-too-large': ['Reference report exceeds 65,536 bytes.', '参照报告超过 65,536 字节。'],
  'missing-metric': ['Required metric missing from the current report.', '本期报告缺少这项必报指标。'],
  'records-header': ['Use 2–64 distinct headers (1–128 characters). Quote commas or tabs inside a header.', '请提供 2 至 64 个不重复的列名，每个 1 至 128 个字符。含逗号或制表符的列名请加双引号。'],
  'records-repeated-header': ['Repeated header. Keep just one header row.', '表头重复，请只保留一行表头。'],
  'records-mapping': ['Select distinct ID, outcome and optional group columns. Use two distinct nonblank outcomes.', '请分别选择编号、结果和可选的分组列。两种结果取值须非空且不同。'],
  'records-column': ['A selected column is missing. Check spelling and case.', '未找到所选列，请核对表头和大小写。'],
  'records-single': ['Without a group column, report one named percentage and omit the pool.', '未选分组列时，请只填写一个有名称的百分比，并留空合计名。'],
  'records-row': ['Check quotes and column count. Use one physical line per record.', '请核对引号和列数，每条记录须占一行。'],
  'records-id': ['Missing sample ID.', '记录缺少编号。'],
  'records-duplicate': ['Duplicate sample ID.', '记录编号重复。'],
  'records-outcome': ['Missing or unrecognized outcome. Check both allowed values.', '结果为空或无法识别，请核对两种允许的取值。'],
  'records-group': ['Use a valid metric name for every group.', '每条记录的分组须为有效指标名。'],
  'records-total': ['Use a total name distinct from every group. Supply individual records only.', '合计名须与全部分组名明确区分。请仅提供逐条记录。'],
  'records-limit': ['Limit 2,000 data rows.', '最多 2,000 条明细。'],
  'records-required': ['Supply individual records as CSV or TSV.', '请提供 CSV 或 TSV 明细。'],
  'pool-name': ['Use a valid metric name for the combined total.', '请填写有效的合计指标名。'],
  'pool-evidence': ['Supply independent group counts to recompute the total.', '请提供各组的独立计数以重算合计。'],
  'pool-missing': ['Include the named total in the report.', '报告中缺少指定的合计指标。'],
  'pool-conflict': ['This name resembles the total. Match the total exactly or give the group a distinct name.', '该名称与合计名相似。请统一合计名称，或为分组使用不同的名称。'],
  'pool-groups': ['Supply at least two groups in addition to any total.', '除合计外，至少需要两组独立计数。'],
  'pool-limit': ['Limit 100 groups, or 10 with Lean.', '最多 100 组，启用 Lean 时最多 10 组。'],
  'source-required': ['Supply independent counts for this metric.', '请为该指标提供独立计数。'],
  'unknown-id': ['No matching source. Check the name or supply counts.', '未找到同名来源，请核对名称或补充计数。'],
  'missing-count': ['Fill in the event count from the source.', '请从来源补齐分子。'],
  'missing-total': ['Fill in the denominator from the source.', '请从来源补齐分母。'],
  'missing-counts': ['Fill in both counts from the source.', '请从来源补齐分子和分母。'],
  'no-percentages': ['No supported percentages. Try 7/20 (35%).', '未找到可检查的百分比。试试 7/20（35%）。'],
  'unpaired': ['Add the counts next to the percentage, e.g. 7/20 (35%).', '百分比缺少可识别的计数，请写成 7/20（35%）。'],
  'ambiguous': ['Check number grouping, parentheses and extra terms. Use one fraction per percentage.', '请核对数字分组、括号和额外算式。每个百分比只配一个分数。'],
  'bad-row': ['Match the table header and include a valid percentage.', '请按表头填写各列，并附上有效的百分比。'],
  'bad-divider': ['Use one Markdown divider cell per column.', '请在表头下方加上与列数对应的分隔行。'],
  'empty-table': ['The table has no data rows.', '表格中没有数据行。'],
  'invalid-count': ['Use whole counts with valid thousands separators.', '请用非负整数，千位分隔符须每三位一组。'],
  'invalid-percent': ['Enter a percentage from 0 to 100.', '请输入 0 到 100 之间的百分数。'],
  'precision': ['Use at most six decimal places.', '百分比最多支持六位小数。'],
  'missing-id': ['Use a metric name on each line or in the first table column.', '请在每一行或表格首列提供对应的指标名称。'],
  'unused-id': ['No reported percentage for this metric.', '报告中找不到这个指标。'],
  'duplicate-id': ['Duplicate metric name in the report.', '报告中的指标重复。'],
  'proof-mismatch': ['Proof and percentage disagree.', '证明和百分比判断不一致。'],
};

export function scanReason(code, zh) {
  return (scanErrors[code] || errors[code])?.[zh ? 1 : 0] || code;
}

export function renderScan(report, zh) {
  const label = state => zh ? { pass:'通过', fail:'需核对', skipped:'未核验', incomplete:'未完成' }[state] :
    state.toUpperCase();
  const { status, engine, results, summary, reason, id, line, evidenceLine, firstLine } = report;
  const list = numbers => numbers.slice(0,8).join(', ') + (numbers.length > 8 ? ' …' : '') || '–';
  const sources = ({ lines, positiveLines }) =>
    (zh ? '明细行' : 'Source lines') + ' (' + lines.length + ') ' + list(lines) + ' · ' +
    (zh ? '命中行' : 'Positive lines') + ' (' + positiveLines.length + ') ' + list(positiveLines);
  const at = n => zh ? '第 ' + n + ' 行' : 'Line ' + n;
  const lines = ['falsify · ' + (engine === 'lean' ? 'Lean 4' : zh ? '百分比' : 'Percentages') + ' · ' + label(status)];
  if (report.gaps) {
    lines.push(zh ? '有 ' + report.gaps.length + ' 处待补或核对，尚未验算。' :
      'Evidence review · ' + report.gaps.length + (report.gaps.length === 1 ? ' issue' : ' issues') + ' · Arithmetic pending');
    for (const gap of report.gaps) {
      lines.push([gap.line && at(gap.line), gap.column && (zh ? '列 ' : 'col ') + gap.column,
        gap.baselineLine && (zh ? '参照报告第 ' + gap.baselineLine + ' 行' : 'Baseline line ' + gap.baselineLine),
        gap.evidenceLine && (zh ? '来源行 ' : 'Evidence line ') + gap.evidenceLine,
        gap.id, gap.firstLine && (zh ? '首次出现于第 ' + gap.firstLine + ' 行' : 'First seen on line ' + gap.firstLine),
        scanReason(gap.reason,zh)].filter(Boolean).join(' · '));
    }
  } else if (reason) lines.push([id, line && at(line), evidenceLine && (zh ? '计数行 ' : 'Evidence line ') + evidenceLine,
    report.baselineLine && (zh ? '参照报告第 ' + report.baselineLine + ' 行' : 'Baseline line ' + report.baselineLine),
    firstLine && (zh ? '首次出现于第 ' + firstLine + ' 行' : 'First seen on line ' + firstLine),
    scanReason(reason,zh)].filter(Boolean).join(' · '));
  for (const row of results) {
    // Only print normalized terms or validated IDs to the terminal.
    const location = at(row.line) + (row.column ? (zh ? '，第 ' + row.column + ' 列' : ', col ' + row.column) : '');
    const prefix = [location, row.id, label(row.status)].filter(Boolean).join(' · ') + ' · ';
    if (row.reason) { lines.push(prefix + scanReason(row.reason,zh)); continue; }
    const e = row.evidence;
    if (e?.pool) {
      const pool = e.pool;
      lines.push(prefix + (row.kind === 'source' ? row.percent : row.formula) +
        (zh ? '  分组重算 ' : '  Pooled ') + e.expected + ' → ' + e.expectedPercent);
      if (pool.parts[0].records) {
        for (const part of pool.parts) {
          lines.push('  ' + [part.id,part.expected,sources(part.records)].filter(Boolean).join(' · '));
        }
      } else lines.push((zh ? '  分组来源行 ' : '  Group source lines ') +
        pool.parts.map(part => part.evidenceLine).join(', '));
      if (e.match === false) lines.push((zh ? '  报告计数不符' : '  Report count mismatch') +
        ' · ' + e.observed + ' → ' + e.expected);
      if (pool.supplied !== undefined) lines.push((zh ? '  计数行 ' : '  Source line ') +
        e.evidenceLine + ' · ' + pool.supplied + ' · ' +
        (pool.match ? (zh ? '合计相符' : 'Total matches') : (zh ? '合计不符' : 'Total mismatch')));
      continue;
    }
    if (row.kind === 'source') {
      const source = e.records ? '' : (zh ? '  来自计数行 ' : '  Source line ') + e.evidenceLine;
      lines.push(prefix + row.percent + source + ' · ' + e.expected + ' → ' + e.expectedPercent);
      if (e.records) lines.push('  ' + sources(e.records));
      continue;
    }
    lines.push(prefix + row.formula + (row.arithmetic === 'fail' ?
      (zh ? '  应为 ' : '  Expected ') + row.expectedPercent : ''));
    if (e?.records) lines.push('  ' + sources(e.records));
    if (row.evidence && !row.evidence.match) {
      lines.push('  ' + (zh ? '原始计数不符' : 'Count mismatch') + ' · ' + e.observed + ' → ' + e.expected +
        (zh ? '  按原始计数应为 ' : '  From source ') + e.expectedPercent);
    }
  }
  if (report.template) lines.push(zh ? '待补计数，请从独立来源填写' :
    'Missing counts · Fill from an independent source',report.template);
  if (results.some(row => row.evidence?.pool)) lines.push(zh ?
    '合计假设各组互斥、覆盖全部样本且统计口径一致。' :
    'Pooling assumes disjoint groups, full coverage and consistent definitions.');
  if (summary.total) lines.push(zh ?
    summary.passed + ' 条通过，' + summary.failed + ' 条需核对，' + summary.skipped + ' 条未核验。' :
    summary.passed + ' passed, ' + summary.failed + ' flagged, ' + summary.skipped + ' unchecked.');
  lines.push(zh ? '只检查识别出的表达式，按显示位数四舍五入。另请核实正文与数据来源。' :
    'Recognized expressions only. Rounded half up as displayed. Review prose and sources separately.');
  return lines.join('\n');
}
