// Post-collection audit. Change one box's generating rule at a time, keeping
// submitted probes and source/control events fixed. No model is called.
export function sensitivity(tasks,hidden,answers) {
  const arms = Object.keys(answers);
  const picks = new Map(arms.map(arm=>[arm,new Map(answers[arm].first.map(x=>[x.id,x.probe]))]));
  const coverage = Object.fromEntries(arms.map(a=>[a,0]));
  function bit(rule,x) {
    const active = [...'ABCDEF'].map((c,i)=>x[i]==='1'?c:c.toLowerCase());
    return Number([...rule].filter(c=>active.includes(c)).length>=2);
  }
  const rows = tasks.map(({id,rules,record,target})=>{
    const {actual,revoke,control} = hidden[id];
    const possible = rules.filter(r=>Object.entries(record).every(([k,[x,y]])=>k===revoke || bit(r,x)===y));
    const tests = Object.fromEntries(arms.map(a=>[a,picks.get(a).get(id)]));
    const worlds = possible.map(rule=>{
      const branches = Object.fromEntries(arms.map(a=>{
        const probe = tests[a], stopped = probe==='-';
        const reading = stopped ? null : bit(rule,probe);
        const candidates = !stopped && control==='pass' ? possible.filter(r=>bit(r,probe)===reading) : possible;
        const expected = candidates.every(r=>bit(r,target)===bit(rule,target)) ? (bit(rule,target)?'Y':'N') : '?';
        coverage[a] += Number(expected!=='?');
        return [a,{probe,reading,candidates,expected}];
      }));
      return {rule,branches};
    });
    return {id,actual,revoke,control,target,worlds};
  });
  // The boxes are independent by construction. The extremes can be attained
  // simultaneously by picking one compatible rule for each box.
  const pairs = {};
  for (const arm of arms.filter(a=>a!=='baseline')) {
    let min=0, max=0, observed=0, sameProbe=0;
    for (const {actual,worlds} of rows) {
      const gaps = worlds.map(({rule,branches:b})=>{
        const delta = Number(b[arm].expected!=='?')-Number(b.baseline.expected!=='?');
        if (actual===rule) {
          observed+=delta;
          if (b[arm].probe===b.baseline.probe) sameProbe++;
        }
        return delta;
      });
      min+=Math.min(...gaps);
      max+=Math.max(...gaps);
    }
    pairs[arm]={min,max,observed,sameProbe};
  }
  return {count:rows.reduce((n,r)=>n+r.worlds.length,0),coverage,pairs,rows};
}
