// Trial files have separate audiences. Never send a private plan or seal to
// the checker. Scoring consumes saved observations and never reruns a method.
import { readLocalFile, byteLimit } from './evidence.mjs';
import { questions, reviewForm, observeTrial, observationForm, scoreTrial, sealPlan } from './trial.mjs';
import { fileURLToPath } from 'node:url';

const usage = 'Use --trial [seal PLAN | questions PLAN | form SHEET | observe SHEET | record SHEET | score PLAN SEAL OBSERVATIONS REVIEW].';
const sample = name => fileURLToPath(new URL('../docs/trial/'+name+'.json',import.meta.url));

export async function runTrial(args, readStdin) {
  const [op,...paths] = args;
  const demo = !args.length || (args.length === 1 && op === '--json');
  const count = {seal:1,questions:1,form:1,observe:1,record:1,score:4};
  if (!demo && (!Object.prototype.hasOwnProperty.call(count,op) || paths.length !== count[op] ||
      paths.some(p => !p.trim() || (p !== '-' && p.startsWith('-'))) ||
      paths.filter(p => p === '-').length > 1)) throw Error(usage);
  async function read(path) {
    const raw = path !== '-' ? readLocalFile(path,'document') :
      process.stdin.isTTY ? null : await readStdin(byteLimit);
    if (!raw?.length || raw.length > byteLimit) throw Error('Use a nonempty trial file up to 65,536 bytes.');
    try {
      return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));
    } catch { throw Error('Invalid trial file. Expected UTF-8 JSON.'); }
  }
  let result;
  if (demo) {
    const plan = await read(sample('plan'));
    const history = await read(sample('history'));
    const sheet = questions(plan);
    const review = await read(sample('review'));
    const live = observeTrial(sheet);
    const previous = {...live,sheetHash:history.sheetHash,
      rows:live.rows.map(({id},i)=>({id,actual:history.runs.baseline.outcomes[i]}))};
    result = scoreTrial(plan,live,review);
    result.baseline = scoreTrial(plan,previous,review).summary;
    if (!op) {
      const s = result.summary;
      console.log('falsify · public trial replay · '+result.status.toUpperCase());
      console.log('Two references agree on '+s.agreed+'/'+s.total+' cases · disputed '+s.disputed);
      console.log('Decisions where deferral was required · '+result.baseline.overreach+' → '+s.overreach);
      console.log('Matched '+s.matched+' · missed '+s.missed+' · false alarms '+s.falseAlarm+
        ' · unresolved '+s.unresolved+' · unavailable '+s.unavailable);
      console.log('Targeted examples. See docs/trial/README.md for first attempts and limits.');
    }
  } else {
    const file = await read(paths[0]);
    if (op === 'seal') result = sealPlan(file);
    if (op === 'questions') result = questions(file);
    if (op === 'form') result = reviewForm(file);
    if (op === 'observe') result = observeTrial(file);
    if (op === 'record') result = observationForm(file);
    if (op === 'score') {
      const seal = await read(paths[1]);
      const expected = sealPlan(file);
      if (seal?.version !== 1 || seal.planHash !== expected.planHash ||
          seal.sheetHash !== expected.sheetHash || Object.keys(seal).length !== 3)
        throw Error('The plan differs from its saved seal.');
      result = scoreTrial(file,await read(paths[2]),await read(paths[3]));
    }
  }
  if (op) {
    const data = JSON.stringify(result);
    if (!result.status && Buffer.byteLength(data+'\n') > byteLimit)
      throw Error('Trial export exceeds 65,536 bytes.');
    console.log(data);
  }
  if (result.status) process.exitCode = {pass:0,fail:1,incomplete:2}[result.status];
}
