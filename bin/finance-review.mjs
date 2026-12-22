import { decimal, percentUnits } from './percent-math.mjs';

// One annual change per input. Match the whole passage, including the
// direction and both years. Never treat a change amount as the old level.
const moneyDigits = String.raw`(?:\d{1,30}|\d{1,3}(?:,\d{3}){1,9})(?:\.\d{1,12})?`;
const money = String.raw`\$\s*${moneyDigits}(?: (?:thousand|million|billion))?(?: per (?:share|dozen|unit))?`;
const percentage = String.raw`(?<pct>\d{1,30}(?:\.\d{1,6})?%)`;
const calendarDate = '(?:January|February|March|April|May|June|July|August|September|October|November|December) (?:[12]?\\d|3[01]),';
const yearOf = key => '(?<'+key+'Year>(?:19|20)\\d\\d)';
const atYear = key => '(?:in|for|during) (?:the )?(?:fiscal )?(?:year )?(?:ended (?<'+key+'Date>'+calendarDate+') )?' + yearOf(key);
const level = key => '(?<'+key+'>'+money+')';
const dated = key => level(key)+' '+atYear(key);
const verb = '(?<verb>increased|decreased|rose|fell|grew|declined|dropped)';
const change = verb+' (?:by )?'+percentage;
const move = 'an? (?<move>increase|decrease) of (?<delta>'+money+'),? or '+percentage;
const comparisonWord = '(?:from|compared (?:to|with))';
const subject = '(?:net |total |gross |adjusted |operating |consolidated |annual |other |interest |international |domestic |service |product ){0,4}' +
  '(?:sales|revenues?|income|earnings|profits?|costs?|expenses?|EBITDA|cash flow|selling expenses|assets|liabilities|' +
  'cost of (?:sales|revenues?)|research and development expenses?|capital expenditures|cash and cash equivalents|' +
  'general and administrative expenses|voyage revenues?|average selling price(?: of [a-z]+(?: [a-z]+)?)?)';
const withTitle = '(?:'+subject+'[:]? )?(?:[A-Z]{2,6} )?'+subject;
const annualTemplates = [
  change+' to '+dated('now')+' '+comparisonWord+' '+dated('old'),
  change+' from '+dated('old')+',? to '+dated('now'),
  change+' '+atYear('now')+' to '+level('now')+' '+comparisonWord+' '+dated('old'),
  verb+' (?:by )?(?<delta>'+money+'),? or '+percentage+',? from '+dated('old')+',? to '+dated('now'),
  verb+' to '+dated('now')+' '+comparisonWord+' '+dated('old')+', '+move,
  atYear('now')+' (?:was|were) '+level('now')+',? '+change+' '+comparisonWord+' '+dated('old'),
  'of '+dated('now')+' '+change+' '+comparisonWord+' '+dated('old'),
  atYear('now')+' (?:was|were) '+level('now')+', '+move+',? '+comparisonWord+' '+
    '(?:(?<repeated>'+subject+') of )?'+dated('old'),
  atYear('now')+' (?:was|were) '+level('now')+', an? (?<move>increase|decrease) of '+percentage+' '+
    comparisonWord+' '+dated('old'),
  verb+' from '+dated('old')+' to '+dated('now')+', '+move,
  verb+' (?:by )?(?<delta>'+money+'),? or '+percentage+' to '+dated('now')+' '+comparisonWord+
    ' '+level('old')+' (?:during the same period in |in )'+yearOf('old'),
  verb+' (?:by )?'+percentage+' for the twelve months of '+yearOf('now')+
    ' compared to the same twelve months in '+yearOf('old')+' to '+level('now')+' from '+level('old')+',? respectively',
];
const annualSubject = '(?<label>'+withTitle+'|the indicative rates presented by [a-z]+ [a-z]+)';
const zhMoney = moneyDigits+'(?:万|亿)?(?:美元|元)';
const zhLabel = '(?:净销售额|销售额|净利润|利润|营业收入|营收|营业成本|收入|销售费用)';
const zhVerb = '(?<verb>增长|上升|下降|减少|增加)了?';
const zhDated = key => yearOf(key)+'年(?:的)?(?<'+key+'>'+zhMoney+')';
const zhTemplates = [
  yearOf('now')+'年(?<label>'+zhLabel+')(?:为|达)?(?<now>'+zhMoney+')[，,]?(?:比|较)'+zhDated('old')+zhVerb+percentage,
  '(?<label>'+zhLabel+')从'+zhDated('old')+'(?:变为|增至|降至|到)'+zhDated('now')+'[，,]'+zhVerb+percentage,
];
const annualPatterns = [...annualTemplates.map(t => annualSubject+' '+t),...zhTemplates].map(
  pattern => new RegExp('^'+pattern.replace(/ /g,'\\s+')+'$','id'));

// Separate a limited explanation from the numeric assertion. The percentage
// verdict does not verify the cause or any other amount in that explanation.
function numericSentence(text) {
  if (text.length > 512 || !/%/.test(text) || !/[$元]/.test(text)) return;
  let body = text.trim().replace(/[.。]$/,'');
  const start = text.length-text.trimStart().length;
  const intro = /^as a result of (?:[ivx]+\) and [ivx]+\)|the above),?\s+/i.exec(body);
  if (intro) body = body.slice(intro[0].length);
  const tail = /,?\s+primarily (?:due to|reflecting)\s+([a-z ,'’()-]+(?:\$\d+(?:\.\d+)? (?:million|billion))?)$/i.exec(body);
  if (tail && !/\b(?:excluding|except|only|estimated|projected|forecast|adjusted|restated|not|revised|unaudited)\b/i.test(tail[1]))
    body = body.slice(0,tail.index);
  const offset = start + (intro?.[0].length || 0);
  for (const pattern of annualPatterns) {
    const hit = pattern.exec(body);
    if (!hit) continue;
    const g = hit.groups;
    if (g.oldYear >= g.nowYear || (g.oldDate && g.nowDate && g.oldDate !== g.nowDate)) return;
    // A short uppercase segment name may precede the metric. Ignore case for
    // the grammar, but don't accept "not", "maybe", etc. as segment names.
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

function sameLabel(a,b) {
  const clean = s => s.toLowerCase().replace(/\s+/g,' ');
  return clean(a) === clean(b) || clean(a) === clean(b)+' '+clean(b);
}
function validLabel(label) {
  if (/[\u3400-\u9fff]/.test(label) || /^the indicative rates presented by /i.test(label)) return true;
  const name = label.replace(/\s+/g,' ');
  const title = name.split(': ');
  if (title.length === 2) return sameLabel(title[1].replace(/^[A-Z]{2,6} /,''),title[0]) &&
    !/\b(?:NO|NOT|MAY|IF|EX|NON|LESS)\b/.test(title[1]);
  if (new RegExp('^'+subject+'$','i').test(name)) return true;
  const words = name.split(' ');
  return words.length % 2 === 0 && sameLabel(name,words.slice(words.length/2).join(' '));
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
function compareLevels(match) {
  const a = readLevel(match.old.quote), b = readLevel(match.now.quote);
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
  const claim = pct.quote.slice(0,-1);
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
    direction:Number(sign),low:format(low), high:format(high), ...(reason ? { reason } : {}) };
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
  if (f.status === 'skipped') return zh ? '金额精度不足。请查阅原表中位数更多的金额，再核对增减幅度。' :
    'The displayed amounts lack precision. Check the change using more precise figures from the table.';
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
