import { financeReview, financeLines } from './finance-review.mjs';
import { decodeReport } from './counts.mjs';
import { decimal, percentUnits } from './percent-math.mjs';
import { extractReview, samePeriods, currentPeriod, matchesPeriod } from './review-extract.mjs';

function showRatio(n, d, places, suffix) {
  const rounded = percentUnits(n,d,places);
  const digits = decimal(rounded,places).replace(/0+$/, '').replace(/\.$/, '');
  const exact = rounded * d === n * 100n * 10n ** BigInt(places);
  return (exact ? '' : '≈') + digits + suffix;
}

function evaluateClaim(claim, sources, problem) {
  const { kind, quote, line, start, end, reason } = claim;
  const row = { kind, quote, line, start, end };
  const skip = why => ({ ...row, status:'skipped', reason:why });
  if (reason || problem) return skip(reason || problem);
  const [old, now] = sources;
  if (claim.metric !== old.metric || (claim.api && !old.api)) return skip('metric');
  if (!matchesPeriod(claim.period,now) || !matchesPeriod(claim.baseline,old)) return skip('periods');

  const a = BigInt(old.events), b = BigInt(old.total);
  const c = BigInt(now.events), d = BigInt(now.total);
  const total = kind === 'total' || kind === 'total-absolute';
  if (kind === 'absolute' || kind === 'total-absolute') {
    const delta = total ? d-b : c-a, claimed = BigInt(claim.sign) * BigInt(claim.number);
    return { ...row, status:delta === claimed && delta !== 0n ? 'pass' : 'fail',
      expected:String(delta), claimed:String(claimed), direction:delta < 0n ? -1 : delta > 0n ? 1 : 0 };
  }
  // Relative rate change = (cb - ad) / ad. A point difference divides
  // the same numerator by bd. Never compare already rounded percentages.
  const delta = total ? d-b : kind === 'count' ? c-a : c*b-a*d;
  const divisor = total ? b : kind === 'count' ? a : kind === 'points' ? b*d : a*d;
  const points = kind === 'points';
  if (!divisor && !claim.unchanged) return skip('zero-base');
  if (claim.unchanged) {
    const status = delta === 0n ? 'pass' : 'fail';
    return { ...row, status, unchanged:true, direction:delta < 0n ? -1 : delta > 0n ? 1 : 0 };
  }
  const sign = BigInt(claim.sign);
  // Apply the same precision rule to the verdict and any mix-up hints.
  // A word fraction has no rounding interval. Even a single count matters.
  function result(matches, values) {
    const status = matches(delta,divisor) ? 'pass' : 'fail';
    const suggest = status === 'fail' && !points;
    const matchesCount = suggest && kind !== 'count' && matches(c-a,a);
    const matchesTotal = suggest && !total && matches(d-b,b);
    return { ...row, status, ...values,
      direction:delta < 0n ? -1 : delta > 0n ? 1 : 0,
      ...(matchesCount ? { matchesCount:true } : {}), ...(matchesTotal ? { matchesTotal:true } : {}) };
  }
  if (claim.denominator) {
    const denominator = BigInt(claim.denominator);
    const matches = (diff,base) => base > 0n && diff * denominator === sign * base;
    return result(matches,{ expected:showRatio(delta,divisor,8,'%'), claimed:showRatio(sign,denominator,8,'%'),
      fraction:sign + '/' + denominator });
  }
  const places = claim.number.split('.')[1]?.length || 0;
  const format = value => decimal(value,places) + (points ? '' : '%');
  const claimed = sign * BigInt(claim.number.replace('.',''));
  const actual = percentUnits(delta,divisor,places);
  // A rounded zero must not erase a wrong direction.
  const matches = (diff,base) => base > 0n && diff * sign > 0n && percentUnits(diff,base,places) === claimed;
  const rounded = actual * divisor !== delta * 100n * 10n ** BigInt(places);
  return result(matches,{ expected:format(actual), claimed:format(claimed),
    ...(rounded ? { beforeRounding:showRatio(delta,divisor,8,points ? '' : '%') } : {}) });
}

function comparison([old,now], checks) {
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
    ...(checks.some(s => s.kind === 'total' || s.kind === 'total-absolute') ? { total:difference(d-b,b,'%') } : {}),
    count:difference(c-a,a,'%'),
    rate:difference(c*b-a*d,a*d,'%'),
    points:difference(c*b-a*d,b*d,''),
  };
}

function inconsistentTrend(sources) {
  const now = sources.find(s => currentPeriod(s.period));
  const old = sources.find(s => !currentPeriod(s.period));
  // An earlier "rose to" refers to an unobserved third period.
  if (old.trend) return true;
  return now.trend && (BigInt(now.total)-BigInt(old.total))*BigInt(now.trend) <= 0n;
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
      ...(!reason || reason === 'no-claim' ? { comparison:comparison(sources,checks) } : {}),
      ...(reason ? { reason } : {}) };
  };
  if (data.reason) return finish([],[],data.reason);
  const annual = financeReview(data.text);
  if (annual) return annual;
  const parsed = extractReview(data.text);
  if (parsed.reason) return finish([],[],parsed.reason);
  const { sources, candidates } = parsed;
  if (!sources.length && !candidates.length) return finish([],[],'empty');
  const invalid = sources.find(r => r.reason);
  // A second population, qualification or unknown time period could change
  // the meaning of otherwise valid claims. Do not select a convenient pair.
  const financial = !sources.length && /(?:\$\s*\d|元)/.test(data.text) && /(?:19|20)\d{2}/.test(data.text);
  const problem = invalid?.reason || (financial ? 'annual' : sources.length < 2 ? 'missing' :
    !samePeriods(sources) ? 'periods' : sources[0].metric !== sources[1].metric ? 'metric' :
    sources[0].api !== sources[1].api ? 'metric' :
    sources[0].basis && sources[1].basis && sources[0].basis !== sources[1].basis ? 'basis' :
    inconsistentTrend(sources) ? 'trend' :
    candidates.some(c => c.kind === 'unknown') ? 'context' : undefined);
  if (!invalid) {
    for (const s of sources) s.rate = showRatio(BigInt(s.events),BigInt(s.total),6,'%');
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
  'annual':['Could not identify one comparable change. Check the years, metric, positive amounts, units and percent. Keep any qualifications.','未能识别一项可比的年度变化。请核对两期年份、同一指标的正数金额、单位和百分比，保留原文的限定条件。'],
  'missing':['Give a total and event count for each period.','请分别写出两期的总数和事件数。'],
  'periods':['Use two distinct periods of the same length and compare the later one to the earlier one.','请只保留同一时间单位的两期数据，按前期到本期比较。'],
  'invalid-counts':['A total must be positive and at least as large as its event count.','总数应大于零，且不能小于事件数。'],
  'metric':['Use the same metric in both periods and the claim.','两期数据和结论需要使用相同指标。'],
  'trend':['Check whether the direction of the total follows from the two counts.','请核对总量的“增至”或“降至”是否与两期计数一致。'],
  'basis':['The totals use different definitions. Check which items were included in each period.','两期总量的口径不同。请核对每期统计的是收到、处理还是完成的数量。'],
  'no-claim':['Add a claim about the total, event count, rate or percentage points.','请补一条有关总量、事件数、比率或百分点变化的结论。'],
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
  if (row.kind === 'absolute') return (zh ? '事件数差额 ' : 'Change in event count ') + row.expected;
  if (row.kind === 'total-absolute') return (zh ? '总量差额 ' : 'Change in total ') + row.expected;
  const unit = value => row.kind !== 'points' ? '' : zh ? ' 个百分点' :
    /^-?1(?:\.0+)?$/.test(value) ? ' percentage point' : ' percentage points';
  const exact = row.fraction ? (zh ? '原文要求精确变化 ' : 'Exact change claimed ') +
    row.fraction + ' (' + row.claimed + ')' + (zh ? '，' : '. ') : '';
  const detail = row.beforeRounding ? row.beforeRounding + unit(row.beforeRounding) +
    (zh ? '，按原文精度舍入为 ' : ', which rounds to ') : '';
  const base = exact + (zh ? '复算为 ' : 'Calculated ') + detail + row.expected + unit(row.expected);
  const hint = row.matchesCount && row.matchesTotal ?
    (zh ? '原文数字与事件数和总量的变化都吻合。' : 'The claim matches both the event count change and the total change.') :
    row.matchesCount ? (zh ? '原文数字与事件数变化吻合。' : 'The claim matches the change in event count.') :
    row.matchesTotal ? (zh ? '原文数字与总量变化吻合。' : 'The claim matches the change in total.') : '';
  if (row.direction === 0) return base + (zh ? '，两期持平。' : '. The values are equal.') +
    (hint ? (zh ? '' : ' ') + hint : '');
  if (/^0(?:\.0+)?%?$/.test(row.expected))
    return base + (zh ? (row.direction < 0 ? '，舍入前略有下降。' : '，舍入前略有上升。') :
      (row.direction < 0 ? '. A small decrease before rounding.' : '. A small increase before rounding.'));
  return hint ? base + (zh ? '。' : '. ') + hint : base;
}

// A suggested description of the observed counts, never an edit to the report.
// Keep the original metric and periods. Avoid any inference about the cause.
export function describeReview(data, zh) {
  if (!data.comparison || !data.checks.some(row => row.status !== 'skipped')) return '';
  const [old,now] = data.sources;
  const labels = {
    refunds:['refunds','退款笔数','refund rate','退款率','Orders','订单量'],
    failures:['failures','失败次数','failure rate','失败率','Requests','请求量'],
    signups:['signups','注册人数','registration rate','注册率','Visitors','访客人数'],
  };
  const [events,count,rate,share,population,total] = old.api ?
    ['API failures','API 请求失败次数','API failure rate','API 请求失败率','API requests','API 请求量'] : labels[old.metric];
  function note(change) {
    if (!change || !/^[+-]/.test(change)) return '';
    return zh ? '（' + (change.startsWith('-') ? '减少' : '增加') + change.slice(1) + '）' :
      ' (' + (change.startsWith('-') ? 'down ' : 'up ') + change.slice(1) + ')';
  }
  let lead = '';
  if (data.comparison.total) {
    lead = (zh ? total + '从' + old.period + '的 ' + old.total + ' 变为' + now.period + '的 ' + now.total :
      population + ' went from ' + old.total + ' ' + old.period + ' to ' + now.total + ' ' + now.period) +
      note(data.comparison.total) + (zh ? '。' : '.');
    if (!data.checks.some(s => s.status !== 'skipped' && !s.kind.startsWith('total'))) return lead;
    if (!zh) lead += ' ';
  }
  const equal = BigInt(old.events)*BigInt(now.total) === BigInt(now.events)*BigInt(old.total);
  const show = s => !equal && old.rate === now.rate ? s.events + '/' + s.total : s.rate;
  const change = note(data.comparison.count);
  if (zh) {
    const detail = equal ? '两期' + share + '均为 ' + old.rate : share + '从 ' + show(old) + ' 变为 ' + show(now);
    return lead + count + '从' + old.period + '的 ' + old.events + ' 变为' + now.period + '的 ' + now.events + change + '。' + detail + '。';
  }
  const detail = equal ? 'The ' + rate + ' was ' + old.rate + ' in both periods.' :
    'The ' + rate + ' changed from ' + show(old) + ' to ' + show(now) + '.';
  const name = s => s.events === '1' ? events.slice(0,-1) : events;
  return lead + 'We recorded ' + old.events + ' ' + name(old) + ' ' + old.period + ' and ' +
    now.events + ' ' + name(now) + ' ' + now.period + change + '. ' + detail;
}

export function renderReview(report, zh) {
  const { sources, checks, summary } = report;
  const state = s => zh ? { pass:'吻合', fail:'不符', skipped:'未核验', incomplete:'未完成' }[s] : s.toUpperCase();
  const line = item => (zh ? '第 ' + item.line + ' 行' : 'Line ' + item.line);
  const lines = ['falsify · ' + (zh ? '报告核对' : 'Report review') + ' · ' + state(report.status)];
  if (report.finance) {
    lines[0] = 'falsify · ' + (zh ? '仅核对正文' : 'Text only') + ' · ' + state(report.status);
    for (const s of sources) lines.push([line(s),s.year,s.quote.replace(/\s+/g,' ')].join(' · '));
    lines.push(...financeLines(report.finance,zh));
    return lines.join('\n');
  }
  if (report.reason) lines.push(reviewNote(report.reason,zh));
  for (const s of sources) if (s.rate) {
    const parts = [line(s),s.period,s.events + '/' + s.total,s.rate];
    if (s.inherited) parts.push(zh ? '指标承接前文，请核对原文。' : 'Metric carried over. Check the source wording.');
    lines.push(parts.join(' · '));
  }
  if (report.comparison) {
    const { total, count, rate, points } = report.comparison;
    if (total) lines.push((zh ? '总量变化 ' : 'Total change ') + total);
    const na = zh ? '基期为零' : 'zero base';
    lines.push(zh ? '事件数变化 ' + (count || na) + ' · 比率相对变化 ' + (rate || na) + ' · 相差 ' + points + ' 个百分点' :
      'Event count change ' + (count || na) + ' · Relative rate change ' + (rate || na) + ' · Difference ' + points + ' pp');
  }
  for (const row of checks) {
    const tag = row.kind === 'inference' ? (zh ? '证据不足' : 'Insufficient evidence') : state(row.status);
    const quote = row.quote.replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g,' ');
    lines.push([line(row),tag,quote,reviewExplanation(row,zh,sources[0]?.metric)].join(' · '));
  }
  lines.push(zh ? '吻合 ' + summary.passed + ' · 不符 ' + summary.failed + ' · 未核验 ' + summary.skipped :
    summary.passed + ' matched · ' + summary.failed + ' mismatched · ' + summary.skipped + ' unchecked');
  const wording = describeReview(report,zh);
  if (wording) lines.push((zh ? '可改写为 · ' : 'Suggested wording · ') + wording);
  lines.push(zh ? '只核对原文内部算术，未查证原始数据。' : 'Arithmetic within the report only. Source data have not been verified.');
  return lines.join('\n');
}
