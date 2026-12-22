// A controlled fault changes one decision rule. These variants run in memory.
// No source rewriting, operator-supplied code or answer labels reach a target.
import { auditPlan, evaluateControls } from './audit.mjs';
import { checkReport } from './report.mjs';
import { scanReport } from './scan.mjs';
import { reviewReport } from './review.mjs';

const decision = ok => {
  const status = ok ? 'pass' : 'fail';
  return {status,results:[{status}]};
};
function floatCompare(input,evidence,exercise) {
  const report = checkReport(input,undefined,evidence);
  const row = report.results[0];
  if (report.results.length !== 1 || !row.formula || row.evidence?.match === false) return report;
  exercise();
  const [a,op,b] = row.formula.split(' ');
  const ratio = value => {
    const [n,d] = value.split('/').map(Number);
    return n/d;
  };
  const x = ratio(a), y = ratio(b);
  return decision({'=':x === y,'<':x < y,'>':x > y,'≤':x <= y,'≥':x >= y}[op]);
}
function roundDown(input,evidence,exercise) {
  const report = scanReport(input,undefined,evidence);
  if (report.results.length !== 1 || !report.results[0].formula ||
      report.results[0].evidence?.match === false) return report;
  const {formula,percent} = report.results[0];
  const [n,d] = formula.split(' ')[0].split('/').map(BigInt);
  const digits = percent.slice(0,-1);
  const scaled = n*100n*10n**BigInt(digits.split('.')[1]?.length || 0);
  if (2n*(scaled%d) !== d) return report;
  exercise();
  return decision(scaled/d === BigInt(digits.replace('.','')));
}
// Only vary the unit of a recognized, decisive claim. Editing unknown prose
// could accidentally turn unsupported text into a parseable claim.
function changeUnit(input,points,exercise) {
  const original = reviewReport(input);
  if (original.status === 'incomplete' || original.checks.length !== 1) return original;
  const [row] = original.checks;
  if (points ? row.kind !== 'points' : !['1/5','-1/5'].includes(row.fraction)) return original;
  const altered = points ?
    row.quote.replace(/percentage\s+points?\b/i,'percent').replace(/个\s*百\s*分\s*点/,'%') :
    row.quote.replace(/\b(?:a\s+|one(?:\s+|-))fifth\b/i,'20%').replace(/五\s*分\s*之\s*一/,'20%');
  if (altered === row.quote) return original;
  exercise();
  return reviewReport(input.slice(0,row.start)+altered+input.slice(row.end));
}
const variants = [
  {id:'float', checker:'check', label:'Compare ratios using binary floating point', run:floatCompare},
  {id:'ties', checker:'scan', label:'Round exact ties down', run:roundDown},
  {id:'source', checker:'scan', label:'Ignore the supplied counts', run:(input,evidence,exercise) => {
    if (evidence !== undefined) exercise();
    return scanReport(input);
  }},
  {id:'points', checker:'review', label:'Treat percentage points as percent',
    run:(input,evidence,exercise) => changeUnit(input,true,exercise)},
  {id:'fifth', checker:'review', label:'Accept a rounded 20% as an exact fifth',
    run:(input,evidence,exercise) => changeUnit(input,false,exercise)},
];

// Construct one true and one false claim per step. Compute expectations
// independently of the checkers. Each step tests two claims for one fault.
function examples(id,i) {
  if (id === 'float') {
    // (k-1)(k+1) = k²-1 < k², even when binary division hides the difference.
    const k = 2**i, left = (k-1)+'/'+k, right = k+'/'+(k+1);
    return [left+' < '+right,left+' = '+right];
  }
  if (id === 'ties') {
    const d = 2*i;
    const nearest = Math.floor((100+i)/d);
    const show = p => '1/'+d+' = '+p+'%';
    return [show(nearest),show(nearest-1)];
  }
  if (id === 'source') {
    const show = k => 'sample: '+k*i+'/'+(100*k)+' ('+i+'%)';
    return [show(1),show(2),'sample '+i+'/100'];
  }
  if (id === 'points') {
    // Integer percentages hide small differences. Vary the base until they separate.
    const count = 102-2*i;
    const before = count+' of 100 requests failed. This week '+(count-1)+' of 100 requests failed. ';
    const prefix = 'Last week '+before+'The failure rate fell by ';
    return [prefix+'1 percentage point.',prefix+'2 percentage points.'];
  }
  if (id !== 'fifth') throw Error('Unknown variant');
  const show = offset => 'Last week '+(5*i+offset)+' of 200 requests failed. This week '+
    (4*i+offset)+' of 200 requests failed. Failures fell by a fifth.';
  return [show(0),show(1)];
}

export function candidatePair(id,i) {
  const variant = variants.find(v => v.id === id);
  if (!variant || !Number.isInteger(i) || i < 1 || i > 32) throw Error('Invalid search step');
  const [yes,no,evidence] = examples(id,i);
  return [yes,no].map((input,index) => ({
    id:'probe-'+id+'-'+i+'-'+index, checker:variant.checker,input,
    ...(evidence === undefined ? {} : {evidence}), expected:index ? 'fail' : 'pass',
  }));
}

const mistake = row => ['missed','falseAlarm','overreach'].includes(row.classification);
const known = row => ['accepted','detected','abstained'].includes(row.classification);
const identity = row => JSON.stringify([row.checker,row.input,row.evidence]);
// Export only the plan, keeping the expected labels separate from observations.
function planRows(controls) {
  return controls.map(({actual,classification,reason,...row}) => row);
}

export function mutationPlan(study) {
  return [...planRows(study.baseline.controls),...study.additions];
}

function challenge(group,variant) {
  let exercised = 0;
  const result = evaluateControls(group,{[variant.checker]:(input,evidence) =>
    variant.run(input,evidence,() => { exercised++; })});
  const first = result.controls.find(mistake);
  const status = first ? 'exposed' : result.status !== 'pass' ? 'inconclusive' :
    exercised ? 'survived' : 'untested';
  return {status,first,exercised};
}

// Include the unmodified checker as a control. Never credit a variant's crash,
// abstention, or a disagreement with an unverified label as a detection.
export function mutationStudy(plan = auditPlan(),budget = 32) {
  if (!Number.isInteger(budget) || budget < 0 || budget > 32)
    throw Error('Use a search budget from 0 to 32 steps per surviving variant.');
  const baseline = evaluateControls(plan);
  if (plan.some(r => r.checker === 'recorded'))
    throw Error('Mutation testing requires local checkers. Use --audit for recorded outcomes.');
  if (baseline.status !== 'pass') return {mode:'mutate',status:baseline.status,budget,baseline,
    reason:'baseline',variants:[],additions:[]};
  const additions = [], ids = new Set(plan.map(r => r.id)), inputs = new Set(plan.map(identity));
  const results = [];
  for (const variant of variants) {
    const {id,label,checker} = variant;
    const group = plan.filter(row => row.checker === checker);
    if (!group.length) continue;
    const before = challenge(group,variant);
    const result = {id,label,checker,before:before.status,initialExercises:before.exercised,steps:0,after:before.status};
    results.push(result);
    if (before.first) {
      result.witness = before.first;
      continue;
    }
    for (let i=1; i<=budget; i++) {
      const pair = candidatePair(id,i);
      const real = evaluateControls(pair);
      result.steps++;
      if (real.status !== 'pass') {
        result.after = 'baseline';
        result.problem = real.controls.find(row => !known(row));
        break;
      }
      const trial = challenge(pair,variant);
      if (trial.status === 'inconclusive') result.after = 'inconclusive';
      if (!trial.first) continue;
      const fresh = pair.filter(row => !inputs.has(identity(row)));
      for (const row of fresh) {
        let suffix = 1;
        const base = row.id;
        while (ids.has(row.id)) row.id = base+'-'+suffix++;
      }
      const proposed = [...plan,...additions,...fresh];
      if (proposed.length > 100 || new TextEncoder().encode(JSON.stringify(proposed)+'\n').length > 65536) {
        result.after = 'capacity';
        result.witness = trial.first;
        break;
      }
      for (const row of fresh) {
        ids.add(row.id);
        inputs.add(identity(row));
        additions.push(row);
      }
      result.after = 'exposed';
      result.witness = trial.first;
      break;
    }
  }
  const augmented = [...plan,...additions];
  const replay = evaluateControls(augmented);
  for (const variant of variants) {
    const row = results.find(r=>r.id === variant.id);
    if (!row) continue;
    const final = challenge(augmented.filter(r=>r.checker === variant.checker),variant);
    row.replay = final.status;
    row.replayExercises = final.exercised;
    if (final.first) row.witness = final.first;
  }
  const exposed = phase => results.filter(r => r[phase] === 'exposed').length;
  const observed = results.filter(r=>r.problem);
  const status = replay.status === 'fail' || observed.some(r => mistake(r.problem)) ? 'fail' :
    observed.length || replay.status !== 'pass' || exposed('replay') !== results.length ? 'incomplete' : 'pass';
  return {mode:'mutate',status,budget,baseline,variants:results,additions,
    before:exposed('before'),after:exposed('replay'),replay:replay.summary};
}

export function renderMutations(study) {
  const lines = ['falsify · mutation testing · '+study.status.toUpperCase(),
    'Original controls · '+study.baseline.controls.length+' · '+study.baseline.status];
  if (study.reason) {
    lines.push('Resolve the original checker results and coverage before testing variants.');
    for (const r of study.baseline.controls.filter(row => !known(row)))
      lines.push(r.id+' · '+r.classification);
    for (const m of study.baseline.missing) lines.push('Missing '+m.expected+' control for '+m.checker);
  } else {
    const size = study.variants.length;
    lines.push('Faults exposed · '+study.before+'/'+size+' → '+study.after+'/'+size+
      ' · Added controls '+study.additions.length);
    lines.push('Only the named local checkers are tested. Search adds examples from fixed generators.');
    for (const v of study.variants) {
      lines.push(v.id+' · '+v.label+' · '+v.before+' → '+v.replay+' · steps '+v.steps);
      if (v.after === 'capacity') lines.push('  Plan full. Candidate omitted from replay.');
      if (v.after === 'inconclusive') lines.push('  Inconclusive candidate. No confirmed error.');
      const row = v.problem || v.witness;
      if (!row) continue;
      lines.push('  '+(v.problem ? 'Original checker' : 'Variant')+' · expected '+row.expected+
        ' · observed '+row.actual+' · '+row.classification);
      // File plans may contain private data. Print generated examples only.
      if (v.steps && (v.problem || v.after === 'capacity' || study.additions.some(r=>r.id === row.id))) lines.push('  '+row.input+(row.evidence ? ' · source '+row.evidence : ''));
      else lines.push('  Control '+row.id);
    }
  }
  lines.push('Only the selected faults were tested. The new cases are targeted regressions. A fresh test is still needed.');
  return lines.join('\n');
}
