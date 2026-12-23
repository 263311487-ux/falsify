// Exact integer forecasts. The browser runs the same closed set of rules.
// No strings from the plan are interpreted as code.
function requireField(ok, message) {
  if (!ok) throw Error(message);
}
function fields(o, names) {
  return o && typeof o === 'object' && !Array.isArray(o) &&
    Object.keys(o).length === names.length &&
    names.every(k => Object.prototype.hasOwnProperty.call(o,k));
}
const prefixValue = x => Number.isSafeInteger(x) && Math.abs(x) <= 1000000000;
const sourceId = x => typeof x === 'string' && /^[A-Za-z][A-Za-z0-9_.-]{0,31}$/.test(x);
const exactValue = x => Number.isSafeInteger(x) ||
  (typeof x === 'string' && /^(?:0|-?[1-9][0-9]{0,59})$/.test(x));

// Newton's forward series on n=1,2,... . Integer arithmetic also handles
// predictions much larger than the input values.
function differences(values) {
  const result = [];
  for (let row = values; row.length; row = row.slice(1).map((x,i) => x-row[i])) result.push(row[0]);
  while (result.length > 1 && !result[result.length-1]) result.pop();
  return result;
}
function polynomial(coeffs,n) {
  let choose = 1n, value = 0n;
  for (const [i,c] of coeffs.entries()) {
    if (i) choose = choose * BigInt(n-i) / BigInt(i);
    value += c * choose;
  }
  return value;
}
function expression(terms) {
  return terms.filter(([v]) => v !== 0n).map(([v,s],i) => {
    const abs = v < 0n ? -v : v;
    return (v < 0n ? (i ? ' − ' : '−') : i ? ' + ' : '') +
      (abs === 1n && s ? '' : String(abs) + (s ? '·' : '')) + s;
  }).join('') || '0';
}
// On explicit expansion the observer can also ask to change coordinates.
// Infer integer changes from the training prefix, then sum them to make
// predictions in the original units. add() rechecks every training value.
function generateChanges(values,add) {
  const delta = values.slice(1).map((x,i) => x-values[i]);
  const count = delta.length;
  const use = (formula,change) => add('increments','x(n) = x(n−1) + (' + formula + ')',1,
    (series,i) => series[i-1]+change(i+1));
  // Repeat a full cycle of changes. Require two complete cycles.
  for (let p=1; 2*p<=count; p++) {
    const pattern = delta.slice(0,p);
    use('Δ cycle [' + pattern.join(', ') + '] from n=2', n => pattern[(n-2)%p]);
  }
  if (count<5) return;
  // Fit a change in slope at the first departure from a constant increment.
  // Two distinct rival mechanisms: a step, or a decimal-width effect.
  const base = delta[0];
  const pivot = delta.findIndex(x => x!==base);
  if (pivot>=3) {
    const offset = delta[pivot]-base;
    const boundary = pivot+2;
    use(expression([[base,''],[offset,'I(n≥'+boundary+')']]),
      n => base + (n>=boundary ? offset : 0n));
    if (boundary===10) use(expression([[base,''],[offset,'(digits(n)−1)']]),
      n => base + offset*BigInt(String(n).length-1));
    // A step may stop partway through a final increment at a hard limit.
    const cap = values[boundary-1];
    if ((base>0n && delta[pivot]>=0n && delta[pivot]<base) ||
        (base<0n && delta[pivot]<=0n && delta[pivot]>base)) {
      const name = base>0n ? 'min' : 'max';
      add('saturation','x(n) = ' + name + '(' + expression([[1n,'x(n−1)'],[base,'']]) + ', ' + cap + ')',
        1,(s,i) => {
          const y = s[i-1]+base;
          return (base>0n ? y>cap : y<cap) ? cap : y;
        });
    }
  }
  // Rounded proportional change with a small denominator. Exact signed
  // division is essential when negative readings are possible.
  for (let q=2n;q<=10n;q++) for (let p=1n;p<=2n*q;p++) {
    let a=p,b=q;
    while (b) [a,b]=[b,a%b];
    if (a!==1n) continue; // Reduced fractions only.
    for (const ceil of [false,true]) {
      const scale = x => {
        const y=p*x, r=y%q;
        return y/q + (ceil && r>0n ? 1n : !ceil && r<0n ? -1n : 0n);
      };
      if (scale(values[0])!==values[1]) continue;
      const fn=ceil?'ceil':'floor';
      add('ratio','x(n) = '+fn+'('+p+'·x(n−1)/'+q+')',1,(s,i)=>scale(s[i-1]));
    }
  }
}

// The live byte example extends only the step and digit rules beyond the
// regular horizon. Both are fitted without seeing the later measurements.
export function forecastIncrements(prefix,end) {
  requireField(Array.isArray(prefix) && prefix.length>=3 && prefix.length<=16 && [...prefix].every(prefixValue) &&
    Number.isInteger(end) && end>prefix.length && end<=1000,'Invalid increment forecast');
  return generate(prefix.map(x=>BigInt(x)),end,true,true,true);
}

function generate(values,end,expanded,adapt=false,incrementsOnly=false) {
  const start = values.length;
  const rules = new Map();
  // Equivalent forecasts get one vote within the entire declared horizon.
  function add(family,formula,seed,predict) {
    if (incrementsOnly && family!=='increments') return;
    const series = values.slice(0,seed);
    for (let i=seed; i<end; i++) {
      const x = predict(series,i);
      if (i < start && x !== values[i]) return;
      series.push(x);
    }
    const forecast = series.slice(start).map(String);
    const key = forecast.join(',');
    const existing = rules.get(key);
    if (existing) {
      existing.aliases.push(formula);
      return;
    }
    const predictions = Object.fromEntries(forecast.map((x,i) => [start+i+1,x]));
    rules.set(key,{id:(expanded ? 'R' : 'H') + (rules.size+1),family,formula,predictions,aliases:[]});
  }
  if (incrementsOnly) {
    generateChanges(values,add);
    return [...rules.values()];
  }
  const span = expanded ? 6n : 3n;
  for (let a = -span; a <= span; a++) {
    const b = values[1] - a * values[0];
    add('affine','x(n) = ' + expression([[a,'x(n−1)'],[b,'']]),1,
      (s,i) => a*s[i-1]+b);
  }
  const coeffs = differences(values);
  if (coeffs.length <= (expanded ? 8 : 5)) {
    const rhs = expression(coeffs.map((c,j) => [c,j ? 'C(n−1,'+j+')' : '']));
    add('polynomial','x(n) = ' + rhs,0,(_,i) => polynomial(coeffs,i+1));
  }
  for (let p=1; p <= (expanded ? start-1 : Math.floor(start/2)); p++) {
    add('periodic','x(n) = x(n−'+p+')',p,(s,i) => s[i-p]);
  }
  if (start >= 4) {
    const limit = expanded ? 4n : 2n;
    for (let a = -limit; a <= limit; a++) for (let b = -limit; b <= limit; b++) {
      if (!b) continue;
      const c = values[2] - a*values[1] - b*values[0];
      const rhs = expression([[a,'x(n−1)'],[b,'x(n−2)'],[c,'']]);
      add('recurrence','x(n) = ' + rhs,2,(s,i) => a*s[i-1]+b*s[i-2]+c);
    }
  }
  if (expanded) {
    if (adapt) generateChanges(values,add);
    for (let m=2n; m<=64n; m++) {
      if (values.some(v => v < 0n || v >= m)) continue;
      const step = (values[1]-values[0]+m)%m;
      if (!step || !values.some((v,i) => i && v < values[i-1])) continue;
      add('modular','x(n) = (x(n−1) + '+step+') mod '+m,1,(s,i) => (s[i-1]+step)%m);
    }
  }
  return [...rules.values()];
}

function rank(candidates, indices) {
  const ranked = indices.map(index => {
    const bins = new Map();
    for (const h of candidates) {
      const key = h.predictions[index];
      bins.set(key,(bins.get(key)||0)+1);
    }
    const counts = [...bins.values()];
    return {index,guaranteed:counts.length ? candidates.length-Math.max(...counts) : 0,
      possible:counts.length ? candidates.length-Math.min(...counts) : 0};
  });
  return ranked.sort((a,b) => b.guaranteed-a.guaranteed || b.possible-a.possible || a.index-b.index);
}

function validateDiscovery(plan) {
  requireField(fields(plan,['version','prefix','horizon','events']) && plan.version===1, 'Invalid discovery plan');
  const {prefix,horizon,events} = plan;
  requireField(Array.isArray(prefix) && prefix.length>=3 && prefix.length<=16 && [...prefix].every(prefixValue),
    'Use 3–16 integer terms between −1000000000 and 1000000000');
  requireField(Number.isInteger(horizon) && horizon>=1 && horizon<=8, 'Horizon must be 1–8');
  requireField(Array.isArray(events) && events.length<=2*horizon+1, 'Invalid events');
  const indexes = new Set(), sources = new Map(), invalid = new Set();
  let expanded = false;
  for (const e of events) {
    if (fields(e,['expand'])) {
      requireField(!expanded && (e.expand === true || e.expand === 'adapt'), 'Only one expansion is allowed');
      expanded = true;
      continue;
    }
    if (fields(e,['withdraw'])) {
      requireField(sources.has(e.withdraw) && !invalid.has(e.withdraw), 'Unknown or already invalid source');
      invalid.add(e.withdraw);
      continue;
    }
    requireField(fields(e,['index','value','source','control','independent']), 'Invalid observation fields');
    requireField(Number.isInteger(e.index) && e.index>prefix.length && e.index<=prefix.length+horizon &&
      !indexes.has(e.index), 'Observed index must be untried and in the horizon');
    indexes.add(e.index);
    requireField(e.value === null || exactValue(e.value), 'Use a safe integer, decimal integer string or null');
    requireField(['pass','fail','unknown'].includes(e.control), 'Invalid control');
    requireField(sourceId(e.source) && typeof e.independent === 'boolean' &&
      (!sources.has(e.source) || sources.get(e.source) === e.independent), 'Invalid or inconsistent source');
    sources.set(e.source,e.independent);
    if (e.control === 'fail') invalid.add(e.source);
  }
  return invalid;
}

function discoveryState(plan, invalid, expansion) {
  const {prefix,horizon,events} = plan;
  const end = prefix.length+horizon;
  const tried = new Set(), valid = new Map();
  const initial = prefix.map(x => BigInt(x));
  const history = [];
  let values = initial.slice();
  let candidates = generate(values,end,false), survivors = candidates;
  let prior = null, confirmed = 0;
  const reason = e => !e.independent ? 'shared-source' : e.control==='fail' ? 'failed-control' :
    invalid.has(e.source) ? 'invalid-source' : e.control==='unknown' ? 'unknown-control' :
    e.value===null ? 'missing' : 'used';
  const state = () => !candidates.length ? 'unsupported' : !survivors.length ? 'conflict' :
    survivors.length===1 ? 'narrowed' : 'open';
  const ids = group => group.map(h => h.id);
  function fits(h,e) {
    return h.predictions[e.index] === String(e.value);
  }
  function training() {
    const data = initial.slice();
    while (valid.has(data.length+1)) data.push(BigInt(valid.get(data.length+1).value));
    return data;
  }
  const mayExpand = data => !prior && !survivors.length && tried.size<horizon && data.length<=16 &&
    data.every(x => x >= -1000000000n && x <= 1000000000n);
  const refitSources = new Set();
  for (const e of events) {
    const before = ids(survivors);
    let code;
    if (e.expand) {
      const data = training();
      // Do not silently train on a different prefix after a later withdrawal.
      if (!mayExpand(data) || data.length !== expansion) code = 'invalid-expansion';
      else {
        prior = {status:state(),fitThrough:values.length,candidates,remaining:before};
        values = data;
        candidates = generate(values,end,true,e.expand==='adapt');
        survivors = candidates;
        for (const row of valid.values()) {
          refitSources.add(row.source);
          if (row.index>values.length) survivors = survivors.filter(h => fits(h,row));
        }
        confirmed = 0;
        code = 'expanded';
      }
    } else if (e.withdraw) code = 'withdrawn';
    else {
      tried.add(e.index);
      code = reason(e);
      if (code==='used') {
        valid.set(e.index,e);
        survivors = survivors.filter(h => fits(h,e));
        if (survivors.length) confirmed++;
      }
    }
    const remaining = ids(survivors);
    history.push({index:e.index??null,source:e.source??e.withdraw??null,reason:code,used:code==='used',
      remaining,excluded:e.expand ? [] : before.filter(id => !remaining.includes(id))});
  }
  const indices = Array.from({length:horizon},(_,i) => prefix.length+i+1).filter(n => !tried.has(n));
  const ranking = rank(survivors,indices);
  const contrast = ranking.find(r => r.possible>0);
  const next = contrast?.index ?? (survivors.length && indices.length ? indices[0] : null);
  let status = state();
  if (status==='open' && !contrast) status='indistinguishable';
  // An explicit pair of unrestricted continuations. Complete any gaps with
  // zero, interpolate all known terms and perturb just the queried coordinate.
  const target = next ?? indices[0] ?? end+1;
  const through = Math.max(target-1,...valid.keys());
  const data = Array.from({length:through},(_,i) =>
    initial[i] ?? BigInt(valid.get(i+1)?.value ?? 0));
  const first = polynomial(differences(data),target);
  const witness = {index:target,first:String(first),alternative:String(first+1n)};
  const used = [...valid.values()];
  return {
    status, next, purpose:next===null ? null : contrast ? 'distinguish' : 'retest',
    canExpand:!events.some(e => e.expand) && mayExpand(training()),
    expanded:!!prior,adapted:!!prior && events.some(e=>e.expand==='adapt'),fitThrough:values.length,candidates,remaining:ids(survivors),history,
    dependencies:[],witness,confirmed:survivors.length ? confirmed : 0,prior,ranking,
    refitSources:[...refitSources],sources:[...new Set(used.map(e => e.source))]
  };
}

export function discover(plan) {
  const invalid = validateDiscovery(plan);
  const cut = plan.events.findIndex(e => e.expand);
  let expansion = null;
  if (cut >= 0) {
    const earlier = {...plan,events:plan.events.slice(0,cut)};
    const before = discoveryState(earlier,validateDiscovery(earlier),null);
    requireField(before.canExpand,'Expand only after exhaustion with room for a fresh test');
    expansion = plan.prefix.length;
    const used = new Set(before.history.filter(r => r.used).map(r => r.index));
    while (used.has(expansion+1)) expansion++;
  }
  const result = discoveryState(plan,invalid,expansion);
  result.dependencies = result.sources.filter(source => {
    const replay = discoveryState(plan,new Set([...invalid,source]),expansion);
    return replay.expanded !== result.expanded || replay.remaining.some(id => !result.remaining.includes(id));
  });
  return result;
}
