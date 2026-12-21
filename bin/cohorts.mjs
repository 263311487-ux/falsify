// Controlled statements about disjoint, exhaustive channels. Pool raw counts, never reduced ratios.
import { readFileSync } from 'node:fs';
import { decompose, decompositionFacts, fractionPrelude, renderDecomposition } from './decomposition.mjs';

const implications = {
  general: [
    'Higher conversion in every channel implies higher overall conversion.',
    '每个渠道的转化率都提高了，总体转化率就一定提高。',
  ],
  fixed: [
    'With two channels and unchanged traffic shares, higher conversion in both implies higher overall conversion.',
    '两个渠道的流量占比不变时，各渠道转化率都提高，总体转化率就一定提高。',
  ],
};
const requested = new Map([
  ['更高', 'up'], ['更低', 'down'], ['不变', 'equal'],
  ['higher', 'up'], ['lower', 'down'], ['unchanged', 'equal'],
]);
const symbols = { up: '>', down: '<', equal: '=' };
const unsupported = Object.freeze({ reason: 'unsupported-claim' });

function direction([a,b,c,d]) {
  const delta = c * b - a * d;
  return delta > 0n ? 'up' : delta < 0n ? 'down' : 'equal';
}

function describe([a,b,c,d]) {
  return { old: a + '/' + b, new: c + '/' + d, trend: direction([a,b,c,d]) };
}

function summarize(rows, claim, weighting = 'actual') {
  const totals = [0n, 0n, 0n, 0n];
  const groups = rows.map(({ label, counts }) => {
    counts.forEach((x, i) => { totals[i] += x; });
    return { label, ...describe(counts) };
  });
  const pooled = describe(totals);
  const reversal = pooled.trend !== 'equal' &&
    groups.every(g => g.trend !== 'equal' && g.trend !== pooled.trend);
  const decomposition = decompose(rows, totals);
  const old = weighting === 'new' ? decomposition.oldAtNewShares : pooled.old;
  const current = weighting === 'old' ? decomposition.newAtOldShares : pooled.new;
  const compareRates = (x,y) => direction([x,y].flatMap(rate => rate.split('/').map(BigInt)));
  const atOldShares = compareRates(pooled.old, decomposition.newAtOldShares);
  const atNewShares = compareRates(decomposition.oldAtNewShares, pooled.new);
  const sensitivity = { atOldShares, atNewShares, differs: atOldShares !== atNewShares };
  const comparison = { old, new: current, trend: compareRates(old, current) };
  const evidence = { groups, pooled, reversal, claim, weighting, comparison, decomposition, sensitivity };
  return { rows, totals, evidence };
}

function parse(text) {
  const zh = text.includes('渠道');
  const parts = zh ? text.replace(/。$/, '').split('。') : text.replace(/\.$/, '').split('. ');
  if (parts.length < 3 || parts.length > 7) return unsupported;
  const end = parts.pop().trim();
  const conclusion = zh ? /^(?:按(旧版|新版)渠道占比重算，)?新版总体转化率(更高|更低|不变)$/.exec(end) :
    /^(?:At (old|new) traffic shares, )?Overall conversion was (higher|lower|unchanged) in the new version$/i.exec(end);
  if (!conclusion) return unsupported;
  const format = zh
    ? /^(搜索|推荐|广告|自然|直播|邮件|[甲乙丙丁戊己A-Z])渠道旧版转化率为(\d+)\/(\d+)，新版为(\d+)\/(\d+)$/
    : /^(Search|Feed|Ads|Organic|Live|Email|[A-Z]): old (\d+)\/(\d+), new (\d+)\/(\d+)$/i;
  const rows = [];
  for (const part of parts) {
    const m = format.exec(part.trim());
    if (!m) return unsupported;
    const label = m[1];
    if (rows.some(r => r.label.toLowerCase() === label.toLowerCase())) return { reason: 'duplicate-channel' };
    const digits = m.slice(2);
    if (digits.some(n => n.length > 30)) return { reason: 'count-too-long' };
    const counts = digits.map(BigInt);
    const [a,b,c,d] = counts;
    if (!b || !d) return { reason: 'zero-denominator' };
    if (a > b || c > d) return { reason: 'events-exceed-total' };
    rows.push({ label, counts });
  }
  const selected = conclusion[1]?.toLowerCase();
  const weighting = { 旧版: 'old', 新版: 'new' }[selected] || selected || 'actual';
  return summarize(rows, requested.get(conclusion[2].toLowerCase()), weighting);
}

const normalize = input => typeof input === 'string' && input.length <= 1536
  ? input.trim().replace(/[ \t]+/g, ' ') : '';

// Unverified arithmetic for independent testing. Only verifyRate can report a checked verdict.
export function analyzeCohorts(input) {
  const parsed = parse(normalize(input));
  return parsed.evidence || parsed;
}

// Search tables with the same traffic total in each period and strictly interior rates.
function findReversal() {
  for (let n = 4n; n <= 12n; n++) {
    const tables = [];
    for (let b = 2n; b <= n - 2n; b++) {
      for (let a = 1n; a < b; a++) {
        for (let e = 1n; e < n - b; e++) tables.push([a,b,e,n-b]);
      }
    }
    for (const [a,b,e,f] of tables) {
      for (const [c,d,g,h] of tables) {
        if (a + e > c + g && a * d < c * b && e * h < g * f) {
          return summarize([
            { label: 'A', counts: [a,b,c,d] }, { label: 'B', counts: [e,f,g,h] },
          ], 'up');
        }
      }
    }
  }
}

// Only normalized integers, a closed comparison operator and fixed text reach Lean.
const relation = ([a,b,c,d], trend) => c + ' * ' + b + ' ' + symbols[trend] + ' ' + a + ' * ' + d;

function facts(table) {
  const { rows, totals, evidence } = table;
  const clauses = rows.map(({ counts }, i) => {
    const [a,b,c,d] = counts;
    return '(0 < ' + b + ' ∧ ' + a + ' ≤ ' + b + ' ∧ 0 < ' + d + ' ∧ ' + c + ' ≤ ' + d +
      ' ∧ ' + relation(counts, evidence.groups[i].trend) + ')';
  });
  for (const [i,total] of totals.entries()) {
    clauses.push(rows.map(r => r.counts[i]).join(' + ') + ' = ' + total);
  }
  clauses.push(relation(totals, evidence.pooled.trend));
  const { weighting, comparison, claim, sensitivity } = evidence;
  const atOld = op => 'newAtOld.1 * oldRate.2 ' + symbols[op] + ' oldRate.1 * newAtOld.2';
  const atNew = op => 'newRate.1 * oldAtNew.2 ' + symbols[op] + ' oldAtNew.1 * newRate.2';
  const goals = [atOld(sensitivity.atOldShares), atNew(sensitivity.atNewShares)];
  if (weighting !== 'actual' && comparison.trend !== claim) {
    goals.push('¬ (' + (weighting === 'old' ? atOld(claim) : atNew(claim)) + ')');
  }
  clauses.push(decompositionFacts(table, goals));
  return clauses.join(' ∧\n    ');
}

function counterexample(source) {
  const table = findReversal();
  if (!table) return { reason: 'no-witness-found' };
  const values = table.rows.flatMap(r => r.counts);
  const rule = [
    '∀ a b c d e f g h : Nat,',
    '(0 < b ∧ a ≤ b ∧ 0 < d ∧ c ≤ d ∧ c * b > a * d) →',
    '(0 < f ∧ e ≤ f ∧ 0 < h ∧ g ≤ h ∧ g * f > e * h) →',
    '(c + g) * (b + f) > (a + e) * (d + h)',
  ].join('\n      ');
  const statement = '(¬ (' + rule + ')) ∧\n    ' + facts(table);
  const [a,b,c,d,e,f,g,h] = values;
  const proof = [
    'constructor',
    '· intro rule',
    '  have predicted := rule ' + values.join(' ') + ' (by decide) (by decide)',
    '  have opposite : (' + c + ' + ' + g + ') * (' + b + ' + ' + f + ') < (' +
      a + ' + ' + e + ') * (' + d + ' + ' + h + ') := by decide',
    '  exact Nat.lt_asymm predicted opposite',
    '· decide',
  ].join('\n  ');
  return {
    kind: 'cohort-counterexample', formula: implications.general[0], candidate: 'refuted',
    evidence: table.evidence, source: source(statement, proof, fractionPrelude),
  };
}

export function cohortPlan(input, source) {
  const text = normalize(input);
  const matches = phrases => phrases.some(s => s.toLowerCase() === text.toLowerCase());
  if (matches(implications.general)) return counterexample(source);
  if (matches(implications.fixed)) {
    return {
      kind: 'fixed-mix', formula: implications.fixed[0], candidate: 'proved',
      source: readFileSync(new URL('../docs/FixedMix.lean', import.meta.url), 'utf8'),
    };
  }
  const table = parse(text);
  if (table.reason) return table;
  const { comparison, claim, weighting } = table.evidence;
  const holds = comparison.trend === claim;
  const goal = holds || weighting !== 'actual' ? '' : ' ∧\n    ¬ (' + relation(table.totals, claim) + ')';
  return {
    kind: 'cohorts', weighting, candidate: holds ? 'proved' : 'refuted',
    formula: comparison.new + ' ' + symbols[claim] + ' ' + comparison.old,
    evidence: table.evidence, source: source(facts(table) + goal, 'decide', fractionPrelude),
  };
}

export function renderCohorts(result, zh) {
  const lines = [];
  if (result.kind === 'fixed-mix') return [
    zh ? implications.fixed[1] : implications.fixed[0],
    zh ? '两期各渠道的分母均须为正。' : 'Both channels must have positive traffic in both periods.',
  ];
  if (result.kind === 'cohort-counterexample') {
    lines.push(zh ? implications.general[1] : implications.general[0]);
    if (result.checked) lines.push(zh ? '两渠道反例' : 'Two-channel counterexample');
  } else {
    const basis = zh ? { actual: '实际占比', old: '统一用旧版占比', new: '统一用新版占比' } :
      { actual: 'actual shares', old: 'old shares for both', new: 'new shares for both' };
    const { weighting } = result;
    lines.push((zh ? '原主张 · ' : 'Claim · ') + basis[weighting] +
      (zh ? ' · 新版与旧版 ' : ' · new vs old ') + result.formula);
  }
  if (!result.checked) return lines;
  const describeChange = ({ old, new: current, trend }) =>
    old + ' → ' + current + '  ' + (zh ? { up: '上升', down: '下降', equal: '持平' }[trend] : trend);
  if (result.weighting !== 'actual') {
    lines.push((zh ? '统一占比后 · ' : 'At common shares · ') + describeChange(result.comparison));
  }
  for (const group of result.groups) lines.push(group.label + ' · ' + describeChange(group));
  lines.push((zh ? '实际总体 · ' : 'Observed overall · ') + describeChange(result.pooled));
  if (result.reversal) lines.push(zh ? '辛普森悖论。渠道流量分布发生变化，总体趋势与每个渠道相反。' :
    'Simpson’s paradox. The traffic mix changed and the pooled trend reverses every channel trend.');
  lines.push(...renderDecomposition(result.decomposition, zh));
  if (result.sensitivity.differs) {
    const { atOldShares, atNewShares } = result.sensitivity;
    const labels = { up: '上升', down: '下降', equal: '持平' };
    lines.push(zh ? '趋势随参照占比而变。统一用旧版占比时' + labels[atOldShares] +
      '，统一用新版占比时' + labels[atNewShares] + '。' :
      'The reference mix matters. Old shares give ' + atOldShares +
      '. New shares give ' + atNewShares + '.');
  }
  if (result.kind === 'cohort-counterexample' ||
      (result.groups.length === 2 && result.groups.every(g => g.trend === 'up') && result.pooled.trend !== 'up')) {
    lines.push((zh ? '可再检验 · ' : 'Try checking · ') + (zh ? implications.fixed[1] : implications.fixed[0]));
  }
  return lines;
}
