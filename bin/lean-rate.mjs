// Optional, closed grammar. Only decimal digits and fixed tokens reach Lean.
import { spawnSync } from 'node:child_process';
import { cohortPlan, renderCohorts } from './cohorts.mjs';
import { compareRates } from './observed.mjs';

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
  const exact = compareRates(input);
  if (exact.reason) return exact;
  const { counts: [a,b,c,d], op, holds, formula, crossProducts } = exact;
  const comparison = a + ' * ' + d + ' ' + op + ' ' + c + ' * ' + b;
  const goal = (holds ? '' : '¬ ') + '(' + comparison + ')';
  const bounds = '0 < ' + b + ' ∧ ' + a + ' ≤ ' + b + ' ∧ 0 < ' + d + ' ∧ ' + c + ' ≤ ' + d;
  return {
    kind: 'observed', candidate: holds ? 'proved' : 'refuted',
    formula, crossProducts,
    source: source(bounds + ' ∧ ' + goal, 'decide'),
  };
}

export function verifyRate(input, run = spawnSync) {
  return verifyPlan(input, formalize(input), run);
}

// Build a closed proposition from checked integers only. The total must equal
// both column sums. If a source total is present, certify its agreement or
// disagreement separately from the displayed percentage.
function poolPlan(pool, n, d) {
  if (!Array.isArray(pool?.parts) || pool.parts.length < 2 || pool.parts.length > 10) return;
  function pair(text) {
    if (typeof text !== 'string' || !/^\d{1,30}\/\d{1,30}$/.test(text)) return;
    const [a,b] = text.split('/').map(BigInt);
    if (b && a <= b) return [a,b];
  }
  const terms = [], left = [], right = [];
  for (const part of pool.parts) {
    const counts = pair(part?.expected);
    if (!counts) return;
    left.push(counts[0]);
    right.push(counts[1]);
    terms.push(counts.join('/'));
  }
  const facts = [left.join(' + ') + ' = ' + n, right.join(' + ') + ' = ' + d];
  const data = { terms };
  if (pool.supplied !== undefined) {
    const supplied = pair(pool.supplied);
    if (!supplied) return;
    const [a,b] = supplied;
    data.supplied = supplied.join('/');
    data.suppliedMatches = a === n && b === d;
    facts.push((data.suppliedMatches ? '' : '¬ ') + '(' + a + ' = ' + n + ' ∧ ' + b + ' = ' + d + ')');
  }
  return { data, prefix: facts.join(' ∧\n    ') + ' ∧\n    ' };
}

// The scan displays rounded percentages. Prove the integer interval for
// half-up rounding independently of the scanner's division algorithm.
export function verifyDisplay(input, run = spawnSync, pool) {
  // A sum of ten 30-digit group counts can need one extra digit.
  const m = /^([0-9]{1,31})\/([0-9]{1,31}) → ([0-9]{1,3})(?:\.([0-9]{1,6}))?%$/.exec(input);
  if (!m) return { checked: false, reason: 'unsupported-claim' };
  const [, a, b, whole, decimal = ''] = m;
  const n = BigInt(a), d = BigInt(b), shown = BigInt(whole + decimal);
  const pooled = pool === undefined ? undefined : poolPlan(pool, n, d);
  if (pool === undefined ? a.length > 30 || b.length > 30 : !pooled)
    return { checked: false, reason: 'unsupported-claim' };
  const scale = 100n * 10n ** BigInt(decimal.length);
  if (!d || n > d || shown > scale) return { checked: false, reason: 'unsupported-claim' };
  const offset = 2n * scale * n + d;
  const holds = 2n * d * shown <= offset && offset < 2n * d * (shown + 1n);
  const value = '(2 * 100 * 10 ^ ' + decimal.length + ' * ' + n + ' + ' + d + ')';
  const unit = '2 * ' + d + ' * ';
  const interval = '(' + unit + shown + ' ≤ ' + value + ' ∧ ' + value + ' < ' + unit + '(' + shown + ' + 1))';
  const bounds = '0 < ' + d + ' ∧ ' + n + ' ≤ ' + d + ' ∧ ' + shown + ' ≤ 100 * 10 ^ ' + decimal.length;
  return verifyPlan(input, {
    ...pooled?.data, kind: 'percentage', formula: input, candidate: holds ? 'proved' : 'refuted',
    source: source((pooled?.prefix || '') + bounds + ' ∧ ' + (holds ? '' : '¬ ') + interval, 'decide'),
  }, run);
}

function verifyPlan(input, { candidate, reason, evidence, ...plan }, run) {
  const report = { input, scope, ...plan, verdict: 'deferred', checked: false };
  if (plan.terms) report.scope =
    'Pooling assumes disjoint groups, full coverage and consistent definitions. ' + scope;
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
