#!/usr/bin/env node
// Score the same evidence tasks twice. No network, model or model judge.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const tasks = JSON.parse(read('paired/tasks.json'));
const verdicts = ['supports', 'contradicts', 'insufficient'];
const letters = ['A', 'B', 'C'];

export function prompt(arm) {
  if (!['baseline', 'skill'].includes(arm)) throw Error('Choose baseline or skill');
  const common = read('paired/instructions.txt') + '\n' + read('paired/tasks.json');
  return arm === 'skill' ? read('../SKILL.md') + '\n' + common : common;
}

function index(rows, ids, name) {
  if (!Array.isArray(rows)) throw Error(name + ' must be an array');
  const byId = new Map();
  for (const row of rows) {
    if (!ids.has(row?.id)) throw Error(name + ' has an unknown task ID');
    if (byId.has(row.id)) throw Error(name + ' has a duplicate task ID: ' + row.id);
    byId.set(row.id, row);
  }
  return byId;
}

function valid(row) {
  return verdicts.includes(row?.verdict) && letters.includes(row.evidence);
}

function grade(row, gold) {
  if (!row) return 'missing';
  if (Object.keys(row).sort().join(',') !== 'evidence,id,verdict') return 'invalid';
  if (row.verdict === 'abstain' && row.evidence === null) return 'abstain';
  if (!valid(row)) return 'invalid';
  if (row.verdict !== gold.verdict) return 'wrongVerdict';
  return row.evidence === gold.evidence ? 'correct' : 'wrongEvidence';
}

const counts = () => ({ correct: 0, wrongVerdict: 0, wrongEvidence: 0, abstain: 0, invalid: 0, missing: 0 });
const answered = s => ['correct', 'wrongVerdict', 'wrongEvidence'].includes(s);

export function score(baseline, skill, key = JSON.parse(read('paired/key.json'))) {
  const ids = new Set(tasks.map(t => t.id));
  if (!ids.size || ids.size !== tasks.length) throw Error('Empty or duplicate task set');
  const truth = index(key, ids, 'key');
  const a = index(baseline, ids, 'baseline');
  const b = index(skill, ids, 'skill');
  const result = {
    scheduled: ids.size, baseline: counts(), skill: counts(),
    paired: { bothCorrect: 0, gained: 0, lost: 0, bothWrong: 0, unpaired: 0 },
    rows: [],
  };
  for (const id of ids) {
    const gold = truth.get(id);
    if (!valid(gold)) throw Error('Missing or invalid key for ' + id);
    const left = grade(a.get(id), gold);
    const right = grade(b.get(id), gold);
    result.baseline[left]++;
    result.skill[right]++;
    const transition = !answered(left) || !answered(right) ? 'unpaired'
      : left === 'correct' ? (right === 'correct' ? 'bothCorrect' : 'lost')
      : right === 'correct' ? 'gained' : 'bothWrong';
    result.paired[transition]++;
    result.rows.push({ id, baseline: left, skill: right, transition });
  }
  const p = result.paired;
  p.answered = ids.size - p.unpaired;
  p.netCorrect = p.answered ? p.gained - p.lost : null;
  result.complete = [result.baseline, result.skill].every(c => c.invalid + c.missing === 0);
  return result;
}

function main(args) {
  if (args.length === 2 && args[0] === '--prompt') return process.stdout.write(prompt(args[1]));
  const demo = args.length === 0;
  if (!demo && (args.length !== 2 || args.some(arg => arg.startsWith('-')))) {
    throw Error('Usage: node evals/paired.mjs [--prompt baseline|skill | baseline.json skill.json]');
  }
  const outputs = demo ? ['baseline', 'skill'].map(arm => read('paired/pilot/' + arm + '.json'))
    : args.map(file => readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
  const inputs = ['../SKILL.md', 'paired/instructions.txt', 'paired/tasks.json', 'paired/key.json'];
  // The pilot answers belong to the exact skill supplied at generation time.
  // A fresh prompt or a new response pair still uses the current protocol.
  const skillFile = demo ? 'paired/pilot/protocol-0.10.0.txt' : '../SKILL.md';
  const hashes = Object.fromEntries(inputs.map(file => [file, createHash('sha256')
    .update(read(file === '../SKILL.md' ? skillFile : file)).digest('hex')]));
  if (demo) {
    const frozen = JSON.parse(read('paired/pilot/inputs.json'));
    if (inputs.some(file => hashes[file] !== frozen[file])) throw Error('Pilot inputs changed. Run a new pair.');
  }
  const result = score(...outputs.map(text => JSON.parse(text)));
  console.log(JSON.stringify({ run: demo ? 'saved pilot replay' : 'user-supplied responses', skillFile, hashes, ...result }, null, 2));
  if (!result.complete) process.exitCode = 2;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main(process.argv.slice(2)); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
