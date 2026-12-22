import { parseRecords } from './records.mjs';

export const byteLimit = 65536;
// A metric name is always data. Keep controls and Markdown syntax out of IDs.
export const metricName = /^[A-Za-z\u3400-\u9fff][A-Za-z0-9\u3400-\u9fff _-]{0,47}$/;
export const wholeCount = /^(?:\d+|\d{1,3}(?:,\d{3})+)$/;
const record = /^(.{1,48}?)[ \t]+([0-9]{1,30})\/([0-9]{1,30})$/;
const aliases = [
  ['metric', 'id', '指标', '项目'],
  ['count', 'events', '数量', '次数', '分子'],
  ['total', '总数', '分母'],
  ['rate', 'percentage', '占比', '比例', '百分比'],
];

export function columnType(name) {
  return aliases.findIndex(group => group.includes(name.toLowerCase()));
}

// One physical line per record preserves reviewable source line numbers.
// Names and integer fields never contain newlines or literal quotes.
function splitRow(text, delimiter, allowEmpty = false) {
  const fields = [];
  let start = 0, quoted = false;
  for (let i=0; i<=text.length; i++) {
    if (text[i] === '"') quoted = !quoted;
    if (quoted || (i < text.length && text[i] !== delimiter)) continue;
    const raw = text.slice(start,i).trim();
    const field = raw.startsWith('"') && raw.endsWith('"') ? raw.slice(1,-1).trim() : raw;
    if ((!field && !allowEmpty) || field.includes('"') || fields.length === 3) return;
    fields.push(field);
    start = i+1;
  }
  if (!quoted && fields.length === 3) return fields;
}

function parseCounts(text, allowMissing) {
  const counts = new Map();
  let format, order;
  for (const [i,line] of text.replace(/^\uFEFF/, '').split(/\r\n?|\n/).entries()) {
    if (!line.trim() && (!line.includes('\t') || !allowMissing)) continue;
    const evidenceLine = i+1;
    const invalid = { reason: 'invalid-evidence', evidenceLine };
    if (!format) {
      // Keep legacy "name N/D" intact, including tab-separated entries.
      format = record.test(line.trim()) ? 'plain' :
        line.includes('\t') ? '\t' : line.includes(',') ? ',' : 'plain';
      if (format !== 'plain') {
        const columns = splitRow(line,format)?.map(columnType);
        order = [0,1,2].map(type => columns?.indexOf(type) ?? -1);
        if (order.includes(-1)) return { reason: 'evidence-header', evidenceLine };
        continue;
      }
    }
    let fields;
    if (format === 'plain') fields = record.exec(line.trim())?.slice(1);
    else {
      const cells = splitRow(line,format,allowMissing);
      if (cells) fields = order.map(index => cells[index]);
    }
    if (!fields) return invalid;
    const [id, count, total] = fields;
    if (!metricName.test(id) || (count && !wholeCount.test(count)) || (total && !wholeCount.test(total))) return invalid;
    const a = count.replace(/,/g,''), b = total.replace(/,/g,'');
    if (a.length > 30 || b.length > 30 || (b && (!BigInt(b) || (a && BigInt(a) > BigInt(b))))) return invalid;
    if (counts.has(id)) return { reason: 'duplicate-evidence', evidenceLine, id };
    if (!a || !b) {
      const missing = a ? 'missing-total' : b ? 'missing-count' : 'missing-counts';
      counts.set(id, { missing, evidenceLine });
    } else counts.set(id, { expected: BigInt(a) + '/' + BigInt(b), evidenceLine });
    if (counts.size > 100) return { reason: 'too-many-assertions' };
  }
  return counts.size ? { counts } : { reason: 'empty-evidence' };
}

const sourceLine = entry => entry.evidenceLine ?? entry.records?.lines[0];

// The operator names the total. Every other source row is one group.
// Never include a supplied total as a summand or silently drop a group.
function combineCounts(counts, name, limit) {
  // A differently capitalized or spaced total could be counted twice.
  // Never guess which one to use. Require the operator to disambiguate.
  const key = id => id.toLowerCase().replace(/[ _-]/g, '');
  const totalKey = key(name);
  const supplied = counts.get(name);
  const parts = [];
  let n = 0n, d = 0n;
  for (const [id, entry] of counts) {
    if (entry.records && key(id) === totalKey) return { reason: 'records-total', evidenceLine: sourceLine(entry) };
    if (id === name) continue;
    if (key(id) === totalKey) return { reason: 'pool-conflict', id, evidenceLine: entry.evidenceLine };
    const [a,b] = entry.expected.split('/').map(BigInt);
    n += a;
    d += b;
    parts.push({ id, ...entry });
  }
  if (parts.length < 2) return { reason: 'pool-groups' };
  if (parts.length > limit) return { reason: 'pool-limit' };
  const expected = n + '/' + d;
  const pool = { parts };
  if (supplied) {
    pool.supplied = supplied.expected;
    pool.match = supplied.expected === expected;
  }
  counts.set(name, { expected, pool, ...(supplied && { evidenceLine: supplied.evidenceLine }) });
}

// Reconcile in report order, then source order. A repeated name is never
// a second request for counts. Keep this pass separate from the arithmetic.
export function evidenceGaps(rows, counts, poolName, required, requireCounts = true) {
  const seen = new Map(), gaps = [];
  const summaryOnly = poolName !== undefined && rows.length === 1 && rows[0].id === poolName;
  for (const { id, line, column, reason } of rows) {
    if (!id) {
      gaps.push({ reason: reason && reason !== 'unpaired' ? reason : 'missing-id', line,
        ...(column && { column }) });
      continue;
    }
    if (seen.has(id)) {
      gaps.push({ reason: 'duplicate-id', line, id, firstLine: seen.get(id) });
      continue;
    }
    seen.set(id,line);
    const entry = counts?.get(id);
    if (entry?.missing) gaps.push({ reason: entry.missing, id, line, evidenceLine: entry.evidenceLine });
    else if (requireCounts && !entry && id !== poolName)
      gaps.push({ reason: counts ? 'unknown-id' : 'source-required', line, id });
  }
  for (const [id,baselineLine] of required ?? []) {
    if (seen.has(id)) continue;
    const entry = counts?.get(id);
    const evidenceLine = entry && sourceLine(entry);
    gaps.push({ reason: 'missing-metric', id, baselineLine, ...(evidenceLine && { evidenceLine }) });
  }
  for (const [id,entry] of counts ?? []) {
    if (seen.has(id)) continue;
    const evidenceLine = sourceLine(entry);
    if (!summaryOnly && id !== poolName && !required?.has(id)) gaps.push({ reason: 'unused-id', evidenceLine, id });
    if (entry.missing) gaps.push({ reason: entry.missing, evidenceLine, id });
  }
  return gaps;
}

export function matchEvidence(text, rows, poolName, limit = 100, records, collectGaps = false, required) {
  if (records !== undefined && text === undefined) return { reason: 'records-required' };
  if (poolName !== undefined) {
    if (typeof poolName !== 'string' || !metricName.test(poolName.trim())) return { reason: 'pool-name' };
    poolName = poolName.trim();
    if (text === undefined) return { reason: 'pool-evidence' };
  }
  if (text === undefined) return rows.some(r => r.id) ? { reason: 'evidence-required' } : {};
  if (typeof text !== 'string') return { reason: text?.reason || 'evidence-unreadable' };
  if (text.length > byteLimit || new TextEncoder().encode(text).length > byteLimit)
    return { reason: 'evidence-too-large' };
  const data = records === undefined ? parseCounts(text,collectGaps) : parseRecords(text,records,rows,poolName,metricName);
  if (data.reason) return data;
  const { counts } = data;
  // Partial counts never reach the adder, even for a total-only report.
  const partial = [...counts.values()].find(entry => entry.missing);
  const missingPool = poolName !== undefined && rows.every(row => row.id && row.id !== poolName);
  if (poolName !== undefined && !partial && !missingPool) {
    const problem = combineCounts(counts, poolName, limit);
    if (problem) return problem;
  }
  const gaps = evidenceGaps(rows, counts, poolName, required);
  if (missingPool && !required?.has(poolName)) gaps.unshift({ reason: 'pool-missing', id: poolName });
  if (!gaps.length) return { counts };
  // Preserve the first legacy failure as the primary diagnostic.
  const first = partial ? { reason: 'invalid-evidence', evidenceLine: partial.evidenceLine } : gaps[0];
  return collectGaps ? { ...first, gaps } : first;
}

// The CLI and offline scanner share the same document limits and completion rules.
export function decodeReport(input) {
  if (input?.reason) return { reason: input.reason };
  if (input.length > byteLimit) return { reason: 'document-too-large' };
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  if (bytes.length > byteLimit) return { reason: 'document-too-large' };
  try {
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(bytes) };
  } catch {
    return { reason: 'invalid-utf8' };
  }
}

export function summarize(engine, results, problem) {
  const summary = { total: results.length, passed: 0, failed: 0, skipped: 0 };
  for (const r of results) {
    if (r.status === 'pass') summary.passed++;
    else if (r.status === 'fail') summary.failed++;
    else summary.skipped++;
  }
  const status = problem.reason || summary.skipped ? 'incomplete' : summary.failed ? 'fail' : 'pass';
  return { engine, status, summary, results, ...problem };
}

export const errors = {
  'evidence-required': ['Named markers require --evidence FILE.', '带名称的标记需要 --evidence 文件。'],
  'evidence-unreadable': ['Cannot read evidence as a UTF-8 file.', '无法读取 UTF-8 证据文件。'],
  'evidence-too-large': ['Evidence exceeds 65,536 bytes.', '证据文件超过 65,536 字节。'],
  'empty-evidence': ['No counts in evidence file.', '证据文件中没有计数。'],
  'evidence-header': ['Use exactly three headers, metric, count and total, separated by commas or tabs.', '请保留指标、数量、总数三个表头，使用逗号或制表符分隔。'],
  'invalid-evidence': ['Check the metric name, count and total on this line.', '请核对本行的指标名称、数量和总数。'],
  'duplicate-evidence': ['Duplicate ID in evidence.', '证据名称重复。'],
  'missing-id': ['Every comparison needs a named marker.', '每个比较式都需要带名称的标记。'],
  'duplicate-id': ['Duplicate ID in report.', '报告中的名称重复。'],
  'unknown-id': ['No corresponding evidence.', '没有找到对应的证据。'],
  'unused-id': ['Evidence has no corresponding claim.', '报告没有引用这条证据。'],
  'document-unreadable': ['Cannot read the report file.', '无法读取报告文件。'],
  'invalid-utf8': ['Report must be valid UTF-8.', '报告必须是有效的 UTF-8 文本。'],
  'document-too-large': ['Input exceeds 65,536 bytes.', '输入超过 65,536 字节。'],
  'no-assertions': ['No marked comparisons found.', '未找到标注的比较式。'],
  'too-many-assertions': ['Too many comparisons. Limit 100, or 10 with Lean.', '一次最多 100 条，启用 Lean 时最多 10 条。'],
  'invalid-marker': ['Put each marker on its own line.', '请将每个标记单独放在一行。'],
  'unsupported-claim': ['Expected a comparison of two event rates.', '需要两个事件比例的比较式。'],
  'zero-denominator': ['Each denominator must be positive.', '分母必须大于零。'],
  'events-exceed-total': ['Event count exceeds the total.', '事件数超过总数。'],
  'count-too-long': ['Each count must fit in 30 digits.', '每个计数最多 30 位。'],
  'proof-mismatch': ['Proof and comparison disagree.', '证明和比较式不一致。'],
  'lean-timeout': ['Lean timed out.', 'Lean 核验超时。'],
  'lean-unavailable': ['Set FALSIFY_LEAN to a trusted Lean executable.', '请用 FALSIFY_LEAN 指向可信的 Lean 程序。'],
};
