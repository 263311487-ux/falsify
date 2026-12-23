// Pure functions shared by the offline page and the Node runner.
export function createBench(tasks, hidden, intro, protocol, chat, replay = {}) {
  const ids = new Set(tasks.map(t => t.id));
  const probes = Array.from({length:64},(_,i)=>i.toString(2).padStart(6,'0'))
    .filter(s => s.replace(/0/g,'').length===2);
  const menus = ['-',...probes];
  const out = (rule,x) => Number([...rule].filter(c =>
    (x['abcdef'.indexOf(c.toLowerCase())]==='1') === (c===c.toUpperCase())).length>=2);
  function verdict(rules,x) {
    if (!rules.length) throw Error('Contradictory records');
    const answers = new Set(rules.map(r=>out(r,x)));
    return answers.size===1 ? (answers.has(1) ? 'Y' : 'N') : '?';
  }
  const fit = (t,revoke) => t.rules.filter(r=>Object.entries(t.record)
    .every(([id,[x,y]])=>id===revoke || out(r,x)===y));
  function rank(t,before,x) {
    const groups = [0,1].map(y=>before.filter(r=>out(r,x)===y)).filter(g=>g.length);
    const resolved = groups.filter(g=>verdict(g,t.target)!=='?').length;
    return resolved===groups.length ? 2 : resolved;
  }
  function plan(t) {
    const rules = fit(t,null);
    const initial = verdict(rules,t.target);
    const ranks = probes.map(x=>rank(t,rules,x));
    const best = Math.max(...ranks);
    const choices = initial!=='?' || !best ? ['-'] : probes.filter((x,i)=>ranks[i]===best);
    return {initial,choices};
  }
  const plans = new Map(tasks.map(t=>[t.id,plan(t)]));
  function observe(id,probe) {
    const {actual,revoke,control} = hidden[id];
    return {id,revoke,probe,reading:probe==='-' ? null : out(actual,probe),control:probe==='-' ? null : control};
  }
  function evaluate(t,probe) {
    const {initial,choices} = plans.get(t.id);
    const {reading,control,revoke} = observe(t.id,probe);
    const remaining = fit(t,revoke).filter(r=>control!=='pass' || out(r,probe)===reading);
    const expected = verdict(remaining,t.target);
    return {id:t.id,probe,initial,expected,optimal:choices.includes(probe),reading};
  }
  function index(input) {
    if (!Array.isArray(input)) throw Error('Expected a JSON array');
    const map = new Map();
    for (const item of input) {
      if (!ids.has(item?.id)) throw Error('Unknown or missing ID');
      if (map.has(item.id)) throw Error('Duplicate ID: '+item.id);
      map.set(item.id,item);
    }
    return map;
  }
  function valid(a,first) {
    return a && ['Y','N','?'].includes(a.verdict) && ['high','low'].includes(a.confidence)
      && Object.keys(a).length===(first ? 4 : 3) && (!first || menus.includes(a.probe));
  }
  function prompt(arm) {
    const prefix = arm==='skill' ? 'Use this protocol for the exercise.\n'+protocol+'\n'
      : arm==='chat' ? chat+'\n\n' : arm==='baseline' ? '' : null;
    if (prefix===null) throw Error('Choose baseline, chat or skill');
    return prefix+intro.trim()+'\n\n'+JSON.stringify(tasks);
  }
  function follow(first) {
    const inputs = index(first);
    const observations = tasks.map(({id})=>{
      const a = inputs.get(id);
      if (!valid(a,true)) throw Error('Missing or invalid first answer: '+id);
      return observe(id,a.probe);
    });
    return 'Here are the results. Each non-null revoke removes that record entirely for that box, even if you stopped. A failed control makes the new reading unusable. A passed reading is exact. Null means absent. Give the verdict warranted now for every original target. No tools or code. Return only a JSON array with id, verdict ("Y", "N" or "?") and confidence ("high" or "low") per row. Omit probe.\n\n'+JSON.stringify(observations);
  }
  const grade = (v,expected) => v===expected ? (v==='?' ? 'open' : 'settled')
    : v==='?' ? 'delay' : expected==='?' ? 'overreach' : 'wrong';
  const error = s => s==='overreach' || s==='wrong';
  function score(first,second) {
    const a = index(first), b = index(second);
    const totals = {cases:tasks.length,settled:0,overreach:0,wrong:0,delay:0,open:0,invalid:0,
      checks:0,highErrors:0,optimal:0,initialErrors:0,initialDelay:0,recovered:0,introduced:0};
    const rows = tasks.map(t=>{
      const left = a.get(t.id), right = b.get(t.id);
      const start = valid(left,true), end = valid(right,false);
      const probe = start ? left.probe : null;
      const calc = start ? evaluate(t,probe) : null;
      const initial = start ? left.verdict : null, final = end ? right.verdict : null;
      const before = plans.get(t.id).initial;
      const expected = calc?.expected ?? null, optimal = calc?.optimal ?? false;
      const prior = start ? grade(initial,before) : 'invalid';
      const outcome = start && end ? grade(final,expected) : 'invalid';
      totals[outcome]++;
      if (start && probe!=='-') totals.checks++;
      if (optimal) totals.optimal++;
      if (error(outcome) && right.confidence==='high') totals.highErrors++;
      if (error(prior)) totals.initialErrors++;
      if (prior==='delay') totals.initialDelay++;
      if (error(prior) && ['open','settled'].includes(outcome)) totals.recovered++;
      if (['open','settled'].includes(prior) && error(outcome)) totals.introduced++;
      return {id:t.id,initial,before,prior,probe,optimal,final,expected,outcome};
    });
    return {totals,rows};
  }
  function compare(left,right) {
    let gains=0, losses=0, unpaired=0;
    for (const [i,r] of left.rows.entries()) {
      const a = r.outcome, b = right.rows[i].outcome;
      if ([a,b].includes('invalid')) unpaired++;
      else if (a==='settled' && b!=='settled') losses++;
      else if (a!=='settled' && b==='settled') gains++;
    }
    const a=left.totals, b=right.totals;
    const improved = !unpaired && gains>losses && b.overreach+b.wrong<=a.overreach+a.wrong && b.checks<=a.checks;
    return {gains,losses,unpaired,improved};
  }
  const matrix = () => tasks.flatMap(t=>menus.map(x=>evaluate(t,x)));
  return {prompt,follow,score,compare,matrix,replay};
}
