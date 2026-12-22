import { decimal, percentUnits } from './percent-math.mjs';

// One annual change per input. Match the whole passage, including the
// direction and both years. Never treat a change amount as the old level.
const moneyDigits = String.raw`(?:\d{1,30}|\d{1,3}(?:,\d{3}){1,9})(?:\.\d{1,12})?`;
const money = String.raw`\$\s*${moneyDigits}(?: (?:thousand|million|billion))?(?: per (?:share|dozen|unit))?`;
const percentage = String.raw`(?<pct>\d{1,30}(?:\.\d{1,6})?(?:\s*[%％]| per\s*cent))`;
const months = 'January February March April May June July August September October November December'.split(' ');
const calendarDate = '(?:'+months.join('|')+') (?:[012]?\\d|3[01]),';
const yearOf = key => '(?<'+key+'Year>(?:19|20)\\d\\d)';
const atYear = key => '(?<'+key+'Period>(?:in|for|during) (?:the )?(?:fiscal )?'+
  '(?:year (?:ended (?<'+key+'Date>'+calendarDate+') )?)?)'+yearOf(key);
const level = key => '(?<'+key+'>'+money+')';
const dated = key => level(key)+' '+atYear(key);
const previously = level('old')+' (?:reported |recorded )?'+atYear('old');
const verb = '(?<verb>increased|decreased|rose|fell|grew|declined|dropped)';
const change = verb+' (?:by )?'+percentage;
const move = 'an? (?<move>increase|decrease) of (?:(?<delta>'+money+'),? or )?'+percentage;
const byAmount = verb+' (?:by )?(?<delta>'+money+'),? or '+percentage+',?';
const comparisonWord = '(?:from|compared (?:to|with))';
const subject = '(?:net |total |gross |adjusted |operating |consolidated |annual |other |interest |international |domestic |service |product |contract ){0,4}' +
  '(?:sales|revenues?|income|earnings|profits?|costs?|expenses?|EBITDA|cash flow|selling expenses|assets|liabilities|' +
  'cost of (?:sales|revenues?)|research and development expenses?|capital expenditures|cash and cash equivalents|' +
  'general and administrative expenses|voyage revenues?|average selling price(?: of (?:shell eggs|eggs|wheat|oil))?|' +
  'voyage expenses and commissions|selling, general and administrative \\(SG&A\\) expenses|SG&A expenses?|' +
  'cash (?:generated |used )?(?:from|in) (?:investing|operating|financing) activities|' +
  'revenues? from (?:our )?(?:corporate|net-centric|retail|business) customers)';
const withTitle = '(?:'+subject+'[:]? )?(?:[A-Z]{2,6} )?'+subject;
const annualTemplates = [
  change+' to '+dated('now')+' '+comparisonWord+' '+dated('old'),
  change+' from '+dated('old')+',? to '+dated('now'),
  change+' '+atYear('now')+' to '+level('now')+' '+comparisonWord+' '+dated('old'),
  byAmount+' from '+dated('old')+',? to '+dated('now'),
  change+',? or (?<delta>'+money+'),? from '+dated('old')+',? to '+dated('now'),
  'of '+dated('now')+' '+byAmount+' '+comparisonWord+' '+dated('old'),
  '(?:was|were) '+dated('now')+',? '+comparisonWord+' '+previously+', '+move,
  '(?:was|were) '+dated('now')+', '+move+',? '+comparisonWord+' '+previously,
  atYear('now')+',? (?:was|were) '+level('now')+',? '+comparisonWord+' '+previously+', '+move,
  verb+' to '+dated('now')+' '+comparisonWord+' '+dated('old')+', '+move,
  atYear('now')+' (?:was|were) '+level('now')+',? '+change+' '+comparisonWord+' '+dated('old'),
  'of '+dated('now')+' '+change+' '+comparisonWord+' '+dated('old'),
  atYear('now')+' (?:was|were) '+level('now')+', '+move+',? '+comparisonWord+' '+
    '(?:(?<repeated>'+subject+') of )?'+dated('old'),
  verb+' from '+dated('old')+' to '+dated('now')+', '+move,
  byAmount+' to '+dated('now')+',? '+comparisonWord+' '+level('old')+
    ' (?<oldPeriod>during the same period in |in (?:fiscal )?|for (?:fiscal (?:year )?)?)'+yearOf('old'),
  verb+' (?:by )?'+percentage+' for the twelve months of '+yearOf('now')+
    ' compared to the same twelve months in '+yearOf('old')+' to '+level('now')+' from '+level('old')+',? respectively',
];
const annualSubject = '(?<label>'+withTitle+'|the indicative rates presented by Clarksons Shipping)';
const zhMoney = moneyDigits+'\\s*(?:万|亿)?(?:美元|元)';
const zhLabel = '(?:净销售额|销售额|净利润|利润|营业收入|营收|营业成本|收入|销售费用)';
const zhVerb = '(?:同比)?(?<verb>增长|上升|下降|减少|增加)了?';
const zhDated = key => yearOf(key)+'\\s*年(?:的)?\\s*(?<'+key+'>'+zhMoney+')';
const zhTemplates = [
  yearOf('old')+'\\s*年\\s*(?<label>'+zhLabel+')\\s*(?:为|达)\\s*(?<old>'+zhMoney+')\\s*[，,]\\s*'+
    yearOf('now')+'\\s*年\\s*(?<repeated>'+zhLabel+')?\\s*(?:为|达)\\s*(?<now>'+zhMoney+')\\s*[，,]\\s*'+zhVerb+'\\s*'+percentage,
  yearOf('now')+'\\s*年\\s*(?<label>'+zhLabel+')\\s*(?:为|达)?\\s*(?<now>'+zhMoney+')\\s*[，,]?\\s*'+
    '(?:比|较)\\s*'+zhDated('old')+'\\s*'+zhVerb+'\\s*'+percentage,
  '(?<label>'+zhLabel+')\\s*从\\s*'+zhDated('old')+'\\s*(?:变为|增至|降至|到)\\s*'+zhDated('now')+
    '\\s*[，,]\\s*'+zhVerb+'\\s*'+percentage,
];
const yearFirst = atYear('now')+', (?:our )?'+annualSubject+' '+byAmount+' to '+level('now')+' '+comparisonWord+' '+dated('old');
const annualPatterns = [...annualTemplates.map(t => annualSubject+' '+t),yearFirst,...zhTemplates].map(
  pattern => new RegExp('^'+pattern.replace(/ /g,'\\s+')+'$','id'));

// Separate a limited explanation from the numeric assertion. The percentage
// verdict does not verify the cause or any other amount in that explanation.
function numericSentence(text) {
  if (text.length > 512 || !/[%％]|per\s*cent/i.test(text) || !/[$元]/.test(text)) return;
  let body = text.trim().replace(/[.。]$/,'');
  const start = text.length-text.trimStart().length;
  const intro = /^as a result of (?:[ivx]+\) and [ivx]+\)|the above),?\s+/i.exec(body);
  if (intro) body = body.slice(intro[0].length);
  const tail = /,?\s+primarily (?:due to|reflecting)\s+([a-z ,'’()-]+(?:\$\d+(?:\.\d+)? (?:million|billion))?)$/i.exec(body);
  const qualification = /\b(?:exclu|inclu|except|only|estimat|project|forecast|adjust|restat|not\b|never|revis|unaudit|scope|provision|preliminar|fiscal|year|accounting|comparab|basis|assum|approxim|if\b|unless|subject to)/i;
  if (tail && !qualification.test(tail[1]))
    body = body.slice(0,tail.index);
  const offset = start + (intro?.[0].length || 0);
  for (const pattern of annualPatterns) {
    const hit = pattern.exec(body);
    if (!hit) continue;
    const g = hit.groups;
    if (!comparableYears(g) || (body.includes('同比') && Number(g.nowYear)-Number(g.oldYear) !== 1)) return;
    if (!validLabel(g.label) || (g.repeated && !sameLabel(g.label,g.repeated))) return;
    const down = s => /^(?:decreas(?:e|ed)|fell|declined|dropped|下降|减少)$/i.test(s);
    if (g.verb && g.move && down(g.verb) !== down(g.move)) return;
    if ((body.includes('增至') && down(g.verb)) || (body.includes('降至') && !down(g.verb))) return;
    function span(name) {
      const [a,b] = hit.indices.groups[name];
      const start = offset+a, end = offset+b;
      return { start,end,quote:text.slice(start,end),line:text.slice(0,start).split(/\r\n?|\n/).length };
    }
    return { old:{ ...span('old'),year:g.oldYear }, now:{ ...span('now'),year:g.nowYear },
      pct:span('pct'), delta:g.delta, sign:down(g.verb || g.move) ? -1n : 1n };
  }
}

function comparableYears(g) {
  if (g.oldYear >= g.nowYear) return false;
  if (!g.oldDate && !g.nowDate) return true;
  function monthDay(date,year) {
    const [name,day] = date.slice(0,-1).split(/\s+/);
    const month = months.findIndex(m => m.toLowerCase() === name.toLowerCase());
    const days = new Date(Date.UTC(Number(year),month+1,0)).getUTCDate();
    return Number(day) >= 1 && Number(day) <= days ? month+'-'+Number(day) : null;
  }
  const old = g.oldDate && monthDay(g.oldDate,g.oldYear);
  const now = g.nowDate && monthDay(g.nowDate,g.nowYear);
  if (g.oldDate && g.nowDate) return !!old && old === now;
  // An abbreviated prior period needs an explicit link to this fiscal year.
  return !!now && (/\bsame\s+period\b/i.test(g.oldPeriod) ||
    (/\bfiscal\b/i.test(g.nowPeriod) && /\bfiscal\b/i.test(g.oldPeriod)));
}

const metricPattern = new RegExp('^'+subject+'$','i');
const segment = /^(?:CMS|CTS|CGD|MSA|TCE) /;
function sameLabel(a,b) {
  const clean = s => s.toLowerCase().replace(/\s+/g,' ');
  const name = clean(a), metric = clean(b);
  return name === metric || name === metric+' '+metric;
}
function validLabel(label) {
  const name = label.replace(/\s+/g,' ');
  if (/[\u3400-\u9fff]/.test(name) || /^the indicative rates presented by /i.test(name)) return true;
  // Headings can repeat the metric with an optional known segment code.
  // Free-form words here could consume a negation or a qualification.
  if (metricPattern.test(name.replace(segment,''))) return true;
  for (const space of name.matchAll(/ /g)) {
    const heading = name.slice(0,space.index).replace(/:$/,'');
    const metric = name.slice(space.index+1).replace(segment,'');
    if (metricPattern.test(heading) && heading.toLowerCase() === metric.toLowerCase()) return true;
  }
  return false;
}

const magnitude = { thousand:3, million:6, billion:9, 万:4, 亿:8 };
function readLevel(quote) {
  const s = quote.toLowerCase().replace(/[\s,]/g,'');
  const digits = s.match(/\d+(?:\.\d+)?/)[0];
  const unit = s.match(/thousand|million|billion|万|亿/)?.[0];
  const currency = s.startsWith('$') ? '$' : s.endsWith('美元') ? '美元' : '元';
  const per = s.match(/per[a-z]+$/)?.[0] || '';
  const power = (magnitude[unit] || 0) - (digits.split('.')[1]?.length || 0);
  return { n:BigInt(digits.replace('.','')), power, unit:currency+per };
}

// Each displayed level may be off by half its last displayed unit.
// Represent twice each endpoint as an integer at a common decimal scale.
// For positive old amounts the relative change is monotone in each input.
function compareLevels(match, a = readLevel(match.old.quote), b = readLevel(match.now.quote)) {
  const delta = match.delta && readLevel(match.delta);
  if (!a.n || !b.n || a.unit !== b.unit || (delta && delta.unit !== a.unit)) return;
  const places = Math.max(0,-a.power,-b.power,delta ? -delta.power : 0);
  function level(x) {
    const step = 10n ** BigInt(x.power+places);
    const mid = 2n*x.n*step;
    const short = v => decimal(v,places).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/,'');
    return { lo:mid-step, hi:mid+step, mid, value:short(mid/2n), step:short(step) };
  }
  const old = level(a), now = level(b);
  const { sign,pct } = match;
  const claim = pct.quote.match(/^[\d.]+/)[0];
  const precision = claim.split('.')[1]?.length || 0;
  const amount = BigInt(claim.replace('.',''));
  const percent = n => decimal(n,precision)+'%';
  const low = [now.lo-old.hi,old.hi];
  const high = [now.hi-old.lo,old.lo];
  const format = ([n,d]) => {
    const units = percentUnits(n,d,8);
    const approx = units*d !== n*10000000000n;
    return (approx ? '≈' : '')+decimal(units,8).replace(/0+$/,'').replace(/\.$/,'')+'%';
  };
  // Orient the interval by the verb. Rounded magnitudes are monotone.
  // A claim of 0% must still describe a strictly positive movement.
  const [min,max] = sign > 0n ? [low,high] : [high,low];
  const rounded = ([n,d]) => percentUnits(sign*n,d,precision);
  const all = sign*min[0] > 0n && rounded(min) === amount && rounded(max) === amount;
  const none = sign*max[0] <= 0n || rounded(max) < amount || rounded(min) > amount;
  let status = all ? 'pass' : none ? 'fail' : 'skipped';
  let reason = status === 'skipped' ? 'precision' : undefined;
  if (delta) {
    const difference = level(delta);
    if (difference.hi < sign*min[0] || difference.lo > sign*max[0]) {
      status = 'skipped';
      reason = 'change-conflict';
    }
  }
  const source = (span,x) => ({ ...span,value:x.value,step:x.step });
  return { old:source(match.old,old), now:source(match.now,now), status,
    claimed:percent(sign*amount), expected:percent(percentUnits(now.mid-old.mid,old.mid,precision)),
    direction:Number(sign),low:format(low), high:format(high), ...(match.delta ? { delta:match.delta } : {}),
    ...(reason ? { reason } : {}) };
}

// Optional table cross-check. A finer display must fit completely inside
// the original rounding interval, including its own half-unit uncertainty.
// This keeps a mistaken scale or a pair from a different row from silently
// replacing the supplied amounts. It does not authenticate the table.
const tableAmount = new RegExp('^'+moneyDigits+'$');
export function refineFinance(original, before, after, power) {
  const skip = reason => ({status:'skipped',reason});
  if (![0,3,4,6,8,9].includes(power) || [before,after].some(
    v => typeof v !== 'string' || !tableAmount.test(v))) return skip('amount-format');
  if (original.reason === 'change-conflict') return skip('change-conflict');
  const levels = [before,after].map(readLevel);
  if (levels.some(x => x.n === 0n)) return skip('amount-format');
  for (const [i,side] of [original.old,original.now].entries()) {
    const coarse = readLevel(side.quote);
    const finer = levels[i];
    finer.power += power;
    if (finer.power >= coarse.power) return skip('not-finer');
    const ratio = 10n ** BigInt(coarse.power-finer.power);
    const offset = 2n*(finer.n-coarse.n*ratio);
    if (offset-1n < -ratio || offset+1n > ratio) return skip('outside');
    finer.unit = coarse.unit;
  }
  const match = { old:{year:original.old.year,quote:before},now:{year:original.now.year,quote:after},
    pct:{quote:original.claimed.replace(/^-/,'')},sign:BigInt(original.direction),delta:original.delta };
  return compareLevels(match,...levels);
}

export function financeReview(text) {
  const match = numericSentence(text);
  if (!match) return;
  const finance = compareLevels(match);
  if (!finance) return;
  const { old,now,status,claimed,expected,direction,reason } = finance;
  const check = { ...match.pct,kind:'finance',status,claimed,expected,direction,...(reason ? {reason} : {}) };
  return { mode:'review', status:status === 'skipped' ? 'incomplete' : status,
    sources:[old,now], checks:[check], finance,
    summary:{passed:Number(status === 'pass'),failed:Number(status === 'fail'),skipped:Number(status === 'skipped')} };
}

export function financeExplanation(f,zh) {
  if (f.reason === 'change-conflict') return zh ? '原文增减额与两期金额冲突，请核对原表。' :
    'The stated amount of change conflicts with the two amounts. Check the original table.';
  if (f.status === 'skipped') return zh ? '正文金额经过舍入。请用原表中更精确的金额复核。' :
    'The figures lack precision. Use the original table to check the change.';
  if (f.status === 'fail') return zh ? '即使考虑金额舍入，变化范围也不支持原文的方向或百分比。' :
    'Even allowing for rounding of both amounts, the direction or percentage conflicts with the figures.';
  return zh ? '考虑两期金额的舍入，整个区间都与原文的方向和百分比吻合。' :
    'Every change in this range matches the stated direction and percentage after rounding.';
}

export function financeLines(f,zh) {
  return [
    (zh ? '原文变化 ' : 'Stated change ') + (f.direction < 0 && !f.claimed.startsWith('-') ? '↓ ' : '') + f.claimed,
    (zh ? '按显示金额复算 ' : 'Using displayed amounts ') + f.expected,
    (zh ? '可能范围 ' : 'Possible range ') + f.low + (zh ? ' 至 ' : ' to ') + f.high,
    financeExplanation(f,zh),
    zh ? '两期金额各按末位半个单位估算舍入范围。只检查这项百分比，未核实来源、原因或其他数字。' :
      'Each amount may vary by half its last displayed unit. Only the percentage is checked. Sources, causes and other figures remain unverified.',
  ];
}
