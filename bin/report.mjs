// Explicit arithmetic assertions for a review or CI job. Ignore prose, never infer a claim.
import { compareRates } from './observed.mjs';
import { errors, decodeReport, matchEvidence, summarize } from './counts.mjs';
export { byteLimit } from './counts.mjs';

const marker = /<!--[ \t]*falsify/i;
const wholeLine = /^[ \t]*<!--[ \t]*falsify(?:\[([A-Za-z][A-Za-z0-9_-]{0,47})\])?[ \t]*:(.*)-->[ \t]*$/i;

function assertions(text) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r\n?|\n/);
  const rows = [];
  for (const [index, line] of lines.entries()) {
    if (!marker.test(line)) continue;
    const match = wholeLine.exec(line);
    rows.push(match ? { line: index+1, input: match[2].trim(), ...(match[1] ? { id: match[1] } : {}) } :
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
  if (verify && proof?.checked !== true)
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

function reconcile(row, verify, entry) {
  const original = evaluate(row, verify);
  if (!entry || original.status === 'skipped') return original;
  const [observed, op, target] = original.formula.split(' ');
  const match = observed === entry.expected;
  // Keep the operator and right-hand target exactly as submitted.
  const rebuilt = match ? original : evaluate({ input: entry.expected + ' ' + op + ' ' + target }, verify);
  if (rebuilt.status === 'skipped') return { ...row, status: 'skipped', reason: rebuilt.reason };
  const { formula, actual, crossProducts, status, proof } = rebuilt;
  return {
    ...original, arithmetic: original.status,
    evidence: { ...entry, observed, match, formula, actual, crossProducts, status, ...(proof ? { proof } : {}) },
    // Even proportional substitutions (e.g. 1/2 for 10/20) lose the sample size.
    status: match ? original.status : 'fail',
  };
}

export function checkReport(text, verify, evidence) {
  const engine = verify ? 'lean' : 'exact';
  const limit = verify ? 10 : 100;
  const { text: decoded, reason: invalid } = decodeReport(text);
  const rows = invalid ? [] : assertions(decoded);
  const reason = invalid || (!rows.length ? 'no-assertions' :
    rows.length > limit ? 'too-many-assertions' : undefined);
  const { counts, ...problem } = reason ? { reason } : matchEvidence(evidence, rows);
  const results = problem.reason ? [] : rows.map(row => reconcile(row, verify, counts?.get(row.id)));
  return summarize(engine, results, problem);
}

export function renderReport(report, zh) {
  const { engine, status, results, summary, reason } = report;
  const explain = code => errors[code]?.[zh ? 1 : 0] || code;
  const name = engine === 'lean' ? 'Lean 4' : zh ? '精确算术' : 'Exact arithmetic';
  const label = state => zh ? { pass: '通过', fail: '不成立', skipped: '未核验', incomplete: '未完成' }[state] :
    state.toUpperCase();
  const lines = ['falsify · ' + name + ' · ' + label(status)];
  if (reason) {
    const details = [report.id, report.line && (zh ? '报告行 ' : 'Report line ') + report.line,
      report.evidenceLine && (zh ? '证据行 ' : 'Evidence line ') + report.evidenceLine];
    lines.push([...details.filter(Boolean), explain(reason)].join(' · '));
  }
  const comparison = (row, state = row.status) => {
    const [a,,b] = row.formula.split(' ');
    return row.formula + (state === 'fail' ?
      (zh ? '  实际为 ' : '  Actual · ') + a + ' ' + row.actual + ' ' + b : '');
  };
  for (const r of results) {
    const number = zh ? '第 ' + r.line + ' 行' : 'Line ' + r.line;
    const location = number + ' · ' + label(r.status) + ' · ';
    // Emit normalized numeric terms only, even if input contains terminal control characters.
    if (r.reason) { lines.push(location + explain(r.reason)); continue; }
    if (r.evidence) {
      const e = r.evidence;
      lines.push(location + r.id);
      lines.push('  ' + (zh ? '原算式' : 'Arithmetic') + ' · ' + label(r.arithmetic) + ' · ' + comparison(r, r.arithmetic));
      lines.push('  ' + (zh ? '原始计数' : 'Counts') + ' · ' + (e.match ? (zh ? '一致' : 'match') :
        (zh ? '不一致' : 'mismatch')) + ' · ' + e.observed + ' → ' + e.expected);
      lines.push('  ' + (zh ? '按证据重算' : 'With evidence') + ' · ' + label(e.status) + ' · ' + comparison(e));
      continue;
    }
    lines.push(location + comparison(r));
  }
  if (summary.total) lines.push(zh ?
    summary.passed + ' 条通过，' + summary.failed + ' 条不成立，' + summary.skipped + ' 条未核验。' :
    summary.passed + ' passed, ' + summary.failed + ' failed, ' + summary.skipped + ' skipped.');
  if (reason === 'no-assertions' || results.some(r => ['invalid-marker','unsupported-claim'].includes(r.reason)))
    lines.push(zh ? '示例（单独一行）' : 'Example on its own line', '<!-- falsify: 8/800 = 10/1000 -->');
  if (results.some(r => r.evidence)) lines.push(zh ?
    '计数只核对左侧。请另行确认正文、右侧目标与证据来源。' :
    'Only left-hand counts are matched. Review the prose, right-hand target and evidence source separately.');
  else lines.push(zh ? '只核算给出的比较式。正文、数据来源和因果关系需另行核实。' :
    'Only the supplied comparisons are checked. Review the prose, data sources and causality separately.');
  return lines.join('\n');
}
