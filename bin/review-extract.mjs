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
const embeddedPeriod = new RegExp(' (' + enPeriods + ')(?=,| and | with )');
const periodPattern = [...periods.keys()].join('|');
const startPeriod = new RegExp('^(' + periodPattern + ')(?=$|[^a-z]|api请求)', 'i');
const integerToken = '(\\d{1,30}|\\d{1,3}(?:,\\d{3}){1,9})';
const amountToken = '(\\d{1,62}(?:\\.\\d{1,6})?)';
const zhMetrics = [
  {
    metric:'refunds', population:'(?:笔|个|单)?订单|单', label:'订单(?:总数|总量|数量|量|数)?',
    event:'退款(?:订单)?', unit:'笔|单|个', action:'处理|收到|接到|完成|产生', extra:'(?:订单)?(?:发生)?',
    rate:'(?:订单)?退款率', count:'退款(?:订单)?(?:数量|总数|单量|笔数|单数|量|数)',
    total:'订单(?:总数|总量|数量|量|数)',
  },
  {
    metric:'failures', population:'(?:次|个|条)?(?:接口|API)?请求', label:'(?:接口|API)?请求(?:总数|总量|数量|量|数)?',
    event:'失败(?:的?请求)?', unit:'次|个|条', action:'处理|收到|接收|发起|发出', extra:'(?:请求)?',
    rate:'(?:请求|接口|API请求)?失败率', count:'(?:请求)?失败(?:请求)?(?:数量|总数|次数|数|量)',
    total:'(?:接口|API)?请求(?:总数|总量|数量|数|量|次数)',
  },
  {
    metric:'signups', population:'(?:位|名|个)?访客|人访问', label:'访客(?:总数|人数|数量|数|量)?',
    event:'(?:完成|成功)?注册|新增注册用户', unit:'人|个|名|位', action:'接待|吸引|来', extra:'',
    rate:'(?:访客)?注册(?:转化)?率', count:'(?:新增)?注册(?:人数|用户数|数量|量|数)',
    total:'访客(?:总数|人数|数量|数|量)|访客',
  },
];
const enMetrics = [
  {
    metric:'refunds', population:'orders?', event:'refunds?', verb:'(?:were |was )?refunded', action:'issued|processed|had',
    rate:'refund rate', count:'(?:number of )?(?:refunds|refunded orders)|refund count',
    total:'(?:number of |total )?orders|(?:total )?order (?:count|volume)',
  },
  {
    metric:'failures', population:'(?:api )?requests?', event:'failures?', verb:'failed', action:'recorded|had|logged',
    rate:'(?:(?:api )?request )?failure rate', count:'(?:number of )?(?:failed requests|failures)|failure count',
    total:'(?:number of |total )?(?:api )?requests|(?:total )?request (?:count|volume)',
  },
  {
    metric:'signups', population:'visitors?', event:'sign[ -]?ups?|registrations?', verb:'signed up|registered', action:'recorded|had',
    rate:'(?:sign[ -]?up|registration) rate', count:'(?:number of )?(?:sign[ -]?ups|registrations)|registration count',
    total:'(?:number of |total )?visitors|(?:total )?visitor (?:numbers|count|volume)',
  },
];
const facts = [], subjects = [];
function addFact(metric, pattern, reverse = false, inherit) {
  facts.push({ metric, pattern:new RegExp('^' + pattern + '$','i'), reverse, inherit });
}
function addSubjects(config, prefix = '') {
  for (const kind of ['rate','count','total']) {
    const pattern = new RegExp('^' + prefix + '(?:' + config[kind] + ')','i');
    subjects.push({ metric:config.metric, kind, pattern });
  }
}

const N = integerToken;
for (const config of zhMetrics) {
  const { metric, population, label, event, unit, action, extra } = config;
  const prefix = '(?:则)?(?:我们)?(?:总计|共计|一共|共|总共)?(?:(?:' + action + ')(?:了)?(?:共计|共)?|有)?';
  const denom = '(?:' + N + '(?:' + population + ')|' + label + '(?:共计|共|有|为|是|达|合计|增至|降至)?' + N +
    '(?:' + unit + ')?' + (metric === 'signups' ? '|到访的?' + N + '人' : '') + ')';
  const times = '(?:' + unit + ')';
  const suffix = { refunds:'数|量|笔数|单数|订单数', failures:'数|量|次数', signups:'数|量|人数' }[metric];
  const num = '(?:(?:' + event + ')(?:' + suffix + ')?(?:有|为|了|是|共计|共)?' + N + times +
    '?|' + N + times + extra + '(?:' + event + '))';
  const join = '(?:中|里)?[,，、]?\\s*(?:其中)?(?:也?有)?';
  addFact(metric, prefix + denom + join + num);
  addFact(metric, '(?:有)?' + num + '[,，]' + prefix + denom, true);
  if (metric === 'failures')
    addFact(metric, prefix + N + '次' + join + num, false, 'action');
  addSubjects(config);
}
for (const config of enMetrics) {
  const { metric, population, event, verb, action } = config;
  const lead = '(?:(?:we |the site |our api |it )?(?:processed|received|saw|had|logged|handled|recorded|counted|took|brought) |there (?:were|was) )?';
  const join = '(?:, ?(?:and |with |including |of which |of whom |and we )?| (?:and |with |including ))';
  const partOf = N + ' (?:out )?of (?:our |the )?' + N;
  addFact(metric,lead + N + ' ' + population + join + '(?:(?:' + action + ') )?' + N + ' (?:' + event + ')');
  addFact(metric,lead + N + ' ' + population + join + N + ' (?:' + verb + ')');
  addFact(metric,lead + N + ' (?:' + event + ') (?:of|out of|from|among|in|across) ' + N + ' ' + population,true);
  addFact(metric,'(?:of |out of )' + N + ' ' + population + ', ?' + N + ' (?:' + verb + ')');
  addFact(metric,partOf + ' ' + population + ' (?:' + verb + ')',true);
  addFact(metric,partOf + ' (?:' + verb + ')',true,'verb');
  addFact(metric,partOf + ' ' + population,true,'comparison');
  if (metric === 'refunds') {
    addFact(metric,'we refunded (?:' + partOf + ' orders?|' + N + ' orders? out of ' + N + ')',true);
    addFact(metric,lead + N + ' orders?' + join + 'refunded ' + N + '(?: of them)?');
    addFact(metric,lead + N + ' orders?' + join + N + ' that we refunded');
    addFact(metric,partOf + '(?: orders?)?',true,'refunded');
  }
  addSubjects(config,'(?:the |our )?');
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

// Keep the population verb separate from the event verb. In particular,
// "processed refunds" does not mean "processed orders".
function populationBasis(body) {
  const verb = body.match(/^(?:(?:we|the site|our api|it) )?(received|handled|processed|took) /)?.[1] ||
    body.match(/(?:^|[,，])(?:则)?(?:我们)?(?:总计|共计|一共|共|总共)?(收到|接到|接收|处理|完成|发起|发出|产生)(?!注册)/)?.[1];
  if (!verb) return;
  if (/^(?:收到|接到|接收|received|took)$/.test(verb)) return 'received';
  if (/^(?:处理|processed|handled)$/.test(verb)) return 'processed';
  if (/^(?:发起|发出)$/.test(verb)) return 'sent';
  return verb === '完成' ? 'completed' : 'created';
}

const apiLabel = /(?:api ?|接口)(?:请求|requests?|失败率)/i;
const zhLead = /^(订单周报[:：]|服务|网站)(?=上周|本周|这周|上月|本月|昨天|今天)/;
const leadMetric = { '订单周报：':'refunds', '订单周报:':'refunds', 服务:'failures', 网站:'signups' };
function readFacts(quote, previous, linked = false) {
  const raw = compact(quote);
  const heading = zhLead.exec(raw)?.[1];
  const comparison = /^compared (?:with|to) /.test(raw);
  const s = raw.replace(zhLead,'').replace(/^(?:compared (?:with|to)|then) /,'');
  const first = startPeriod.exec(s)?.[1];
  // "Compared with last week, we had ..." names the baseline only.
  if (comparison && (first || !previous || !linked)) return;
  const later = !first && (trailingPeriod.exec(s) || embeddedPeriod.exec(s));
  const period = first || later?.[1];
  if (!period) return;
  const body = first ? s.slice(first.length).replace(/^\s*[,，:：]?\s*(?:的)?/, '') :
    s.slice(0,later.index) + s.slice(later.index+later[0].length);
  // A single "订单1000笔退款" cannot supply two independent numbers.
  if (/\d\s+\d/.test(body) || body.match(/\d[\d,]*/g)?.length !== 2) return;
  for (const {metric,pattern,reverse,inherit} of facts) {
    if (heading && leadMetric[heading] !== metric) continue;
    const match = pattern.exec(body);
    if (!match) continue;
    const basis = reverse && /^[a-z]/.test(body) ? undefined : populationBasis(body);
    if (inherit) {
      // Only an immediately adjacent explicit observation of the same
      // metric may supply a missing noun or a parallel comparison verb.
      if (!previous || previous.inherited || previous.metric !== metric ||
          !samePeriods([previous,{period}])) continue;
      if (inherit === 'action' && (!basis || previous.basis !== basis)) continue;
      if (inherit === 'comparison' && !comparison) continue;
      if (inherit === 'refunded' && !/^we refunded /i.test(previous.quote)) continue;
    }
    const numbers = match.slice(1).filter(Boolean).map(v => v.replace(/,/g,''));
    if (numbers.length !== 2) continue;
    if (reverse) numbers.reverse();
    const [total,events] = numbers.map(BigInt);
    if (!total || events > total) return { reason:'invalid-counts' };
    const trend = body.includes('增至') ? 1 : body.includes('降至') ? -1 : 0;
    const pronoun = body.startsWith('it ');
    if (pronoun && (!previous || previous.metric !== metric || previous.inherited)) continue;
    const api = metric === 'failures' && (apiLabel.test(body) || body.startsWith('our api ') ||
      ((inherit === 'action' || inherit === 'verb' || pronoun) && previous.api));
    return { metric, period, total:String(total), events:String(events),
      ...(api ? { api:true } : {}), ...(trend ? { trend } : {}),
      ...(basis ? { basis } : {}), ...(inherit || pronoun ? { inherited:true } : {}) };
  }
}

const moreOrLess = new RegExp('^(?:we had |there were |that is )?(?:' + integerToken + '|' + amountToken + ' *%)' +
  ' (more|fewer) (refunded orders?|refunds?|failed requests?|failures?|registrations?|sign[ -]?ups?|orders?|requests?|visitors?)' +
  '(?: (' + enPeriods + '))?(?: than (' + enPeriods + '))?$');

const zhChangeVerb = '^(?:环比)?(下降|降低|减少|下滑|下跌|增长|上升|增加|提高|上涨|提升|跌|降|涨|高|低|多|少)(?:了)?';
const enChangeVerb = '^(fell|dropped|declined|decreased|slipped|went down|was down|were down|down|rose|grew|increased|climbed|went up|was up|were up|up) ';
const zhChange = new RegExp(zhChangeVerb + amountToken + '(％|%|个百分点|笔|单|人|次|个|位|名|条)$');
const enChange = new RegExp(enChangeVerb + '(?:by )?' + amountToken + ' *(%|percent|percentage points?)$');
// Match a complete relative change. "To a fifth" is a level and "half a
// percentage point" belongs to the existing point-difference grammar.
const zhFraction = new RegExp(zhChangeVerb + '(五分之一|四分之一|一半)$');
const enFraction = new RegExp(enChangeVerb + 'by ((?:a |one[ -])(?:fifth|quarter)|(?:one[ -])?half)$');
const denominators = { fifth:5, quarter:4, half:2, 五分之一:5, 四分之一:4, 一半:2 };
const byUnits = new RegExp('^(fell|dropped|declined|decreased|went down|rose|grew|increased|climbed|went up) by ' + integerToken + '$');
const bothPeriods = /^(?:was|were|remained|stayed) (?:exactly )?(?:the same|unchanged) (?:in )?both (weeks|months|days)$/;
const higherLower = new RegExp('^(?:was|were|is|are) ' + amountToken + ' *(%|percent|percentage points?) (higher|lower)$');
const aboveBelow = new RegExp('^(?:(?:was|is) )?' + amountToken +
  " *(%|percent|percentage points?) (above|below) (last week|last month|yesterday)'s(?: rate)?$");
const direction = /^(?:下降|降低|减少|下滑|下跌|跌|降|少|低|fell|dropped|declined|decreased|slipped|went down|was down|were down|down|lower|below)$/;
const comparisons = /^(?:(?:比|较|与|和|相对(?:于)?)(上周|上月|上个月|昨天|昨日)(?:相比)?|compared (?:with|to) (last week|last month|yesterday))[,，]?\s*/;
const baselineSuffix = / (?:from|than|relative to|compared (?:to|with)|vs\.?) (last week|last month|yesterday)(?:'s)?$/;
const enInterval = / from (last week|last month|yesterday) to (this week|this month|today)$/;
const zhInterval = /^从(上周|上月|昨天|昨日)到(本周|本月|今天|今日)[,，]?/;
const cadence = { 'week over week':'last week', 'month over month':'last month', 'day over day':'yesterday' };
const cadenceSuffix = / (week over week|month over month|day over day)$/;
const countUnits = { refunds:['笔','单','个'], failures:['次','个','条'], signups:['人','位','名'] };
const connector = /^(?:(?:so|therefore|and|but|this (?:shows|means)) |这?(?:说明|表明)|因此|所以|但|而)/;

function readClaim(quote) {
  let body = compact(quote).replace(connector,'').replace(/’/g,"'");
  const puts = body.startsWith('that puts ');
  if (puts) body = body.slice('that puts '.length);
  const relativeOnly = /^按相对变化计算[,，]/.test(body);
  if (relativeOnly) body = body.replace(/^按相对变化计算[,，]/,'');
  const interval = zhInterval.exec(body) || enInterval.exec(body);
  if (interval) body = body.replace(interval[0],'');
  let period = interval?.[2] || startPeriod.exec(body)?.[1];
  if (period && !interval) body = body.slice(period.length).replace(/^(?:'s)?\s*[,，:：]?\s*/, '');
  const prefix = interval || comparisons.exec(body);
  if (prefix && !interval) {
    body = body.slice(prefix[0].length);
    if (!period) {
      period = startPeriod.exec(body)?.[1];
      if (period) body = body.slice(period.length).trim();
    }
  }
  if (period) body = body.replace(/^的/,'');
  const difference = !puts && moreOrLess.exec(body);
  if (difference) {
    const [,digits,percent,direction,subject,when,baseline] = difference;
    if ((period && when) || (baseline && prefix) || (relativeOnly && !percent)) return;
    const metric = /^(refund|order)/.test(subject) ? 'refunds' : /^(fail|request)/.test(subject) ? 'failures' : 'signups';
    const total = /^(order|request|visitor)/.test(subject);
    const kind = percent ? (total ? 'total' : 'count') : (total ? 'total-absolute' : 'absolute');
    return { kind, metric, number:percent || digits.replace(/,/g,''), sign:direction === 'more' ? 1 : -1,
      period:period || when, baseline:baseline || prefix?.[1] || prefix?.[2] };
  }
  const suffix = baselineSuffix.exec(body) || cadenceSuffix.exec(body);
  if (suffix) body = body.slice(0,suffix.index);
  const when = trailingPeriod.exec(body);
  if (when) {
    if (period) return;
    period = when[1];
    body = body.slice(0,when.index);
  }
  for (const {metric,kind,pattern} of subjects) {
    const label = pattern.exec(body)?.[0];
    if (!label) continue;
    let tail = body.slice(label.length).trim();
    const embedded = startPeriod.exec(tail)?.[1];
    if (embedded) {
      if (period) continue;
      tail = tail.slice(embedded.length).trim();
    }
    const compared = comparisons.exec(tail);
    if ([compared,prefix,suffix].filter(Boolean).length > 1) continue;
    if (compared) tail = tail.slice(compared[0].length);
    const baseline = compared?.[1] || compared?.[2] || prefix?.[1] || prefix?.[2] ||
      cadence[suffix?.[1]] || suffix?.[1];
    const info = { metric, kind, period:period || embedded, baseline, api:apiLabel.test(label) };
    const level = kind === 'rate' && aboveBelow.exec(tail);
    if (level && !baseline && period && !relativeOnly) {
      const [,number,unit,word,base] = level;
      return { ...info, number, kind:unit.includes('point') ? 'points' : 'rate',
        baseline:base, sign:direction.test(word) ? -1 : 1 };
    }
    if (puts) continue;
    const relative = relativeOnly || tail.startsWith('相对');
    if (relative) tail = tail.replace(/^相对/,'');
    const fraction = zhFraction.exec(tail) || (body[label.length] === ' ' && body.endsWith(' ' + tail) && enFraction.exec(tail));
    if (fraction) {
      const [,word,phrase] = fraction;
      const denominator = denominators[phrase.split(/[ -]/).pop()];
      return { ...info, denominator, sign:direction.test(word) ? -1 : 1 };
    }
    if (kind === 'count') tail = tail.replace(/ by count$/,'');
    const both = bothPeriods.exec(tail);
    if (both && !baseline && !relative) {
      const base = { weeks:'last week', months:'last month', days:'yesterday' };
      return { ...info, baseline:base[both[1]], unchanged:true };
    }
    const units = !relative && kind !== 'rate' && byUnits.exec(tail);
    if (units) return { ...info, kind:kind === 'total' ? 'total-absolute' : 'absolute',
      number:units[2].replace(/,/g,''), sign:direction.test(units[1]) ? -1 : 1 };
    if (!relative && /^(?:(?:环比)?(?:持平|不变|未变|保持不变|没有变化)|remained unchanged|remained the same|stayed the same|was flat|were flat|is unchanged|was unchanged|were unchanged|did not change)$/.test(tail))
      return { ...info, unchanged:true };
    if (kind === 'rate') tail = tail.replace(/ half a percentage point$/,' 0.5 percentage point');
    const alt = higherLower.exec(tail);
    const match = alt ? [alt[0],alt[3],alt[1],alt[2]] : zhChange.exec(tail) || enChange.exec(tail);
    if (!match) continue;
    const [,word,number,unit] = match;
    if (relative && !['percent','%','％'].includes(unit)) return;
    if (countUnits[metric].includes(unit)) {
      if (kind === 'rate' || number.includes('.')) return;
      info.kind = kind === 'total' ? 'total-absolute' : 'absolute';
    } else if (/point|百分点/.test(unit)) {
      if (kind !== 'rate') return;
      info.kind = 'points';
    } else if (!['percent','%','％'].includes(unit)) return;
    return { ...info, number, sign:direction.test(word) ? -1 : 1 };
  }
}

// A conjunction can separate two complete observations or the total and
// events in a single observation. Split only when both halves parse.
function pairedFacts(span) {
  for (const token of span.quote.matchAll(/ and /ig)) {
    const left = span.quote.slice(0,token.index);
    const right = span.quote.slice(token.index+token[0].length);
    const a = readFacts(left);
    if (!a || a.reason) continue;
    const b = readFacts(right,{ ...a, quote:left });
    if (!b) continue;
    return [
      { ...span, quote:left, end:span.start+left.length,...a },
      { ...span, quote:right, start:span.end-right.length,...b },
    ];
  }
}

function isInference(quote) {
  // Only independent interpretations may leave another claim checkable.
  // A qualification, negation or an unrecognized metric can change its scope.
  if (/[%％\d]|百分点|口径|样本|数据|统计|范围|仅|只|未|不|并非|退款|失败|注册|订单|请求|访客|counts?|data|only|neither|not\b|never|no\b|refund|fail|sign[ -]?up|registr|order|request|visitor/i.test(quote)) return false;
  const cause = /^(?:这?(?:说明|表明|证明|意味着|可能是|可能和)|因此|所以|可见|由此|we think\b|this (?:proves|shows|means|suggests)|therefore\b|so\b)/i;
  const outcome = /改善|提升|提高|好转|变好|变差|造成的|有关|导致的|有效|improved|helped|worked|got better|caused (?:it|the change)/i;
  return (cause.test(quote) && outcome.test(quote)) || /\bmay explain the change$/i.test(quote);
}

// Do not hunt for subexpressions inside an unrecognized passage.
export function extractReview(text) {
  const sources = [], candidates = [];
  const parts = clauses(text);
  if (parts.length > 100) return { reason:'too-many-clauses' };
  let previous;
  for (let i=0; i<parts.length; i++) {
    const { start, line } = parts[i];
    let found;
    for (let last=i; last < Math.min(i+3,parts.length); last++) {
      if (last > i && !parts[last-1].join) break;
      const end = parts[last].end;
      const quote = text.slice(start,end);
      if (quote.length > 512) break;
      if (/ and /i.test(quote) && quote.match(/\d[\d,]*/g)?.length === 4) {
        const pair = pairedFacts({ start,end,line,quote });
        if (pair) {
          sources.push(...pair);
          previous = undefined;
          i = last;
          found = true;
          break;
        }
      }
      const source = readFacts(quote,previous,parts[i-1]?.join);
      if (source) {
        sources.push({ start,end,line,quote,...source });
        previous = sources[sources.length-1];
        i = last;
        found = true;
        break;
      }
    }
    if (found) continue;
    previous = undefined;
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
    const inference = isInference(span.quote);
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
