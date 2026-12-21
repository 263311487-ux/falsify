// Explicit arithmetic assertions for a review or CI job. Ignore prose, never infer a claim.
import { compareRates } from './observed.mjs';

const marker = /<!--[ \t]*falsify/i;
const wholeLine = /^[ \t]*<!--[ \t]*falsify[ \t]*:(.*)-->[ \t]*$/i;
export const byteLimit = 65536;

function assertions(text) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r\n?|\n/);
  const rows = [];
  for (const [index, line] of lines.entries()) {
    if (!marker.test(line)) continue;
    const match = wholeLine.exec(line);
    rows.push(match ? { line: index+1, input: match[1].trim() } :
      { line: index+1, input: line.trim(), reason: 'invalid-marker' });
  }
  if (rows.length) return rows;
  const index = lines.findIndex(line => line.trim());
  if (index < 0 || lines.slice(index+1).some(line => line.trim())) return [];
  return [{ line: index+1, input: lines[index].trim() }];
}

function evaluate(row, verify) {
  const exact = row.reason ? row : compareRates(row.input);
  if (exact.reason) return { ...row, status: 'skipped', reason: exact.reason };
  const proof = verify?.(row.input);
  if (verify && !proof?.checked)
    return { ...row, status: 'skipped', reason: proof?.reason || 'lean-check-failed' };
  const { formula, crossProducts, holds } = exact;
  if (verify && (proof.formula !== formula || proof.verdict !== (holds ? 'proved' : 'refuted')))
    return { ...row, status: 'skipped', reason: 'proof-mismatch' };
  const a = BigInt(crossProducts.left), b = BigInt(crossProducts.right);
  return {
    ...row, status: holds ? 'pass' : 'fail', formula, crossProducts,
    actual: a < b ? '<' : a > b ? '>' : '=',
    ...(proof ? { proof } : {}),
  };
}

export function checkReport(text, verify) {
  const engine = verify ? 'lean' : 'exact';
  const limit = verify ? 10 : 100;
  const oversized = Buffer.byteLength(text, 'utf8') > byteLimit;
  const rows = oversized ? [] : assertions(text);
  const reason = oversized ? 'document-too-large' : !rows.length ? 'no-assertions' :
    rows.length > limit ? 'too-many-assertions' : undefined;
  const results = reason ? [] : rows.map(row => evaluate(row, verify));
  const summary = { total: results.length, passed: 0, failed: 0, skipped: 0 };
  for (const r of results) {
    if (r.status === 'pass') summary.passed++;
    else if (r.status === 'fail') summary.failed++;
    else summary.skipped++;
  }
  const status = reason || summary.skipped ? 'incomplete' : summary.failed ? 'fail' : 'pass';
  return { engine, status, summary, results, ...(reason ? { reason } : {}) };
}

const errors = {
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

export function renderReport(report, zh) {
  const { engine, status, results, summary, reason } = report;
  const explain = code => errors[code]?.[zh ? 1 : 0] || code;
  const name = engine === 'lean' ? 'Lean 4' : zh ? '精确算术' : 'Exact arithmetic';
  const label = state => zh ? { pass: '通过', fail: '不成立', skipped: '未核验', incomplete: '未完成' }[state] :
    state.toUpperCase();
  const lines = ['falsify · ' + name + ' · ' + label(status)];
  if (reason) lines.push(explain(reason));
  for (const r of results) {
    const number = zh ? '第 ' + r.line + ' 行' : 'Line ' + r.line;
    const location = number + ' · ' + label(r.status) + ' · ';
    // Emit normalized numeric terms only, even if input contains terminal control characters.
    if (r.reason) { lines.push(location + explain(r.reason)); continue; }
    const [a,,b] = r.formula.split(' ');
    lines.push(location + r.formula + (r.status === 'fail' ?
      (zh ? '  实际为 ' : '  Actual · ') + a + ' ' + r.actual + ' ' + b : ''));
  }
  if (summary.total) lines.push(zh ?
    summary.passed + ' 条通过，' + summary.failed + ' 条不成立，' + summary.skipped + ' 条未核验。' :
    summary.passed + ' passed, ' + summary.failed + ' failed, ' + summary.skipped + ' skipped.');
  if (reason === 'no-assertions' || results.some(r => ['invalid-marker','unsupported-claim'].includes(r.reason)))
    lines.push(zh ? '示例（单独一行）' : 'Example on its own line', '<!-- falsify: 8/800 = 10/1000 -->');
  lines.push(zh ? '只核算给出的比较式。正文、数据来源和因果关系需另行核实。' :
    'Only the supplied comparisons are checked. Review the prose, data sources and causality separately.');
  return lines.join('\n');
}
