// A deterministic function cannot give different outputs on identical inputs.
// Field sets are selected on the original records only. A repeat in the
// holdout is a test, but a new combination with no comparable row is not.
const integer = n => Number.isInteger(n) && Math.abs(n)<=1e9;
const vector = (v,n) => Array.isArray(v) && v.length===n && v.every(integer);
const shape = (r,keys) => r!==null && typeof r==='object' && !Array.isArray(r) &&
  Object.keys(r).sort().join(',')===keys;
function validate(plan) {
  if (!shape(plan,'fields,records,version') && !shape(plan,'fields,holdout,records,version'))
    throw Error('Supply version, records, fields and optional holdout');
  const {version,records,fields,holdout=[]}=plan;
  if (version!==1 || !Array.isArray(records) || records.length<2 || records.length>128 ||
      !Array.isArray(fields) || fields.length>10 || !Array.isArray(holdout) || holdout.length>128)
    throw Error('Expected version 1, 2–128 records, up to 10 fields and up to 128 holdout rows');
  const width=records[0]?.inputs?.length;
  const input=r=>vector(r.inputs,width) && integer(r.value);
  if (!(width>=1 && width<=4) || !records.every(r=>shape(r,'inputs,value') && input(r)) ||
      !holdout.every(r=>shape(r,'inputs,value,values') && input(r) && vector(r.values,fields.length)))
    throw Error('Expected aligned integer rows with 1–4 inputs and one holdout value per field');
  const names=new Set();
  for (const f of fields) {
    if (!shape(f,'name,values') || typeof f.name!=='string' || !/^[A-Za-z][A-Za-z0-9_-]{0,31}$/.test(f.name) ||
        names.has(f.name) || !vector(f.values,records.length))
      throw Error('Expected unique field IDs and one integer per record');
    names.add(f.name);
  }
}

export function auditVariables(plan) {
  validate(plan);
  const {records,fields,holdout=[]}=plan;
  const original=records.map((r,i)=>({...r,values:fields.map(f=>f.values[i])}));
  const all=original.concat(holdout);
  const size=1<<fields.length;
  const repeats=Array(size).fill(0), counterexample=Array(size).fill(null);
  const conflicts=new Set();
  let count=0, witness=null;
  for (let j=1;j<all.length;j++) {
    const b=all[j];
    for (let i=0;i<j;i++) {
      const a=all[i];
      if (!a.inputs.every((v,k)=>v===b.inputs[k])) continue;
      let diff=0;
      for (let k=0;k<fields.length;k++) if (a.values[k]!==b.values[k]) diff|=1<<k;
      if (j<original.length) {
        if (a.value===b.value) continue;
        conflicts.add(diff);
        count++;
        witness ??= [i+1,j+1];
      } else {
        repeats[diff]++;
        if (a.value!==b.value) counterexample[diff] ??= [i+1,j+1];
      }
    }
  }

  // Each conflict needs at least one distinguishing column. Every proper
  // subset has a smaller mask, so supersets of solutions can be skipped.
  const found=[];
  for (let mask=0;mask<size;mask++) {
    if (found.some(s=>(mask&s)===s)) continue;
    if ([...conflicts].every(diff=>(mask&diff)!==0)) found.push(mask);
  }
  const solutions=found.map(mask=>{
    let testedPairs=0, failure=null;
    for (let diff=0;diff<size;diff++) if ((mask&diff)===0) {
      testedPairs+=repeats[diff];
      failure ??= counterexample[diff];
    }
    return {fields:fields.filter((_,k)=>mask&(1<<k)).map(f=>f.name),
      retest:failure?'refuted':testedPairs?'survived':'pending',testedPairs,witness:failure};
  });
  return {status:count?'conflict':'consistent',witness,conflicts:count,solutions,rows:records.length,heldOut:holdout.length};
}
