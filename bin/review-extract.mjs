// Small, closed grammar for two comparable periods. Every nonempty clause
// is accounted for. Never guess at numbers in the middle of an unknown clause.
const periods = new Map([
  ['上周', 'week-0'], ['上星期', 'week-0'], ['本周', 'week-1'], ['这周', 'week-1'], ['这星期', 'week-1'],
  ['上月', 'month-0'], ['上个月', 'month-0'], ['本月', 'month-1'], ['这个月', 'month-1'],
  ['昨天', 'day-0'], ['昨日', 'day-0'], ['今天', 'day-1'], ['今日', 'day-1'],
  ['last week', 'week-0'], ['this week', 'week-1'], ['last month', 'month-0'], ['this month', 'month-1'],
  ['yesterday', 'day-0'], ['today', 'day-1'],
]);
const enPeriods = [...periods.keys()].filter(s => /^[a-z]/.test(s)).join('|');
const trailingPeriod = new RegExp(' (' + enPeriods + ')$');
const embeddedPeriod = new RegExp(' (' + enPeriods + ')(?=,)');
const periodPattern = [...periods.keys()].join('|');
const startPeriod = new RegExp('^(' + periodPattern + ')(?=$|[^a-z])', 'i');
const integerToken = '(\\d{1,30}|\\d{1,3}(?:,\\d{3}){1,9})';
const amountToken = '(\\d{1,62}(?:\\.\\d{1,6})?)';
const zhMetrics = [
  ['refunds','(?:笔|个|单)?订单','订单(?:量|数|总数|总量|数量)?','退款(?:订单)?','笔|单|个','退款率|订单退款率','退款(?:订单)?(?:数量|总数|单量|量|数|笔数|单数|次数)'],
  ['failures','(?:次|个|条)?(?:接口|API)?请求','(?:接口|API)?请求(?:量|数|总数|总量|数量)?','失败(?:的?请求)?','次|个|条','(?:请求|接口)?失败率','(?:请求)?失败(?:请求)?(?:数量|总数|次数|数|量)'],
  ['signups','(?:(?:位|名|个)?访客|人访问)','访客(?:人数|数|量)?','(?:完成|成功)?注册','人|个|名|位','(?:访客)?注册(?:转化)?率','注册(?:人数|用户数|数量|量|数)'],
];
const enMetrics = [
  ['refunds','orders?','refunds?','(?:were |was )?refunded','refund rate','refunds|refund count|number of refunds'],
  ['failures','(?:api )?requests?','failures?','failed','(?:request )?failure rate','failures|failed requests|failure count|number of (?:failed requests|failures)'],
  ['signups','visitors?','(?:sign[ -]?ups?|registrations?)','(?:signed up|registered)','(?:sign[ -]?up|registration) rate','(?:sign[ -]?ups|registrations|number of registrations)'],
];
const facts = [], subjects = [];
function addFact(metric, pattern, reverse = false) {
  facts.push({ metric, pattern: new RegExp('^' + pattern + '$','i'), reverse });
}
function addSubjects(metric, rate, count, prefix = '') {
  for (const [kind, pattern] of [['rate',rate],['count',count]]) {
    subjects.push({ metric, kind, pattern: new RegExp('^' + prefix + '(?:' + pattern + ')','i') });
  }
}

const N = integerToken;
for (const [metric, total, label, event, unit, rate, count] of zhMetrics) {
  const action = { refunds:'处理|收到|完成|产生', failures:'处理|收到|接收|发起', signups:'接待|吸引' }[metric];
  const prefix = '(?:我们)?(?:总计|共计|一共|共|总共)?(?:(?:' + action + ')(?:了)?(?:共计|共)?|有)?';
  const denom = '(?:' + N + total + '|' + label + '(?:共计|共|有|为|是|达|合计)?' + N +
    (metric === 'signups' ? '(?:人|名|位|个)?' : '(?:' + unit + ')?') + ')';
  const times = '(?:' + unit + ')';
  const extra = { refunds:'(?:订单)?(?:发生)?', failures:'(?:请求)?', signups:'' }[metric];
  const suffix = { refunds:'数|量|笔数|单数|订单数', failures:'数|量|次数', signups:'数|量|人数' }[metric];
  const num = '(?:' + event + '(?:' + suffix + ')?(?:有|为|了|是|共计|共)?' + N + times +
    '?|' + N + times + extra + event + ')';
  addFact(metric, prefix + denom + '(?:中|里)?[,，、]?\\s*(?:其中)?(?:有)?' + num);
  addSubjects(metric,rate,count);
}
for (const [metric,total,event,verb,rate,count] of enMetrics) {
  const action = { refunds:'issued|processed|had', failures:'recorded|had', signups:'recorded|had' }[metric];
  const lead = '(?:(?:we |the site )?(?:processed|received|saw|had|logged|handled|recorded) |there were )?';
  const join = '(?:, ?(?:and |with |including |of which |and we )?| (?:and |with |including ))';
  addFact(metric,lead + N + ' ' + total + join + '(?:(?:' + action + ') )?' + N + ' ' + event);
  addFact(metric,lead + N + ' ' + total + join + N + ' ' + verb);
  addFact(metric,lead + N + ' ' + event + ' (?:out )?of ' + N + ' ' + total,true);
  addFact(metric,'(?:of |out of )' + N + ' ' + total + ', ?' + N + ' ' + verb);
  addFact(metric,N + ' (?:out )?of (?:our |the )?' + N + ' ' + total + ' ' + verb,true);
  addFact(metric,lead + N + ' ' + event + ' (?:out of|from|among|in|across) ' + N + ' ' + total,true);
  if (metric === 'refunds') {
    addFact(metric,'we refunded ' + N + ' (?:out )?of ' + N + ' orders?',true);
    addFact(metric,lead + N + ' orders?' + join + 'refunded ' + N);
  }
  addSubjects(metric,rate,count,'(?:the |our )?');
}

// Split only at punctuation outside decimal and comma-grouped numbers.
// Offsets address the decoded input, with one-based line numbers.
function clauses(text) {
  const result = [];
  let start = 0, line = 1;
  for (const token of text.matchAll(/\r\n?|\n|[，。；;]|,(?!\d)|\.(?!\d)|$/g)) {
    const chunk = text.slice(start, token.index);
    const quote = chunk.trim();
    if (quote) result.push({ quote, start: start + chunk.length - chunk.trimStart().length,
      end: start + chunk.trimEnd().length, line, join: /^[，,]$/.test(token[0]) });
    start = token.index + token[0].length;
    if (/[\r\n]/.test(token[0])) line++;
    if (result.length > 100) break;
  }
  return result;
}
function compact(value) {
  return /[\u3400-\u9fff]/.test(value) ?
    value.replace(/\s+/g, ' ').replace(/(?<!\d) | (?!\d)/g, '') : value.toLowerCase().replace(/\s+/g,' ');
}

function readFacts(quote) {
  const s = compact(quote);
  const first = startPeriod.exec(s)?.[1];
  const later = !first && (trailingPeriod.exec(s) || embeddedPeriod.exec(s));
  const period = first || later?.[1];
  if (!period) return;
  const body = first ? s.slice(first.length).replace(/^\s*[,，:：]?\s*(?:的)?/, '') :
    (s.slice(0,later.index) + s.slice(later.index+later[0].length)).replace(/^compared (?:with|to) /,'');
  // A single "订单1000笔退款" cannot supply two independent numbers.
  if (/\d\s+\d/.test(body) || body.match(/\d[\d,]*/g)?.length !== 2) return;
  for (const {metric,pattern,reverse} of facts) {
    const match = pattern.exec(body);
    if (!match) continue;
    const numbers = match.slice(1).filter(Boolean).map(v => v.replace(/,/g,''));
    if (reverse) numbers.reverse();
    const [total,events] = numbers.map(BigInt);
    if (!total || events > total) return { reason:'invalid-counts' };
    const basis = /收到|接收|received/.test(body) ? 'received' :
      /完成[了]?\d+.*订单/.test(body) ? 'completed' : undefined;
    return { metric, period, total:String(total), events:String(events), ...(basis ? { basis } : {}) };
  }
}

// Only a full pair of event and population names can establish the
// subject. A date at the end of an English clause still belongs to it.
const moreOrLess = new RegExp('^(?:we had |there were |that is )?' + integerToken +
  ' (more|fewer) (refunded orders?|refunds?|failed requests?|failures?|registrations?|signups?)' +
  '(?: (' + enPeriods + '))?(?: than (' + enPeriods + '))?$');

const zhChange = new RegExp('^(?:环比)?(下降|降低|减少|下滑|下跌|增长|上升|增加|提高|上涨|提升|跌|降|涨|高|低|多|少)(?:了)?' +
  amountToken + '(％|%|个百分点|笔|单|人|次|个)$');
const enChange = new RegExp('^(fell|dropped|declined|decreased|went down|was down|down|rose|grew|increased|went up|was up|up)' +
  ' (?:by )?' + amountToken + ' *(%|percent|percentage points?)$');
const direction = /^(?:下降|降低|减少|下滑|下跌|跌|降|少|低|fell|dropped|declined|decreased|went down|was down|down)$/;
const comparisons = /^(?:(?:比|较|与|和)(上周|上月|上个月|昨天|昨日)(?:相比)?|compared (?:with|to) (last week|last month|yesterday))[,，]?\s*/;
const baselineSuffix = / (?:from|relative to|compared (?:to|with)|vs\.?) (last week|last month|yesterday)$/;
const cadence = { 'week over week':'last week', 'month over month':'last month', 'day over day':'yesterday' };
const cadenceSuffix = / (week over week|month over month|day over day)$/;
const countUnits = { refunds:['笔','单','个'], failures:['次','个'], signups:['人'] };
const connector = /^(?:(?:so|therefore|and|but) |因此|所以|但|而)/;

function readClaim(quote) {
  let body = compact(quote).replace(connector,'');
  let period = startPeriod.exec(body)?.[1];
  if (period) body = body.slice(period.length).trim().replace(/^[,，:：]\s*/, '');
  const prefix = comparisons.exec(body);
  if (prefix) {
    body = body.slice(prefix[0].length);
    if (!period) {
      period = startPeriod.exec(body)?.[1];
      if (period) body = body.slice(period.length).trim();
    }
  }
  if (period) body = body.replace(/^的/,'');
  const difference = moreOrLess.exec(body);
  if (difference) {
    const [,digits,direction,subject,when,baseline] = difference;
    if (period && when) return;
    const metric = subject.startsWith('refund') ? 'refunds' : subject.startsWith('fail') ? 'failures' : 'signups';
    return { kind:'absolute', metric, number:digits.replace(/,/g,''), sign:direction === 'more' ? 1 : -1,
      period:period || when, baseline:baseline || prefix?.[1] || prefix?.[2] };
  }
  const suffix = baselineSuffix.exec(body) || cadenceSuffix.exec(body);
  if (suffix) body = body.slice(0,suffix.index);
  for (const {metric,kind,pattern} of subjects) {
    const label = pattern.exec(body)?.[0];
    if (!label) continue;
    let tail = body.slice(label.length).trim();
    const compared = comparisons.exec(tail);
    if ([compared,prefix,suffix].filter(Boolean).length > 1) continue;
    if (compared) tail = tail.slice(compared[0].length);
    const baseline = compared?.[1] || compared?.[2] || prefix?.[1] || prefix?.[2] ||
      cadence[suffix?.[1]] || suffix?.[1];
    const info = { metric, kind, period, baseline };
    if (/^(?:(?:环比)?(?:持平|不变|未变|保持不变|没有变化)|remained unchanged|remained the same|stayed the same|was flat|is unchanged|was unchanged|were unchanged|did not change)$/.test(tail))
      return { ...info, unchanged:true };
    const match = zhChange.exec(tail) || enChange.exec(tail);
    if (!match) continue;
    const [,word,number,unit] = match;
    if (countUnits[metric].includes(unit)) {
      if (kind !== 'count' || number.includes('.')) return;
      info.kind = 'absolute';
    } else if (/point|百分点/.test(unit)) {
      if (kind !== 'rate') return;
      info.kind = 'points';
    } else if (!['percent','%','％'].includes(unit)) return;
    return { ...info, number, sign:direction.test(word) ? -1 : 1 };
  }
}

// Do not hunt for subexpressions inside an unrecognized passage.
export function extractReview(text) {
  const sources = [], candidates = [];
  const parts = clauses(text);
  if (parts.length > 100) return { reason:'too-many-clauses' };
  for (let i=0; i<parts.length; i++) {
    const { start, line } = parts[i];
    let found;
    for (let last=i; last < Math.min(i+3,parts.length); last++) {
      if (last > i && !parts[last-1].join) break;
      const end = parts[last].end;
      const quote = text.slice(start,end);
      if (quote.length > 512) break;
      const source = readFacts(quote);
      if (source) {
        sources.push({ start,end,line,quote,...source });
        i = last;
        found = true;
        break;
      }
    }
    if (found) continue;
    const { join, ...span } = parts[i];
    let claim = span.quote.length <= 512 && readClaim(span.quote);
    if (!claim && join && parts[i+1] && parts[i+1].end - span.start <= 512) {
      const quote = text.slice(span.start,parts[i+1].end);
      claim = readClaim(quote);
      if (claim) {
        span.quote = quote;
        span.end = parts[++i].end;
      }
    }
    if (claim) {
      candidates.push({ ...span,...claim });
      continue;
    }
    const inference = !/[%％\d]|百分点/.test(span.quote) &&
      /^(?:这?(?:说明|表明|证明|意味着|可能是|可能和)|因此|所以|可见|由此|we think\b|this (?:proves|shows|means|suggests)|therefore\b|so\b)|\bmay explain\b/i.test(span.quote);
    candidates.push({ ...span, kind:inference ? 'inference' : 'unknown', reason:inference ? 'inference' : 'unsupported' });
  }
  return { sources, candidates };
}

export function samePeriods(sources) {
  if (sources.length !== 2) return false;
  const [a,b] = sources.map(s => periods.get(s.period));
  return a && b && a.slice(0,-1) === b.slice(0,-1) && a !== b;
}
export function currentPeriod(period) {
  return periods.get(period)?.endsWith('1');
}
export function matchesPeriod(period, source) {
  return !period || periods.get(period) === periods.get(source.period);
}
