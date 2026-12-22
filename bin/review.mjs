import { decodeReport } from './counts.mjs';
import { decimal, percentUnits } from './percent-math.mjs';
import { extractReview, samePeriods, currentPeriod, matchesPeriod } from './review-extract.mjs';

function asRate(row) {
  const n = BigInt(row.events), d = BigInt(row.total);
  const rounded = percentUnits(n,d,6);
  const digits = decimal(rounded,6).replace(/0+$/, '').replace(/\.$/, '');
  return (rounded * d === n * 100000000n ? '' : '≈') + digits + '%';
}

function evaluateClaim(claim, sources, problem) {
  const { kind, quote, line, start, end, reason } = claim;
  const row = { kind, quote, line, start, end };
  const skip = why => ({ ...row, status:'skipped', reason:why });
  if (reason || problem) return skip(reason || problem);
  const [old, now] = sources;
  if (claim.metric !== old.metric) return skip('metric');
  if (!matchesPeriod(claim.period,now) || !matchesPeriod(claim.baseline,old)) return skip('periods');

  const a = BigInt(old.events), b = BigInt(old.total);
  const c = BigInt(now.events), d = BigInt(now.total);
  // Relative rate change = (cb - ad) / ad. A point difference divides
  // the same numerator by bd. Never compare already rounded percentages.
  const delta = kind === 'count' ? c-a : c*b-a*d;
  const divisor = kind === 'count' ? a : kind === 'points' ? b*d : a*d;
  const points = kind === 'points';
  const places = claim.unchanged ? 6 : claim.number.split('.')[1]?.length || 0;
  const format = value => decimal(value,places) + (points ? '' : '%');
  if (!divisor && !claim.unchanged) return skip('zero-base');
  if (claim.unchanged) {
    const status = delta === 0n ? 'pass' : 'fail';
    return { ...row, status, unchanged:true, direction:delta < 0n ? -1 : delta > 0n ? 1 : 0 };
  }
  const claimed = BigInt(claim.sign) * BigInt(claim.number.replace('.',''));
  const actual = percentUnits(delta,divisor,places);
  // A rounded zero must not erase a wrong direction.
  const status = actual === claimed && delta * BigInt(claim.sign) > 0n ? 'pass' : 'fail';
  const matchesCount = status === 'fail' && kind === 'rate' &&
    (c-a) * BigInt(claim.sign) > 0n && percentUnits(c-a,a,places) === claimed;
  return { ...row, status, expected:format(actual), claimed:format(claimed),
    direction:delta < 0n ? -1 : delta > 0n ? 1 : 0,
    ...(matchesCount ? { matchesCount:true } : {}) };
}

function comparison([old,now]) {
  const a = BigInt(old.events), b = BigInt(old.total);
  const c = BigInt(now.events), d = BigInt(now.total);
  function difference(delta,base,unit) {
    if (!base) return null;
    const rounded = percentUnits(delta,base,2);
    const short = decimal(rounded,2).replace(/\.?0+$/, '');
    const approx = rounded * base !== delta * 10000n;
    return (approx ? '≈' : '') + (rounded > 0n ? '+' : '') + short + unit;
  }
  return {
    count:difference(c-a,a,'%'),
    rate:difference(c*b-a*d,a*d,'%'),
    points:difference(c*b-a*d,b*d,''),
  };
}

export function reviewReport(input) {
  const data = decodeReport(input);
  const finish = (sources, checks, reason) => {
    const summary = { passed:0, failed:0, skipped:0 };
    for (const row of checks) {
      if (row.status === 'pass') summary.passed++;
      else if (row.status === 'fail') summary.failed++;
      else summary.skipped++;
    }
    const status = reason || summary.skipped ? 'incomplete' : summary.failed ? 'fail' : 'pass';
    return { mode:'review', status, sources, checks, summary,
      ...(!reason || reason === 'no-claim' ? { comparison:comparison(sources) } : {}),
      ...(reason ? { reason } : {}) };
  };
  if (data.reason) return finish([],[],data.reason);
  const parsed = extractReview(data.text);
  if (parsed.reason) return finish([],[],parsed.reason);
  const { sources, candidates } = parsed;
  if (!sources.length && !candidates.length) return finish([],[],'empty');
  const invalid = sources.find(r => r.reason);
  // A second population, qualification or unknown time period could change
  // the meaning of otherwise valid claims. Do not select a convenient pair.
  const problem = invalid?.reason || (sources.length < 2 ? 'missing' :
    !samePeriods(sources) ? 'periods' : sources[0].metric !== sources[1].metric ? 'metric' :
    candidates.some(c => c.kind === 'unknown') ? 'context' : undefined);
  if (!invalid) {
    for (const s of sources) s.rate = asRate(s);
    if (samePeriods(sources) && currentPeriod(sources[0].period)) sources.reverse();
  }
  const checks = candidates.map(c => evaluateClaim(c,sources,problem));
  return finish(sources,checks,problem || (!checks.length ? 'no-claim' : undefined));
}

const notices = {
  'empty':['Paste a report with counts for two periods and a claim.','请粘贴包含两期计数和变化结论的报告。'],
  'invalid-utf8':['Use UTF-8 text.','请使用 UTF-8 文本。'],
  'document-too-large':['Use at most 65,536 bytes.','文本不能超过 65,536 字节。'],
  'document-unreadable':['The report file could not be read.','无法读取报告文件。'],
  'too-many-clauses':['Use at most 100 clauses.','请把报告缩短至 100 个分句以内。'],
  'missing':['Give a total and event count for each period.','请分别写出两期的总数和事件数。'],
  'periods':['Use two distinct periods of the same length and compare the later one to the earlier one.','请只保留同一时间单位的两期数据，按前期到本期比较。'],
  'invalid-counts':['A total must be positive and at least as large as its event count.','总数应大于零，且不能小于事件数。'],
  'metric':['Use the same metric in both periods and the claim.','两期数据和结论需要使用相同指标。'],
  'no-claim':['Add a claim about the change in count, rate or percentage points.','请补一条有关数量、比率或百分点变化的结论。'],
  'unsupported':['This wording is outside the supported forms. Check it separately.','暂时无法识别这段写法，请单独核对。'],
  'context':['Unrecognized text could change the comparison. Isolate one metric and its claims.','其他文字可能影响比较口径，请单独摘出同一指标的两期数据和结论。'],
  'zero-base':['The initial value is zero. Compare rates in percentage points instead.','基期值为零，无法计算相对变化。可改用百分点比较两期比率。'],
  'inference':['These counts alone cannot establish the conclusion.','仅凭这两期计数无法证实这项推断。'],
};

export function reviewNote(reason, zh, metric) {
  const note = notices[reason]?.[zh ? 1 : 0] || reason;
  if (reason !== 'inference') return note;
  const advice = {
    refunds:['Check refund reasons, order mix and a comparison group.','请补充退款原因、订单构成和同期对照。'],
    failures:['Check incident logs, traffic mix and a comparison group.','请补充故障记录、请求构成和同期对照。'],
    signups:['Check traffic sources, registration criteria and a comparison group.','请补充访客渠道、注册口径和同期对照。'],
  };
  return note + (advice[metric] ? (zh ? '' : ' ') + advice[metric][zh ? 1 : 0] : '');
}

export function reviewExplanation(row, zh, metric) {
  if (row.reason) return reviewNote(row.reason,zh,metric);
  if (row.unchanged) return zh ? ['实际下降','确实持平','实际上升'][row.direction+1] :
    ['Decreased','Unchanged','Increased'][row.direction+1];
  const unit = row.kind === 'points' ? (zh ? ' 个百分点' : ' percentage points') : '';
  const base = (zh ? '复算为 ' : 'Calculated ') + row.expected + unit;
  if (row.direction === 0) return base + (zh ? '，两期持平。' : '. The values are equal.') +
    (row.matchesCount ? (zh ? '原文数字与数量变化吻合。' : ' The claim matches the change in count.') : '');
  if (/^0(?:\.0+)?%?$/.test(row.expected))
    return base + (zh ? (row.direction < 0 ? '，舍入前略有下降。' : '，舍入前略有上升。') :
      (row.direction < 0 ? '. A small decrease before rounding.' : '. A small increase before rounding.'));
  if (!row.matchesCount) return base;
  return base + (zh ? '。原文数字与数量变化吻合。' : '. The claim matches the change in count.');
}

export function renderReview(report, zh) {
  const { sources, checks, summary } = report;
  const state = s => zh ? { pass:'吻合', fail:'不符', skipped:'未核验', incomplete:'未完成' }[s] : s.toUpperCase();
  const line = item => (zh ? '第 ' + item.line + ' 行' : 'Line ' + item.line);
  const lines = ['falsify · ' + (zh ? '报告核对' : 'Report review') + ' · ' + state(report.status)];
  if (report.reason) lines.push(reviewNote(report.reason,zh));
  for (const s of sources) if (s.rate)
    lines.push([line(s),s.period,s.events + '/' + s.total,s.rate].join(' · '));
  if (report.comparison) {
    const { count, rate, points } = report.comparison;
    const na = zh ? '基期为零' : 'zero base';
    lines.push(zh ? '数量变化 ' + (count || na) + ' · 比率相对变化 ' + (rate || na) + ' · 相差 ' + points + ' 个百分点' :
      'Count change ' + (count || na) + ' · Relative rate change ' + (rate || na) + ' · Difference ' + points + ' pp');
  }
  for (const row of checks) {
    const tag = row.kind === 'inference' ? (zh ? '证据不足' : 'Insufficient evidence') : state(row.status);
    const quote = row.quote.replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g,' ');
    lines.push([line(row),tag,quote,reviewExplanation(row,zh,sources[0]?.metric)].join(' · '));
  }
  lines.push(zh ? '吻合 ' + summary.passed + ' · 不符 ' + summary.failed + ' · 未核验 ' + summary.skipped :
    summary.passed + ' matched · ' + summary.failed + ' mismatched · ' + summary.skipped + ' unchecked');
  lines.push(zh ? '只核对原文内部算术，未查证原始数据。' : 'Arithmetic within the report only. Source data have not been verified.');
  return lines.join('\n');
}
