// A finite set of declared rivals and bounded observations. Shared verbatim
// with the offline page. No files, model calls or device access.
function check(condition, message) {
  if (!condition) throw new Error(message);
}
function record(value, keys, label) {
  check(value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === keys.length &&
    keys.every(k => Object.prototype.hasOwnProperty.call(value, k)),
    'Invalid fields in ' + label);
}
function list(value, min, max, label) {
  check(Array.isArray(value) && value.length >= min && value.length <= max,
    'Invalid length for ' + label);
}
function words(value, max) {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= max;
}
function identifier(value) {
  return typeof value === 'string' && /^[A-Za-z][A-Za-z0-9_.-]{0,31}$/.test(value);
}
function scalar(value) {
  return Number.isFinite(value) && Math.abs(value) <= Number.MAX_SAFE_INTEGER;
}
function bounds(value) {
  return Array.isArray(value) && value.length === 2 && scalar(value[0]) &&
    scalar(value[1]) && value[0] <= value[1];
}
function validate(plan) {
  const keys = ['version','question','hypotheses','tests','observations'];
  if (plan?.target !== undefined) keys.push('target');
  record(plan, keys, 'plan');
  check(plan.version === 1 && words(plan.question, 500), 'Invalid version or question');
  list(plan.hypotheses, 2, 12, 'hypotheses');
  list(plan.tests, 1, 32, 'tests');
  list(plan.observations, 0, 2 * plan.tests.length, 'observations');
  const ids = [];
  for (const h of plan.hypotheses) {
    record(h, ['id','label'], 'hypothesis');
    check(identifier(h.id) && !ids.includes(h.id) && words(h.label, 240), 'Invalid or duplicate hypothesis');
    ids.push(h.id);
  }
  const tests = new Map(), sources = new Map();
  for (const t of plan.tests) {
    record(t, ['id','label','source','independent','cost','predictions'], 'test');
    check(identifier(t.id) && !tests.has(t.id) && words(t.label, 240), 'Invalid or duplicate test');
    check(identifier(t.source) && typeof t.independent === 'boolean' &&
      (!sources.has(t.source) || sources.get(t.source) === t.independent), 'Inconsistent or invalid source');
    sources.set(t.source, t.independent);
    check(Number.isInteger(t.cost) && t.cost >= 1 && t.cost <= 1000000, 'Invalid cost');
    record(t.predictions, ids, 'predictions');
    const numeric = bounds(t.predictions[ids[0]]);
    for (const id of ids) {
      const p = t.predictions[id];
      list(p, 1, 32, 'prediction');
      check(numeric ? bounds(p) : new Set(p).size === p.length && p.every(v => words(v, 120)),
        'Inconsistent or invalid predictions');
    }
    tests.set(t.id, { ...t, numeric });
  }
  if (plan.target !== undefined) {
    const target = plan.target;
    record(target, ['tests','atLeast'], 'target');
    list(target.tests, 1, plan.tests.length, 'target tests');
    const reference = tests.get(target.tests[0]);
    check(scalar(target.atLeast) && reference?.numeric &&
      new Set(target.tests).size === target.tests.length, 'Invalid target');
    for (const name of target.tests) {
      const t = tests.get(name);
      check(t?.numeric && t.independent &&
        ids.every(id => t.predictions[id].every((v,i) => v === reference.predictions[id][i])),
        'Target tests must predict the same quantity on independent channels');
    }
  }
  const observed = new Set(), invalid = new Set(), seen = new Set();
  for (const o of plan.observations) {
    if (o?.withdraw !== undefined) {
      record(o, ['withdraw'], 'withdrawal');
      check(seen.has(o.withdraw) && !invalid.has(o.withdraw), 'Unknown or already invalid source');
      invalid.add(o.withdraw);
      continue;
    }
    record(o, ['test','control','value'], 'observation');
    const t = tests.get(o.test);
    check(t && !observed.has(o.test), 'Unknown or repeated test');
    check(['pass','fail','unknown'].includes(o.control), 'Invalid control');
    check(o.value === null || (t.numeric ? bounds(o.value) : words(o.value, 120)), 'Invalid observation');
    if (o.control === 'fail') invalid.add(t.source);
    observed.add(o.test);
    seen.add(t.source);
  }
  check(new TextEncoder().encode(JSON.stringify(plan)).length <= 65536, 'Plan exceeds 65536 bytes');
  return { ids, tests, observed, invalid };
}

function matches(p, value) {
  return typeof value === 'string' ? p.includes(value) : p[0] <= value[1] && value[0] <= p[1];
}

// Evaluate every distinct membership pattern. Endpoints alone miss the
// interior of [0,2] when its two rivals predict [0,0] and [2,2].
function contrast(t, remaining) {
  const sets = remaining.map(id => t.predictions[id]);
  const points = [...new Set(sets.flat())];
  const counts = [];
  function tally(contains) {
    const count = sets.filter(contains).length;
    if (count > 0) counts.push(remaining.length - count);
  }
  if (t.numeric) {
    points.sort((a,b) => a-b);
    for (const [i,x] of points.entries()) {
      tally(p => matches(p, [x,x]));
      if (i > 0) tally(([lo,hi]) => lo <= points[i-1] && hi >= x);
    }
  } else {
    for (const x of points) tally(p => matches(p, x));
  }
  return { guaranteed: Math.min(...counts), possible: Math.max(...counts) };
}

export function explore(plan) {
  const { ids, tests, observed, invalid } = validate(plan);
  // A failed control retracts *every* inference using that source, including
  // earlier ones. Recompute the full history with present knowledge.
  let remaining = ids;
  const accepted = [];
  const sameQuantity = new Set(plan.target?.tests);
  // Individual overlaps do not imply joint compatibility. For a declared
  // common measurand every bound must hold for the same point.
  const compatible = (id, evidence) => {
    let lo = -Infinity, hi = Infinity;
    for (const a of evidence) {
      if (!a.fits(id)) return false;
      if (sameQuantity.has(a.test)) {
        lo = Math.max(lo, a.value[0]);
        hi = Math.min(hi, a.value[1]);
        if (lo > hi) return false;
      }
    }
    return true;
  };
  const history = plan.observations.map(o => {
    if (o.withdraw) return { test:null, source:o.withdraw, used:false, reason:'withdrawn', remaining, excluded:[] };
    const t = tests.get(o.test);
    const reason = !t.independent ? 'shared-source' : o.control === 'fail' ? 'failed-control' :
      invalid.has(t.source) ? 'invalid-source' : o.control === 'unknown' ? 'unknown-control' :
      o.value === null ? 'missing' : 'used';
    const used = reason === 'used';
    const before = remaining;
    if (used) {
      const fits = id => matches(t.predictions[id], o.value);
      accepted.push({ source: t.source, fits, test:t.id, value:o.value });
      remaining = before.filter(id => compatible(id, accepted));
    }
    return { test: t.id, used, reason, remaining, excluded: before.filter(id => !remaining.includes(id)) };
  });

  // Leave out each entire channel, even when two readings back each other up.
  const dependencies = [...new Set(accepted.map(a => a.source))].filter(source =>
    ids.some(id => !remaining.includes(id) && compatible(id, accepted.filter(a => a.source !== source))));

  const direct = accepted.filter(a => sameQuantity.has(a.test));
  const ranking = [];
  for (const t of tests.values()) {
    if (observed.has(t.id)) continue;
    const blocked = !t.independent ? 'shared-source' : invalid.has(t.source) ? 'invalid-source' :
      remaining.length < 2 ? 'no-contrast' : null;
    let candidate = t;
    if (sameQuantity.has(t.id) && direct.length) {
      const min = Math.max(...direct.map(a => a.value[0]));
      const max = Math.min(...direct.map(a => a.value[1]));
      candidate = { ...t, predictions: Object.fromEntries(remaining.map(id => {
        const [lo,hi] = t.predictions[id];
        return [id, [Math.max(lo,min), Math.min(hi,max)]];
      })) };
    }
    const { guaranteed, possible } = blocked ? { guaranteed: 0, possible: 0 } : contrast(candidate, remaining);
    const reason = blocked || (guaranteed ? 'separates' : possible ? 'partial' : 'no-contrast');
    ranking.push({ id: t.id, guaranteed, possible, cost: t.cost, eligible: possible > 0, reason });
  }
  ranking.sort((a,b) => b.guaranteed - a.guaranteed || b.possible - a.possible || a.cost - b.cost);
  const next = ranking[0]?.eligible ? ranking[0].id : null;
  const status = remaining.length === 0 ? 'conflict' : remaining.length === 1 ? 'narrowed' :
    next ? 'open' : 'indistinguishable';
  const result = { status, remaining, next, ranking, history, dependencies };
  if (plan.target) {
    // A decision can follow directly from the measurement even if none
    // of our proposed explanations predicted it. Never fill in a reading
    // from a surviving model. These are bounds for one shared quantity.
    const { atLeast } = plan.target;
    const decide = omitted => {
      const values = direct.filter(a => a.source !== omitted).map(a => a.value);
      const lo = Math.max(...values.map(v => v[0]));
      const hi = Math.min(...values.map(v => v[1]));
      return lo > hi ? 'inconsistent' : lo >= atLeast ? 'reached' : hi < atLeast ? 'below' : 'unknown';
    };
    const decision = decide();
    const next = decision === 'unknown' ? ranking.find(r => sameQuantity.has(r.id) &&
      !invalid.has(tests.get(r.id).source))?.id ?? null : null;
    result.target = { decision, next, dependencies: [...new Set(direct.map(a => a.source))]
      .filter(s => decide(s) !== decision) };
  }
  return result;
}

// Prospective audit. Use all initial rivals, withhold the actual observations
// and challenge each declared channel in isolation. No external test is run.
export function challenge(plan) {
  validate(plan);
  const hypotheses = plan.hypotheses.map(({id}) => ({id,label:id}));
  const ids = hypotheses.map(h => h.id);
  const pairs = [];
  for (const [i,left] of ids.entries()) {
    for (const right of ids.slice(i+1)) {
      const separating = [], partial = [], sources = new Set();
      for (const t of plan.tests) {
        if (!t.independent) continue;
        const a = t.predictions[left], b = t.predictions[right];
        const numeric = typeof a[0] === 'number';
        const disjoint = numeric ? a[1] < b[0] || b[1] < a[0] : a.every(v => !b.includes(v));
        const identical = numeric ? a[0] === b[0] && a[1] === b[1] :
          a.length === b.length && a.every(v => b.includes(v));
        if (disjoint) {
          separating.push(t.id);
          sources.add(t.source);
        } else if (!identical) partial.push(t.id);
      }
      pairs.push({left,right,separating,partial,sources:[...sources]});
    }
  }

  let checks = 0;
  const failures = [];
  for (const t of plan.tests) {
    const predictions = Object.values(t.predictions);
    const numeric = typeof predictions[0][0] === 'number';
    const points = [...new Set(predictions.flat())];
    // Include one example from outside the predictions when representable.
    const outside = numeric ? [-1,0,1,Number.MIN_SAFE_INTEGER,Number.MAX_SAFE_INTEGER]
      .find(x => predictions.every(([a,b]) => x < a || x > b)) :
      Array.from({length:points.length+1},(_,i) => 'other'+i).find(x => !points.includes(x));
    if (outside !== undefined) points.push(outside);
    // Bound the search to the first and last points/categories of each
    // rival plus the outside example.
    const samples = new Set([points[0],points[points.length-1],...predictions.flatMap(p => [p[0],p[p.length-1]])]);
    // Keep room for synthetic events even on a plan at the size limit.
    // Categorical cases use compact aliases preserving membership.
    const names = new Map(points.map((v,i) => [v,String(i)]));
    const lookup = v => numeric ? v : names.get(v);
    const reduced = Object.fromEntries(ids.map(id => [id,t.predictions[id].map(lookup)]));
    const base = {version:1,question:'control',hypotheses,tests:[{...t,label:t.id,predictions:reduced}]};
    const run = (value,control,expected,reason,withdraw=false) => {
      const observations = [{test:t.id,control,value:value === null || numeric ? value : lookup(value)}];
      if (withdraw) observations.push({withdraw:t.source});
      const actual = explore({...base,observations});
      checks++;
      if (JSON.stringify(actual.remaining) !== JSON.stringify(expected) ||
          actual.history[0].used !== (t.independent && control === 'pass' && value !== null && !withdraw))
        failures.push({test:t.id,reason});
    };
    for (const x of samples) {
      const expected = ids.filter(id => {
        const p = t.predictions[id];
        return !t.independent || (numeric ? p[0] <= x && x <= p[1] : p.indexOf(x) !== -1);
      });
      run(numeric ? [x,x] : x,'pass',expected,'point');
    }
    const first = numeric ? [points[0],points[0]] : points[0];
    run(first,'fail',ids,'failed-control');
    run(first,'unknown',ids,'unknown-control');
    run(null,'pass',ids,'missing');
    run(first,'pass',ids,'withdrawal',true);
    if (numeric) run([Math.min(...points),Math.max(...points)],'pass',ids,'coarse');
  }
  return { pairs, checks, failures };
}
