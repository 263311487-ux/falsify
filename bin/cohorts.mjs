// Controlled statements about disjoint, exhaustive channels. Pool raw counts, never reduced ratios.
import { readFileSync } from 'node:fs';
import { decompose, decompositionFacts, fractionPrelude, renderDecomposition } from './decomposition.mjs';
import { parseFloor, weightBounds, boundsSource, renderBounds } from './weight-bounds.mjs';
import {
  findThreshold, parseShare, atShare, shareFacts, thresholdCertificate, renderThreshold,
  counterShare, refuteEveryMix,
} from './threshold.mjs';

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

function summarize(rows, claim, weighting = 'actual', share, limit) {
  const totals = [0n, 0n, 0n, 0n];
  const groups = rows.map(({ label, counts }) => {
    counts.forEach((x, i) => { totals[i] += x; });
    return { label, ...describe(counts) };
  });
  const pooled = describe(totals);
  const reversal = pooled.trend !== 'equal' &&
    groups.every(g => g.trend !== 'equal' && g.trend !== pooled.trend);
  const decomposition = decompose(rows, totals);
  const { old, new: current } = share ? atShare(rows, share) : {
    old: weighting === 'new' ? decomposition.oldAtNewShares : pooled.old,
    new: weighting === 'old' ? decomposition.newAtOldShares : pooled.new,
  };
  const compareRates = (x,y) => direction([x,y].flatMap(rate => rate.split('/').map(BigInt)));
  const atOldShares = compareRates(pooled.old, decomposition.newAtOldShares);
  const atNewShares = compareRates(decomposition.oldAtNewShares, pooled.new);
  const sensitivity = { atOldShares, atNewShares, differs: atOldShares !== atNewShares };
  const describePair = (before, after) => ({ old: before, new: after, trend: compareRates(before, after) });
  const evidence = { groups, pooled, reversal, claim, weighting, decomposition, sensitivity };
  if (weighting !== 'all') evidence.comparison = describePair(old, current);
  if (share) evidence.share = share;
  let proofData;
  if (rows.length === 2 && !limit) evidence.threshold = findThreshold(rows);
  if (limit) {
    const result = weightBounds(rows, limit, claim);
    evidence.bounds = result.bounds;
    proofData = result.proofData;
    if (proofData.failure) evidence.counterexample = proofData.failure.point;
  } else if (weighting === 'all') {
    const witness = counterShare(evidence.threshold, claim);
    if (witness) {
      const pair = atShare(rows, witness);
      evidence.counterexample = { share: witness, comparison: describePair(pair.old, pair.new) };
    }
  }
  return { rows, totals, evidence, proofData };
}

function parse(text) {
  const zh = text.includes('渠道');
  const parts = zh ? text.replace(/。$/, '').split('。') : text.replace(/\.$/, '').split('. ');
  if (parts.length < 3 || parts.length > 7) return unsupported;
  let end = parts.pop().trim();
  const every = zh ? /^无论两版采用哪种相同的渠道占比，新版总体转化率都(更高|更低|不变)$/.exec(end) :
    /^At every common traffic mix, overall conversion was (higher|lower|unchanged) in the new version$/i.exec(end);
  const bounded = zh ? /^两版采用相同的渠道占比且每个渠道占比至少为(\d+)\/(\d+)时，新版总体转化率都(更高|更低|不变)$/.exec(end) :
    /^At every common traffic mix with each channel share at least (\d+)\/(\d+), overall conversion was (higher|lower|unchanged) in the new version$/i.exec(end);
  const custom = zh ? /^假设两版([甲乙丙丁戊己A-Z]|[\u4e00-\u9fff]{2})渠道占比均为(\d+)\/(\d+)，/.exec(end) :
    /^At a common ([a-z]+) share of (\d+)\/(\d+), /i.exec(end);
  if (custom) end = end.slice(custom[0].length);
  const conclusion = zh ? /^(?:按(旧版|新版)渠道占比重算，)?新版总体转化率(更高|更低|不变)$/.exec(end) :
    /^(?:At (old|new) traffic shares, )?Overall conversion was (higher|lower|unchanged) in the new version$/i.exec(end);
  if (!every && !bounded && (!conclusion || (custom && conclusion[1]))) return unsupported;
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
  if (bounded || (every && rows.length > 2)) {
    const limit = parseFloor(bounded?.[1] || '0', bounded?.[2] || '1', rows.length);
    if (limit.reason) return limit;
    const direction = bounded ? bounded[3] : every[1];
    return summarize(rows, requested.get(direction.toLowerCase()), 'all', undefined, limit);
  }
  if (every) {
    return summarize(rows, requested.get(every[1].toLowerCase()), 'all');
  }
  const claim = requested.get(conclusion[2].toLowerCase());
  if (custom) {
    const share = parseShare(rows, custom[1], custom[2], custom[3]);
    if (share.reason) return share;
    return summarize(rows, claim, 'custom', share);
  }
  const selected = conclusion[1]?.toLowerCase();
  const weighting = { 旧版: 'old', 新版: 'new' }[selected] || selected || 'actual';
  return summarize(rows, claim, weighting);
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
  if (weighting === 'custom') clauses.push(shareFacts(rows, evidence, symbols));
  if (evidence.counterexample?.share) clauses.push(shareFacts(rows, { ...evidence.counterexample, claim }, symbols));
  if ((weighting === 'old' || weighting === 'new') && comparison.trend !== claim) {
    goals.push('¬ (' + (weighting === 'old' ? atOld(claim) : atNew(claim)) + ')');
  }
  clauses.push(decompositionFacts(table, goals));
  return clauses.join(' ∧\n    ');
}

// Keep concrete arithmetic decidable and prove the all-shares law separately.
function certifyTable(table, source, statement, proof) {
  const { threshold } = table.evidence;
  if (!threshold) return source(statement, proof, fractionPrelude);
  const law = thresholdCertificate(table.rows, threshold);
  const { counterexample, claim } = table.evidence;
  const negative = counterexample && refuteEveryMix(table.rows, counterexample.share, symbols[claim]);
  const goal = '(' + statement + ' ∧\n    ' + law.facts.join(' ∧\n    ') + ') ∧\n    (' + law.statement + ')' +
    (negative ? ' ∧\n    ' + negative.statement : '');
  const steps = 'constructor\n  · ' + proof.replace(/\n  /g, '\n    ') +
    (negative ? '\n  constructor' : '') + '\n  · ' + law.proof + (negative ? '\n  · ' + negative.proof : '');
  return source(goal, steps, fractionPrelude + law.prelude);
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
    evidence: table.evidence, source: certifyTable(table, source, statement, proof),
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
  if (table.proofData) {
    const { floor } = table.evidence.bounds;
    return {
      kind: 'cohorts', weighting, claim, floor, candidate: table.proofData.failure ? 'refuted' : 'proved',
      formula: 'For every common mix with each share ≥ ' + floor + ', new ' + symbols[claim] + ' old',
      evidence: table.evidence, source: boundsSource(table, source, facts(table), fractionPrelude, symbols[claim]),
    };
  }
  if (weighting === 'all') {
    return {
      kind: 'cohorts', weighting, claim, candidate: table.evidence.counterexample ? 'refuted' : 'proved',
      formula: 'For every common mix, new ' + symbols[claim] + ' old',
      evidence: table.evidence, source: certifyTable(table, source, facts(table), 'decide'),
    };
  }
  const holds = comparison.trend === claim;
  const goal = holds || weighting !== 'actual' ? '' : ' ∧\n    ¬ (' + relation(table.totals, claim) + ')';
  return {
    kind: 'cohorts', weighting, ...(weighting === 'custom' ? { share: table.evidence.share } : {}),
    candidate: holds ? 'proved' : 'refuted',
    formula: comparison.new + ' ' + symbols[claim] + ' ' + comparison.old,
    evidence: table.evidence, source: certifyTable(table, source, facts(table) + goal, 'decide'),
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
  } else if (result.weighting === 'all') {
    const condition = result.floor ? '每个渠道至少占 ' + result.floor + ' 时，' : '';
    lines.push(zh ? '原主张 · ' + condition + '所有共同渠道占比下，新版 ' + symbols[result.claim] + ' 旧版' : result.formula);
  } else {
    const basis = zh ? { actual: '实际占比', old: '统一用旧版占比', new: '统一用新版占比' } :
      { actual: 'actual shares', old: 'old shares for both', new: 'new shares for both' };
    const { weighting, share } = result;
    if (share) basis.custom = zh ? '假设两版' + share.label + '渠道占比均为' + share.value :
      'common ' + share.label + ' share of ' + share.value;
    lines.push((zh ? '原主张 · ' : 'Claim · ') + basis[weighting] +
      (zh ? ' · 新版与旧版 ' : ' · new vs old ') + result.formula);
  }
  if (!result.checked) return lines;
  const describeChange = ({ old, new: current, trend }) =>
    old + ' → ' + current + '  ' + (zh ? { up: '上升', down: '下降', equal: '持平' }[trend] : trend);
  if (result.bounds) {
    lines.push(...renderBounds(result, zh));
  } else if (result.weighting === 'all') {
    lines.push(zh ? '范围含 0% 与 100%，两渠道权重为非负整数且总和为正。' :
      'Includes 0% and 100%. Weights are nonnegative integers with positive sum.');
    if (result.counterexample) {
      const { share, comparison } = result.counterexample;
      lines.push((zh ? '反例 · ' + share.label + '占比 ' : 'Counterexample · ' + share.label + ' share ') +
        share.value + ' · ' + describeChange(comparison));
    }
  } else if (result.weighting !== 'actual') {
    lines.push((zh ? '统一占比后 · ' : 'At common shares · ') + describeChange(result.comparison));
  }
  for (const group of result.groups) lines.push(group.label + ' · ' + describeChange(group));
  const example = result.kind === 'cohort-counterexample';
  const pooledLabel = example ? (zh ? '反例总体 · ' : 'Counterexample overall · ') :
    (zh ? '实际总体 · ' : 'Observed overall · ');
  if (result.bounds && result.floor !== '0/1') {
    lines.push(zh ? '以下按原始数据及两期实际占比计算，不施加上述下限。' :
      'The following comparisons use observed counts and shares without the floor.');
  }
  lines.push(pooledLabel + describeChange(result.pooled));
  if (result.reversal) lines.push(zh ? '辛普森悖论。渠道流量分布发生变化，总体趋势与每个渠道相反。' :
    'Simpson’s paradox. The traffic mix changed and the pooled trend reverses every channel trend.');
  if (result.threshold) lines.push(renderThreshold(result.threshold, zh));
  lines.push(...renderDecomposition(result.decomposition, zh, example));
  if (result.sensitivity.differs) {
    const { atOldShares, atNewShares } = result.sensitivity;
    const labels = { up: '上升', down: '下降', equal: '持平' };
    lines.push(zh ? '趋势随参照占比而变。统一用旧版占比时' + labels[atOldShares] +
      '，统一用新版占比时' + labels[atNewShares] + '。' :
      'The reference mix matters. Old shares give ' + atOldShares +
      '. New shares give ' + atNewShares + '.');
  }
  if (result.kind === 'cohort-counterexample' ||
      (result.weighting === 'actual' && result.groups.length === 2 && result.groups.every(g => g.trend === 'up') && result.pooled.trend !== 'up')) {
    lines.push((zh ? '可再检验 · ' : 'Try checking · ') + (zh ? implications.fixed[1] : implications.fixed[0]));
  }
  return lines;
}
