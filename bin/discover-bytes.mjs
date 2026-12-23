// A known boundary in the local runtime. The second representation is
// supplied by the experimenter and frozen before the new measurements.
function measureBytes(n, ascending) {
  const data = Array.from({length:n}, (_,i) => ascending ? i+1 : i%9+1);
  const json = JSON.stringify(data);
  const bytes = new TextEncoder().encode(json).length;
  const decoded = JSON.parse(json);
  if (decoded.length !== n || decoded.some((v,i) => v !== data[i]))
    throw Error('JSON round trip failed');
  return bytes;
}

// For n positive integers, two brackets plus n−1 commas cost n+1 bytes.
// Count decimal widths by how many values reach each next power of ten.
function widthForecast(n) {
  let bytes = 2*n+1;
  for (let place=10; place<=n; place*=10) bytes += n-place+1;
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
  // Both revised rules fit readings 1..10. Test a local patch (one extra
  // byte per item from 10 on) against the full decimal-width rule.
  const revision = [11,12,13,99,100,101].map(index => {
    const patch = 2*index+1 + Math.max(0,index-9);
    const digits = widthForecast(index);
    const observed = measureBytes(index,true);
    return {index,patch,digits,observed};
  });
  const cycling = run(false);
  return {measurement:'UTF-8 bytes of JSON.stringify(array)',source:'local-json',
    scope:'Known boundary, one runtime. Revised rules supplied by the experimenter.',
    ascending,cycling,revision};
}
