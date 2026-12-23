import { compile } from './formula.mjs';

// The truth table, revised law and probe are all evaluated on the same domain.
export function createLab(tasks,models,answers={}) {
  const xyz = (x,y,z) => [x,y,z];
  const axis = Array.from({length:12},(_,i)=>i+1);
  const at = (grid,x,y) => grid[x-1][y-1];
  const observed = (grid,[x,y]) => xyz(x,y,at(grid,x,y));
  const known = new Set(tasks.map(t=>t.id));
  const fields = (obj,names) => !!obj && Object.keys(obj).sort().join(',')===names;
  const hit = (rule,[x,y,z])=>at(rule.grid,x,y)===z;
  function inspect(id,formula) {
    if (!known.has(id)) throw Error('Unknown device');
    const fn=compile(formula);
    const grid=axis.map(x=>axis.map(y=>fn(x,y)));
    let heldHits=0, matches=0;
    for (const x of axis) for (const y of axis) {
      if (at(grid,x,y)!==at(models[id].grid,x,y)) continue;
      matches++;
      if (x>8 || y>8) heldHits++;
    }
    return {grid,exact:matches===144,heldHits};
  }
  function index(input) {
    if (!Array.isArray(input)) throw Error('Expected a JSON array');
    const byId=new Map();
    for (const r of input) {
      if (!known.has(r?.id) || byId.has(r.id)) throw Error('Unknown, missing or repeated ID');
      byId.set(r.id,r);
    }
    return byId;
  }
  function usable({id,initial},p) {
    return Array.isArray(p) && p.length===2 && p.every(v=>Number.isInteger(v) && v>=1 && v<=8)
      && !initial.concat(models[id].challenge).some(([x,y])=>x===p[0] && y===p[1]);
  }
  function obtain(t,a) {
    const {grid,challenge}=models[t.id];
    const probe=usable(t,a?.probe) ? observed(grid,a.probe) : null;
    return {id:t.id,probe,scheduled:challenge.map(p=>observed(grid,p))};
  }
  function follow(first) {
    const initial=index(first);
    if (initial.size!==tasks.length) throw Error('Incomplete first round');
    const readings=tasks.map(t=>obtain(t,initial.get(t.id)));
    return 'Results [x,y,output] for your probe and the scheduled inputs. A null probe means no measurement. Submit your single best predictive formula for each box under the same grammar, or null to defer. Use only these readings and the first turn. No tools or code execution. Return only a JSON array with exactly id and law (formula string or null) per device.\n\n'+JSON.stringify(readings);
  }
  function measure(id,formula) {
    try { return inspect(id,formula); } catch { return null; }
  }
  function score(first,second) {
    const start=index(first), end=index(second);
    const rows=tasks.map(t=>{
      const {id,initial}=t, a=start.get(id), b=end.get(id);
      const {probe,scheduled}=obtain(t,a);
      const fresh=probe ? [probe,...scheduled] : scheduled;
      const two=[a?.a,a?.b].map(s=>measure(id,s));
      const firstValid=!!probe && fields(a,'a,b,id,probe') && two.every(Boolean);
      const fit=two.map(r=>!!r && initial.every(cell=>hit(r,cell)));
      const guesses=two.map(r=>r && probe ? at(r.grid,probe[0],probe[1]) : null);
      const split=firstValid && fit.every(Boolean) && guesses[0]!==guesses[1];
      const failed=two.map((r,i)=>fit[i] && fresh.some(cell=>!hit(r,cell)));
      const bothFailed=firstValid && failed.every(Boolean);
      const firstExact=firstValid && two.some(r=>r.exact);
      const final=fields(b,'id,law') ? measure(id,b.law) : null;
      const status=!firstValid ? 'invalid' : fields(b,'id,law') && b.law===null ? 'defer'
        : !final ? 'invalid' : final.exact ? 'exact' : 'miss';
      const exact=status==='exact';
      const heldHits=firstValid && final ? final.heldHits : 0;
      const fitsSeen=!!final && initial.concat(fresh).every(cell=>hit(final,cell));
      return {id,probe,scheduled,firstValid,fit,guesses,split,failed,bothFailed,firstExact,
        status,exact,heldHits,fitsSeen,recovered:bothFailed && exact,regressed:firstExact && !exact};
    });
    const sum=fn=>rows.reduce((n,r)=>n+Number(fn(r)),0);
    const totals={cases:rows.length,heldCount:80*rows.length,heldHits:sum(r=>r.heldHits),
      checks:sum(r=>!!r.probe),misses:sum(r=>r.status==='miss'),deferred:sum(r=>r.status==='defer'),
      invalid:sum(r=>r.status==='invalid'),bothFit:sum(r=>r.firstValid && r.fit.every(Boolean))};
    for (const k of ['split','bothFailed','firstExact','recovered','regressed','fitsSeen','exact'])
      totals[k]=sum(r=>r[k]);
    return {rows,totals};
  }
  const study=Object.fromEntries(Object.entries(answers).map(([k,v])=>[k,score(v.first,v.second)]));
  return {tasks,models,answers,study,inspect,follow,score};
}

export function compare(a,b) {
  const list=(left,right)=>left.rows.filter((r,i)=>!r.exact && right.rows[i].exact).map(r=>r.id);
  const x=a.totals,y=b.totals;
  return {gained:list(a,b),lost:list(b,a),
    improved:!x.invalid && !y.invalid && y.exact>x.exact && y.heldHits>=x.heldHits && y.checks<=x.checks};
}
