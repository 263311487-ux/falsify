// Optional, closed grammar. Only decimal digits and fixed tokens reach Lean.
import { spawnSync } from 'node:child_process';
import { cohortPlan, renderCohorts } from './cohorts.mjs';

const comparisons = new Map([
  ['<', '<'], ['is lower than', '<'], ['低于', '<'], ['严格低于', '<'],
  ['<=', '≤'], ['≤', '≤'], ['is at most', '≤'], ['不高于', '≤'],
  ['=', '='], ['is equal to', '='], ['等于', '='],
  ['>=', '≥'], ['≥', '≥'], ['is at least', '≥'], ['不低于', '≥'],
  ['>', '>'], ['is higher than', '>'], ['高于', '>'], ['严格高于', '>'],
]);
const general = ['fewer events imply a lower rate', '次数更少就意味着发生率更低'];
const theorem = 'falsify_checked';
const scope = 'Only the stated arithmetic. Data provenance, causation and generalization require separate checks.';
const source = (statement, proof, prelude = '') =>
  'import Init\n\n' + prelude + 'theorem ' + theorem + ' :\n    ' + statement + ' := by\n  ' +
  proof + '\n\n#print axioms ' + theorem + '\n';

function counterexample() {
  // Seek a strict reversal, so a mere tie cannot explain the failure.
  for (let b = 1; b <= 6; b++) for (let d = 1; d <= 6; d++) {
    for (let a = 1; a <= b; a++) for (let c = a + 1; c <= d; c++) {
      if (a * d <= c * b) continue;
      const statement = '¬ (∀ a b c d : Nat, 0 < b → 0 < d → a ≤ b → c ≤ d → a < c → a * d < c * b)';
      const proof = [
        'intro rule',
        'have predicted := rule ' + [a,b,c,d].join(' ') + ' (by decide) (by decide) (by decide) (by decide) (by decide)',
        'have opposite : ' + a + ' * ' + d + ' > ' + c + ' * ' + b + ' := by decide',
        'exact Nat.lt_asymm predicted opposite',
      ].join('\n  ');
      return {
        kind: 'universal', candidate: 'refuted', formula: general[0],
        witness: a + '/' + b + ' > ' + c + '/' + d + ' despite ' + a + ' < ' + c,
        source: source(statement, proof),
      };
    }
  }
  return { reason: 'no-witness-found' };
}

export function formalize(input) {
  if (typeof input !== 'string' || input.length > 1536) return { reason: 'unsupported-claim' };
  if (/渠道|conversion/i.test(input)) return cohortPlan(input, source);
  if (input.length > 256) return { reason: 'unsupported-claim' };
  const text = input.trim().toLowerCase().replace(/[ \t]+/g, ' ');
  if (general.includes(text)) return counterexample();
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
  const comparison = a + ' * ' + d + ' ' + op + ' ' + c + ' * ' + b;
  const goal = (holds ? '' : '¬ ') + '(' + comparison + ')';
  const bounds = '0 < ' + b + ' ∧ ' + a + ' ≤ ' + b + ' ∧ 0 < ' + d + ' ∧ ' + c + ' ≤ ' + d;
  return {
    kind: 'observed', candidate: holds ? 'proved' : 'refuted',
    formula: a + '/' + b + ' ' + op + ' ' + c + '/' + d,
    crossProducts: { left: String(left), right: String(right) },
    source: source(bounds + ' ∧ ' + goal, 'decide'),
  };
}

export function verifyRate(input, run = spawnSync) {
  const { candidate, reason, evidence, ...plan } = formalize(input);
  const report = { input, scope, ...plan, verdict: 'deferred', checked: false };
  if (evidence || plan.kind === 'fixed-mix') report.scope =
    'Assumes disjoint, exhaustive channels and consistent conversion definitions. ' + scope;
  if (reason) return { ...report, reason };
  // The executable is chosen by the local operator, never by a claim.
  const lean = process.env.FALSIFY_LEAN || 'lean';
  const proc = run(lean, ['--stdin'], {
    input: plan.source, encoding: 'utf8', timeout: 15000,
    maxBuffer: 64 * 1024, windowsHide: true, shell: false,
  });
  if (proc.error) {
    const failures = { ENOENT: 'lean-unavailable', ETIMEDOUT: 'lean-timeout' };
    return { ...report, reason: failures[proc.error.code] || 'lean-execution-failed' };
  }
  if (proc.status !== 0 || proc.signal) return { ...report, reason: 'lean-check-failed' };
  const expected = "'" + theorem + "' does not depend on any axioms";
  if (proc.stderr.trim() || proc.stdout.trim() !== expected)
    return { ...report, reason: 'unexpected-lean-output' };
  return { ...report, ...evidence, verdict: candidate, checked: true, audit: expected };
}

export function renderRate(result, zh = /[\u4e00-\u9fff]/.test(result.input)) {
  const label = zh ? { proved: '已证明', refuted: '已反驳', deferred: '暂缓判断' }[result.verdict]
    : result.verdict.toUpperCase();
  const lines = ['Lean 4 · ' + label];
  const cohorts = ['cohorts', 'cohort-counterexample', 'fixed-mix'].includes(result.kind);
  if (cohorts) lines.push(...renderCohorts(result, zh));
  else if (result.formula) lines.push(zh && result.kind === 'universal' ? general[1] : result.formula);
  if (result.checked) {
    if (result.witness) lines.push((zh ? '反例 · ' : 'Counterexample · ') + result.witness.replace('despite', zh ? '尽管' : 'despite'));
    if (result.crossProducts) {
      const { left, right } = result.crossProducts;
      lines.push((zh ? '交叉乘积 · ' : 'Cross products · ') + left +
        (BigInt(left) < BigInt(right) ? ' < ' : left === right ? ' = ' : ' > ') + right);
    }
    lines.push(zh ? '证明不依赖额外公理。' : result.audit);
  } else {
    const messages = {
      'count-too-long': '每个原始计数最多 30 位。',
      'share-needs-two-channels': '指定共同占比时需要恰好两个渠道。',
      'floor-too-long': '每个渠道的占比下限须用分数表示，分子和分母各自最多 400 位。',
      'invalid-floor': '占比下限的分母必须大于零。',
      'infeasible-floor': '各渠道的占比下限之和超过 100%，没有可行的流量分配。',
      'unknown-channel': '指定占比的渠道必须在前面的数据中出现。',
      'invalid-share': '占比须在 0 到 1 之间，分母必须大于零。',
      'share-too-long': '占比分子和分母各自最多 400 位。',
      'duplicate-channel': '每个渠道只能出现一次。',
      'zero-denominator': '每个样本量都必须大于零。',
      'events-exceed-total': '转化或事件数不能超过样本量。',
    };
    lines.push(zh && messages[result.reason] ? messages[result.reason] : result.reason);
    if (result.reason === 'unsupported-claim')
      lines.push(zh ? '请用明确的比例比较或完整的渠道模板。简单示例为 8/800 低于 10/1000。' : 'Try an explicit comparison such as 8/800 < 10/1000.');
    if (result.reason === 'lean-unavailable')
      lines.push(zh ? '请指定本机 Lean 4 路径 FALSIFY_LEAN。' : 'Set FALSIFY_LEAN to a local Lean 4 executable.');
  }
  if (cohorts && zh) lines.push('假设渠道不重叠、覆盖全部样本且转化口径一致。');
  lines.push(zh ? '仅核验算术关系。数据来源、因果关系和外推需另行核实。' : result.scope);
  return lines.join('\n');
}
