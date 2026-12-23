// A reviewer and a checker receive the same anonymous questions separately.
// The digest binds answers to ordered inputs, not to the author's private key.
import { createHash } from 'node:crypto';
import { validate, observe } from './audit.mjs';

const verdicts = ['pass','fail','incomplete'];
const questionId = i => 'q'+String(i+1).padStart(3,'0');
const fields = (row,keys) => row && typeof row === 'object' && !Array.isArray(row) &&
  Object.keys(row).every(k => keys.includes(k));

function question({checker,input,evidence,method},i) {
  return {id:questionId(i),checker,input,...(method === undefined ? {} : {method}),
    ...(evidence === undefined ? {} : {evidence})};
}

export function questions(plan) {
  validate(plan);
  if (plan.some(row => 'observed' in row || 'expectedReason' in row))
    throw Error('Use status labels only. Keep observations separate from the plan.');
  if (plan.some(row=>row.checker === 'recorded') &&
      plan.some(row=>row.checker !== 'recorded' || row.method !== plan[0].method))
    throw Error('Use a separate plan for each external method.');
  for (const checker of new Set(plan.map(row => row.checker))) {
    for (const expected of ['pass','fail']) {
      if (!plan.some(row => row.checker === checker && row.expected === expected))
        throw Error('Missing '+expected+' control for '+checker+'.');
    }
  }
  return {version:1,rows:plan.map(question)};
}

// Accept JSON with a different property order. Never accept answer fields.
// A constant placeholder lets us reuse the input limits and duplicate checks.
export function sheetHash(sheet) {
  if (!fields(sheet,['version','rows']) || sheet.version !== 1 || !Array.isArray(sheet.rows) ||
      sheet.rows.length > 100 || sheet.rows.some((row,i) =>
        !fields(row,['id','checker','input','evidence','method']) || row.id !== questionId(i)))
    throw Error('Expected an anonymous trial sheet.');
  const rows = sheet.rows.map(question);
  validate(rows.map(row => ({...row,expected:'pass'})));
  if (rows.some(row=>row.checker === 'recorded') &&
      rows.some(row=>row.checker !== 'recorded' || row.method !== rows[0].method))
    throw Error('Use a separate sheet for each external method.');
  return createHash('sha256').update(JSON.stringify({version:1,rows})).digest('hex');
}

// Keep this digest private until review is complete. Publishing it alongside
// the questions could reveal labels for a small, predictable plan.
export function sealPlan(plan) {
  const sheet = questions(plan);
  const key = plan.map(({id,expected}) => [id,expected]);
  const planHash = createHash('sha256').update(JSON.stringify([sheet,key])).digest('hex');
  return {version:1,sheetHash:sheetHash(sheet),planHash};
}

export function reviewForm(sheet) {
  return {version:1,sheetHash:sheetHash(sheet),
    rows:sheet.rows.map(({id}) => ({id,expected:null,basis:''}))};
}

// No external method runs here. The operator records observations in a
// separate envelope. The method name binds them to a specific run.
export function observationForm(sheet) {
  const hash = sheetHash(sheet);
  if (sheet.rows[0].checker !== 'recorded') throw Error('Use observe for local checkers.');
  return {version:1,sheetHash:hash,rows:sheet.rows.map(({id})=>({id,actual:'unavailable'}))};
}

export function observeTrial(sheet) {
  const hash = sheetHash(sheet);
  if (sheet.rows[0].checker === 'recorded') throw Error('Use record to prepare an external observation form.');
  return {version:1,sheetHash:hash,
    rows:sheet.rows.map(row => ({id:row.id,actual:observe(row).actual}))};
}

function answers(file,hash,ids,review) {
  const role = review ? 'review' : 'observations';
  if (!fields(file,['version','sheetHash','rows']) || file.version !== 1 ||
      file.sheetHash !== hash || !Array.isArray(file.rows) || file.rows.length > ids.size)
    throw Error('Invalid '+role+' or mismatched trial sheet.');
  const results = new Map();
  for (const row of file.rows) {
    const valid = review ?
      fields(row,['id','expected','basis']) && verdicts.includes(row.expected) &&
        typeof row.basis === 'string' && row.basis.trim() && row.basis.length <= 256 :
      fields(row,['id','actual']) && (verdicts.includes(row.actual) || row.actual === 'unavailable');
    if (!valid || !ids.has(row.id) || results.has(row.id))
      throw Error('Invalid or duplicate entry in trial '+role+'.');
    results.set(row.id, review ? row.expected : row.actual);
  }
  if (review && results.size !== ids.size) throw Error('Review every trial question before scoring.');
  return results;
}

function classify(expected,review,actual) {
  if (expected !== review) return 'disputed';
  if (actual === 'unavailable') return 'unavailable';
  if (actual === expected) return 'matched';
  if (actual === 'incomplete') return 'unresolved';
  if (expected === 'incomplete') return 'overreach';
  return expected === 'fail' ? 'missed' : 'falseAlarm';
}

export function scoreTrial(plan,observations,review) {
  const sheet = questions(plan);
  const hash = sheetHash(sheet);
  const ids = new Set(sheet.rows.map(row => row.id));
  const observed = answers(observations,hash,ids,false);
  const reviewed = answers(review,hash,ids,true);
  const summary = {total:plan.length,agreed:0,disputed:0,matched:0,missed:0,falseAlarm:0,
    overreach:0,unresolved:0,unavailable:0};
  const rows = sheet.rows.map(({id},i) => {
    const {id:sourceId,expected} = plan[i];
    const actual = observed.get(id) || 'unavailable';
    const label = reviewed.get(id);
    const classification = classify(expected,label,actual);
    summary[classification]++;
    return {id,sourceId,expected,review:label,actual,classification};
  });
  summary.agreed = summary.total - summary.disputed;
  const status = summary.missed || summary.falseAlarm || summary.overreach ? 'fail' :
    summary.matched === summary.total ? 'pass' : 'incomplete';
  return {mode:'trial',status,sheetHash:hash,...(plan[0].checker === 'recorded' ?
    {method:plan[0].method,external:true} : {}),summary,rows};
}
