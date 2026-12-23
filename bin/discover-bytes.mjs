// A known boundary in the local runtime. Fit competing increment rules
// on lengths 1..10 before choosing the next diagnostic measurement.
import { forecastIncrements } from './discover.mjs';
function measureBytes(n, ascending) {
  const data = Array.from({length:n}, (_,i) => ascending ? i+1 : i%9+1);
  const json = JSON.stringify(data);
  const bytes = new TextEncoder().encode(json).length;
  const decoded = JSON.parse(json);
  if (decoded.length !== n || decoded.some((v,i) => v !== data[i]))
    throw Error('JSON round trip failed');
  return bytes;
}

export function runBytes(solve) {
  function run(ascending) {
    const prefix = Array.from({length:5}, (_,i) => measureBytes(i+1,ascending));
    const plan = {version:1,prefix,horizon:8,events:[]};
    const trials = [];
    let state = solve(plan);
    if (state.remaining.length !== 1) throw Error('Expected one initial forecast');
    const rule = state.candidates.find(h => h.id === state.remaining[0]);
    while (state.next !== null) {
      const index = state.next;
      const predicted = rule.predictions[index];
      const value = measureBytes(index,ascending);
      plan.events.push({index,value,source:'local-json',independent:true,control:'pass'});
      state = solve(plan);
      trials.push({index,predicted,observed:String(value),status:state.status});
    }
    if (state.canExpand) {
      plan.events.push({expand:true});
      state = solve(plan);
    }
    return {plan,rule,trials,state};
  }
  const ascending = run(true);
  if (ascending.state.status !== 'unsupported') throw Error('Review the changed search bounds');
  // Revisit the same failure in a separate search. Do not credit earlier
  // observations as new evidence. These diagnostics never affect the fit.
  const training = [...ascending.plan.prefix,...ascending.trials.map(t=>Number(t.observed))];
  const rules = forecastIncrements(training,128);
  const step = rules.find(h=>h.formula.includes('I(n≥'));
  const width = rules.find(h=>h.formula.includes('digits(n)'));
  if (rules.length!==2 || !step || !width) throw Error('Review the generated increment rules');
  const contrast = Object.keys(step.predictions).map(Number)
    .find(n=>step.predictions[n]!==width.predictions[n]);
  if (!contrast) throw Error('No discriminating test in range');
  const revision = [11,12,13,contrast-1,contrast,contrast+1].map(index => {
    const patch = Number(step.predictions[index]);
    const digits = Number(width.predictions[index]);
    const observed = measureBytes(index,true);
    return {index,patch,digits,observed};
  });
  const cycling = run(false);
  return {measurement:'UTF-8 bytes of JSON.stringify(array)',source:'local-json',
    scope:'Known boundary, one runtime. Fitted with predefined increment rules.',
    contrast,formulas:[step.formula,width.formula],
    ascending,cycling,revision};
}
