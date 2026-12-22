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
function splitRow(text, delimiter) {
  const fields = [];
  let start = 0, quoted = false;
  for (let i=0; i<=text.length; i++) {
    if (text[i] === '"') quoted = !quoted;
    if (quoted || (i < text.length && text[i] !== delimiter)) continue;
    const raw = text.slice(start,i).trim();
    const field = raw.startsWith('"') && raw.endsWith('"') ? raw.slice(1,-1).trim() : raw;
    if (!field || field.includes('"') || fields.length === 3) return;
    fields.push(field);
    start = i+1;
  }
  if (!quoted && fields.length === 3) return fields;
}

function parseCounts(text) {
  const counts = new Map();
  let format, order;
  for (const [i,line] of text.replace(/^\uFEFF/, '').split(/\r\n?|\n/).entries()) {
    if (!line.trim()) continue;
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
      const cells = splitRow(line,format);
      if (cells) fields = order.map(index => cells[index]);
    }
    if (!fields) return invalid;
    const [id, count, total] = fields;
    if (!metricName.test(id) || !wholeCount.test(count) || !wholeCount.test(total)) return invalid;
    const a = count.replace(/,/g,''), b = total.replace(/,/g,'');
    if (a.length > 30 || b.length > 30 || !BigInt(b) || BigInt(a) > BigInt(b)) return invalid;
    if (counts.has(id)) return { reason: 'duplicate-evidence', evidenceLine, id };
    counts.set(id, { expected: BigInt(a) + '/' + BigInt(b), evidenceLine });
    if (counts.size > 100) return { reason: 'too-many-assertions' };
  }
  return counts.size ? { counts } : { reason: 'empty-evidence' };
}

export function matchEvidence(text, rows) {
  if (text === undefined) return rows.some(r => r.id) ? { reason: 'evidence-required' } : {};
  if (typeof text !== 'string') return { reason: text?.reason || 'evidence-unreadable' };
  if (text.length > byteLimit || new TextEncoder().encode(text).length > byteLimit)
    return { reason: 'evidence-too-large' };
  const data = parseCounts(text);
  if (data.reason) return data;
  const { counts } = data;
  const used = new Set();
  for (const { id, line } of rows) {
    if (!id) return { reason: 'missing-id', line };
    if (used.has(id)) return { reason: 'duplicate-id', line, id };
    if (!counts.has(id)) return { reason: 'unknown-id', line, id };
    used.add(id);
  }
  for (const [id,entry] of counts) {
    if (!used.has(id)) return { reason: 'unused-id', evidenceLine: entry.evidenceLine, id };
  }
  return { counts };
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
