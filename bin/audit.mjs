// Challenge the actual checkers. The plan is built before the first observation.
// Only the input and any separately supplied counts reach the target.
import { checkReport } from './report.mjs';
import { scanReport } from './scan.mjs';
import { reviewReport } from './review.mjs';

const methods = {
  check: (input,evidence) => checkReport(input,undefined,evidence),
  scan: (input,evidence) => scanReport(input,undefined,evidence),
  review: input => reviewReport(input),
};
const identifier = value => typeof value === 'string' && /^[a-z][a-z0-9._-]{0,63}$/i.test(value);
const groupOf = row => row.checker === 'recorded' ? 'recorded/'+row.method : row.checker;
const verdicts = ['pass','fail','incomplete'];
const outcomes = {
  pass:       { pass:'accepted', fail:'falseAlarm', incomplete:'unresolved' },
  fail:       { pass:'missed', fail:'detected', incomplete:'unresolved' },
  incomplete: { pass:'overreach', fail:'overreach', incomplete:'abstained' },
};

export function validate(plan) {
  const seen = new Set(), inputs = new Set();
  if (!Array.isArray(plan) || !plan.length || plan.length > 100) throw Error('Use 1–100 audit controls.');
  for (const [i,row] of plan.entries()) {
    const invalid = () => { throw Error('Invalid audit control ' + (i+1) + '. See docs/audit/README.md.'); };
    if (!row || typeof row !== 'object' || Array.isArray(row) ||
        Object.keys(row).some(k => !['id','checker','input','evidence','expected','expectedReason','method','observed'].includes(k))) invalid();
    const {id,checker,input,evidence,expected} = row;
    const recorded = checker === 'recorded';
    if (recorded) {
      if (!identifier(row.method) || evidence !== undefined ||
          (row.observed !== undefined && !verdicts.includes(row.observed))) invalid();
    } else if (typeof checker !== 'string' || !Object.prototype.hasOwnProperty.call(methods,checker) ||
               row.method !== undefined || row.observed !== undefined) invalid();
    if (!identifier(id) || seen.has(id) || typeof input !== 'string' ||
        !input.trim() || !verdicts.includes(expected) ||
        (row.expectedReason !== undefined &&
          (recorded || expected !== 'incomplete' || !identifier(row.expectedReason))) ||
        (evidence !== undefined && (checker === 'review' || typeof evidence !== 'string'))) invalid();
    const key = JSON.stringify([groupOf(row),input,evidence]);
    if (inputs.has(key)) invalid();
    seen.add(id);
    inputs.add(key);
  }
}

export function observe(row, targets = methods) {
  const { checker,input,evidence } = row;
  if (checker === 'recorded') return {actual:row.observed || 'unavailable'};
  try {
    const report = targets[checker](input,evidence);
    const results = report?.checks || report?.results;
    if (Array.isArray(results) && (results.length || identifier(report.reason)) &&
        results.every(r => ['pass','fail'].includes(r?.status) ||
          (r?.status === 'skipped' && identifier(r.reason)))) {
      const actual = report.reason || results.some(r => r.status === 'skipped') ? 'incomplete' :
        results.some(r => r.status === 'fail') ? 'fail' : 'pass';
      const reason = report.gaps?.[0]?.reason || results.find(r => r.reason)?.reason || report.reason;
      if (actual === report.status && (!reason || identifier(reason))) return { actual, ...(reason ? {reason} : {}) };
    }
  } catch {
    // Do not publish exceptions, raw input or a made-up verdict for a broken method.
  }
  return { actual:'unavailable' };
}

// A batch of all correct or all incorrect examples cannot distinguish a
// useful checker from a constant answer. Require both for every method.
export function evaluateControls(plan, targets = methods) {
  validate(plan);
  const summary = { detected:0, missed:0, accepted:0, falseAlarm:0, abstained:0,
    overreach:0, unresolved:0, unavailable:0 };
  const controls = plan.map(row => {
    const result = observe(row,targets);
    // A matching refusal for the wrong reason does not demonstrate the intended check.
    const mismatch = row.expectedReason && result.actual === 'incomplete' && row.expectedReason !== result.reason;
    const classification = mismatch ? 'unresolved' : outcomes[row.expected][result.actual] || 'unavailable';
    summary[classification]++;
    return { ...row,...result,classification };
  });
  const missing = [];
  for (const checker of new Set(plan.map(groupOf))) {
    for (const expected of ['pass','fail']) {
      if (!plan.some(row => groupOf(row) === checker && row.expected === expected))
        missing.push({ checker,expected });
    }
  }
  const status = summary.missed || summary.falseAlarm || summary.overreach ? 'fail' :
    missing.length || summary.unresolved || summary.unavailable ? 'incomplete' : 'pass';
  return { mode:'audit',status,summary,missing,controls };
}

// Construct known truths by design. Each group contains a valid input and
// a single changed assumption, observation or inference that should fail.
export function auditPlan() {
  const plan = [];
  const add = (id,checker,input,expected,evidence,expectedReason) => plan.push({
    id, checker, input, expected, ...(evidence === undefined ? {} : {evidence}),
    ...(expectedReason ? {expectedReason} : {}),
  });
  for (const n of [1,7,31]) {
    const equal = n+'/'+(10*n)+' = '+(n+1)+'/'+(10*(n+1));
    add('equal-'+n,'check',equal,'pass');
    add('strict-'+n,'check',equal.replace(' = ',' < '),'fail');
    const counts = 'rate '+n+'/100';
    const display = (a,b) => 'rate: '+a+'/'+b+' ('+n+'%)';
    add('record-'+n,'scan',display(n,100),'pass',counts);
    add('substitution-'+n,'scan',display(2*n,200),'fail',counts);
    add('percent-'+n,'scan',display(n,100).replace('('+n+'%', '('+(n+1)+'%'),'fail');
    const facts = 'Last week '+(10*n)+' of '+(100*n)+' requests failed. This week '+
      (8*n)+' of '+(80*n)+' requests failed. ';
    add('count-'+n,'review',facts+'Failures fell by 20%.','pass');
    add('inference-'+n,'review',facts+'The failure rate fell by 20%.','fail');
    add('cause-'+n,'review',facts+'Failures fell by 20%. This proves product quality improved.','incomplete',undefined,'inference');
  }
  add('no-base','check','1/0 > 1/2','incomplete',undefined,'zero-denominator');
  add('continued','scan','2/4 = 50%²','incomplete',undefined,'ambiguous');
  add('missing-total','scan','rate: 8/100 (8%)','incomplete','metric,count,total\nrate,8,','missing-total');
  // Reverse the correct verdict while keeping the same operators and wording.
  // The same draft can be correct or incorrect depending on its source.
  for (const n of [1,7,31]) {
    const higher = n+'/'+(10*n)+' < '+(n+1)+'/'+(10*n);
    add('higher-'+n,'check',higher,'pass');
    add('unequal-'+n,'check',higher.replace(' < ',' = '),'fail');
    const draft = 'rate: '+n+'/100 ('+n+'%)';
    add('plain-'+n,'scan',draft,'pass');
    add('different-'+n,'scan',draft,'fail','rate '+(n+1)+'/100');
    add('larger-'+n,'scan','rate: '+(2*n)+'/200 ('+n+'%)','pass','rate '+(2*n)+'/200');
    const facts = 'Last week '+(10*n)+' of '+(100*n)+' requests failed. This week '+
      (4*n)+' of '+(50*n)+' requests failed. ';
    add('lower-rate-'+n,'review',facts+'The failure rate fell by 20%.','pass');
    add('wrong-count-'+n,'review',facts+'Failures fell by 20%.','fail');
  }
  return plan;
}

// A deliberately shallow checker. It sees the input and evidence only.
// Keep it fixed to reproduce how the first controls could be gamed.
export function shortcutTrial(plan) {
  const reply = (status,reason) => ({status,results:[reason ? {status:'skipped',reason} : {status}]});
  const targets = {
    check: q => q.includes('/0') ? reply('incomplete','zero-denominator') : reply(q.includes('=') ? 'pass' : 'fail'),
    scan: (q,e) => q.includes('²') ? reply('incomplete','ambiguous') :
      e?.endsWith(',') ? reply('incomplete','missing-total') : reply(e && q.includes('/100') ? 'pass' : 'fail'),
    review: q => q.includes('proves') ? reply('incomplete','inference') :
      reply(q.includes('failure rate') ? 'fail' : 'pass'),
  };
  return evaluateControls(plan,targets);
}

// An explicit stronger hypothesis, deliberately beyond arithmetic alone.
// The hidden reference NEVER goes to the first checker. In the last trial
// both inputs are derived from the same wrong copy.
export function challengeCounts(events=8,total=100,factor=2,targets=methods) {
  if (![events,total,factor].every(Number.isSafeInteger) || events < 0 || events > total ||
      total < 1 || total > 1000000 || factor < 2 || factor > 100)
    throw Error('Use 0–1,000,000 events within a positive total up to 1,000,000 and a multiplier of 2–100.');
  const correct = events+'/'+total;
  const changed = events*factor+'/'+(total*factor);
  // Six decimal places. All products are safe integers under the input limits.
  const percent = (Math.floor((events*200000000+total)/(2*total))/1000000).toFixed(6).replace(/\.?0+$/,'');
  const claim = counts => 'rate: '+counts+' ('+percent+'%)';
  const reference = 'rate '+correct;
  const trial = (id,source) => {
    const pair = [correct,changed].map((counts,index) => ({
      id:index ? 'changed' : 'original', checker:'scan', input:claim(counts),
      expected:index ? 'fail' : 'pass', ...(source ? {evidence:source(counts)} : {}),
    }));
    const { controls,status } = evaluateControls(pair,targets);
    return {id,status,controls};
  };
  return { reference, factor, trials:[
    trial('arithmetic'),
    trial('independent',() => reference),
    trial('copied',counts => 'rate '+counts),
  ] };
}

export function runAudit(custom) {
  if (custom !== undefined) return { ...evaluateControls(custom), scope:'custom' };
  const plan = auditPlan();
  const result = evaluateControls(plan);
  const shortcut = shortcutTrial(plan);
  // The first design ended at the missing-total case. Preserve that historical comparison.
  const firstSize = plan.findIndex(r => r.id === 'missing-total')+1;
  const initial = shortcutTrial(plan.slice(0,firstSize));
  const discrimination = {
    firstSize, initial:initial.status, current:shortcut.status,
    missed:shortcut.summary.missed, falseAlarm:shortcut.summary.falseAlarm,
    wrong:shortcut.controls.filter(row => row.expected !== row.actual).map(row => row.id),
  };
  const substitution = challengeCounts();
  const transfer = challengeCounts(13,37,3);
  const prefix = 'Last week 10 of 100 requests failed. This week 8 of 80 requests failed. ';
  const wording = evaluateControls([
    { id:'valid',checker:'review',input:prefix+'Failures fell by 20%.',expected:'pass' },
    { id:'digits',checker:'review',input:prefix+'The failure rate fell by 20%.',expected:'fail' },
    { id:'words',checker:'review',input:prefix+'The failure rate fell by a fifth.',expected:'fail' },
  ]);
  // Keep broad claims next to, but separate from, the supported contract.
  const probes = { substitution, transfer, wording, discrimination };
  const counterexample = substitution.trials[0].controls[1];
  return { ...result,scope:'built-in',probes,
    broadClaim:counterexample.classification === 'missed' ? 'refuted' : 'unresolved',
    limitations:[
      'The controls cover selected generated inputs and the stated decision rules only.',
      'A separate file can repeat the same mistake. Check the origin of the counts.',
      'Other wording, hidden causes and errors outside the tested families remain open.',
      'Both sets of counts use the same template. Independent validation remains open.',
    ] };
}

export function renderAudit(report) {
  const {summary:s,controls,missing,probes} = report;
  const lines = ['falsify · '+report.scope+' controls · '+report.status.toUpperCase(),
    'Detected '+s.detected+' · missed '+s.missed+' · accepted '+s.accepted+' · false alarms '+s.falseAlarm,
    'Correctly deferred '+s.abstained+' · overreach '+s.overreach+' · unresolved '+s.unresolved+' · unavailable '+s.unavailable];
  for (const row of controls) {
    if (report.scope === 'custom' || !['accepted','detected','abstained'].includes(row.classification))
      lines.push(row.id+' · expected '+row.expected+(row.expectedReason ? ' ('+row.expectedReason+')' : '')+
        ' · observed '+row.actual+(row.reason ? ' ('+row.reason+')' : '')+' · '+row.classification);
  }
  if (controls.some(row => row.checker === 'recorded'))
    lines.push('Recorded outcomes were supplied by the operator. No external test was run.');
  for (const m of missing) lines.push('Missing '+m.expected+' control for '+m.checker);
  if (probes) {
    const d = probes.discrimination;
    lines.push('', 'Can a keyword-only checker pass without doing arithmetic?',
      'First '+d.firstSize+' controls · '+d.initial+' · All '+controls.length+' · '+d.current+
      ' ('+d.missed+' missed, '+d.falseAlarm+' false alarms)');
    lines.push('', 'Does correct arithmetic guarantee the right counts? '+report.broadClaim.toUpperCase());
    for (const experiment of [probes.substitution,probes.transfer]) {
      lines.push('Reference '+experiment.reference+' · test '+experiment.trials[0].controls[1].input);
      for (const trial of experiment.trials)
        lines.push('  '+trial.id+' · original '+trial.controls[0].classification+' · substitution '+trial.controls[1].classification);
    }
    const [,digits,words] = probes.wording.controls;
    lines.push('False rate claim · “20%” '+digits.classification+' · “a fifth” '+words.classification);
    lines.push(...report.limitations);
  }
  lines.push('Scope limited to these controls. No probability of truth was estimated.');
  return lines.join('\n');
}
