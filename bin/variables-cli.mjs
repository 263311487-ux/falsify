import { readFileSync } from 'node:fs';
import { auditVariables } from './variables.mjs';
import { byteTrial } from './variables-live.mjs';

export async function runVariables(args,readStdin) {
  const json=args[args.length-1]==='--json';
  const rest=json ? args.slice(0,-1) : args;
  const live=rest.length===1 && rest[0]==='bytes';
  const file=rest.length===2 && rest[0]==='--file' && rest[1];
  if (!live && !file) throw Error('Use --variables bytes or --variables --file PLAN.json, optionally followed by --json');
  const read=async()=>{
    const data=file==='-' ? await readStdin(65536) : readFileSync(file);
    if (data.length>65536) throw Error('Limit the plan to 65,536 bytes');
    try { return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(data)); }
    catch { throw Error('Expected UTF-8 JSON for a variable audit'); }
  };
  const report=live ? byteTrial() : auditVariables(await read());
  if (json) return console.log(JSON.stringify(report,null,2));
  function print(result) {
    const {witness,conflicts,solutions}=result;
    console.log(witness ? 'Conflicting pairs: '+conflicts+'. Example rows '+witness.join(' and ')+'.' : 'No training conflicts.');
    if (!solutions.length) console.log('No supplied field set separates all conflicts.');
    for (const s of solutions)
      console.log((s.fields.join(' + ') || 'Original inputs')+' · '+s.retest+' · '+s.testedPairs+' comparable pairs'+
        (s.witness?' · conflict at rows '+s.witness.join(' and '):''));
  }
  if (live) {
    console.log(report.scope);
    for (const [stage,label] of [['initial','Accents and quotes'],['challenge','A three-byte character'],['revision','Fresh tests after measuring extra bytes'],['backslash','Challenge with a backslash'],['retest','Count escapes and retest']]) {
      console.log('\n'+label);
      print(report[stage].result);
    }
    for (const {text,prediction,value} of report.readings.filter(r=>r.prediction!==undefined))
      console.log(JSON.stringify(text)+' · predicted '+prediction+' · measured '+value);
  } else print(report);
  console.log('A match cannot identify the cause. Check measurements and test with fresh repeated inputs.');
}
