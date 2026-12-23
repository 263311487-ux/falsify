// Local input only. Each command emits a new record, never edits an old one.
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { readLocalFile, byteLimit } from './evidence.mjs';
import { explore, challenge } from './explore.mjs';

const alarm = fileURLToPath(new URL('../docs/explore/alarm.json', import.meta.url));
const usage = 'Use --explore [--file PLAN] [--json] | template | challenge PLAN | freeze PLAN | append SNAPSHOT OBSERVATION | revise SNAPSHOT FRESH_PLAN';
const hash = rounds => createHash('sha256').update(JSON.stringify(rounds)).digest('hex');

function replay(rounds) {
  if (!Array.isArray(rounds) || !rounds.length) throw Error('Empty exploration snapshot');
  const tested = new Set(), sources = new Set();
  return rounds.map((plan, i) => {
    const result = explore(plan);
    if (i < rounds.length - 1 && !plan.observations.length)
      throw Error('Record the earlier attempt before revising');
    // This workflow reserves revision for a fresh test. To replay known
    // material, use --file directly and keep it separate from this record.
    if (plan.tests.some(t => tested.has(t.id) || sources.has(t.source)))
      throw Error('A fresh round needs new test and source IDs for previously observed evidence');
    for (const o of plan.observations) {
      if (o.withdraw) continue;
      tested.add(o.test);
      sources.add(plan.tests.find(t => t.id === o.test).source);
    }
    return result;
  });
}

function verify(snapshot) {
  if (!snapshot || snapshot.format !== 'falsify-exploration-v1' || Object.keys(snapshot).length !== 3 ||
      !Array.isArray(snapshot.rounds) || snapshot.sha256 !== hash(snapshot.rounds))
    throw Error('Invalid or changed exploration snapshot');
  replay(snapshot.rounds);
  return snapshot.rounds;
}

function printSnapshot(rounds) {
  replay(rounds);
  const text = JSON.stringify({format:'falsify-exploration-v1', rounds, sha256:hash(rounds)});
  if (Buffer.byteLength(text) + 2 > byteLimit) throw Error('Snapshot too large. Keep the archive and start a separate plan.');
  console.log(text);
}

function render(plan, result) {
  const lines = ['falsify · ' + result.status.toUpperCase(),
    'Remaining candidates · ' + (result.remaining.join(', ') || 'none')];
  if (result.target) {
    lines.push('Direct measurement ≥ ' + plan.target.atLeast + ' · ' + result.target.decision);
    if (result.target.next) lines.push('Next direct measurement · ' + result.target.next);
    if (result.target.dependencies.length)
      lines.push('Direct decision depends on · ' + result.target.dependencies.join(', '));
  }
  for (const row of result.history)
    lines.push(row.reason === 'withdrawn' ? 'Withdrawn · ' + row.source : row.test + ' · ' + row.reason + ' · excluded ' + (row.excluded.join(', ') || 'none'));
  if (result.dependencies.length)
    lines.push('Removing any of these sources restores alternatives · ' + result.dependencies.join(', '));
  if (result.next) {
    const t = plan.tests.find(t => t.id === result.next);
    lines.push('Next observation · ' + t.id + ' · ' + JSON.stringify(t.label) + ' · cost ' + t.cost);
    for (const id of result.remaining) lines.push('  ' + id + ' predicts ' + JSON.stringify(t.predictions[id]));
    lines.push('Alternatives excluded by an exact predicted outcome, worst to best');
    for (const r of result.ranking)
      lines.push('  ' + r.id + ' · ' + r.guaranteed + '–' + r.possible + ' · ' + r.reason);
  } else {
    lines.push({
      conflict: 'No listed explanation fits. Review measurements, assumptions and missing rivals.',
      narrowed: 'One listed explanation fits. Verify it with fresh evidence. This does not establish truth.',
      indistinguishable: 'Seek a new channel or finer measurement with different predictions.'
    }[result.status]);
  }
  lines.push('Independence and controls are supplied by the operator. No measurements were made.');
  return lines.join('\n');
}

export async function runExplore(args, readStdin) {
  const pathOK = p => typeof p === 'string' && p.trim() && (p === '-' || !p.startsWith('-'));
  async function read(path) {
    const raw = path !== '-' ? readLocalFile(path, 'document') :
      process.stdin.isTTY ? null : await readStdin(byteLimit);
    if (!raw?.length || raw.length > byteLimit) throw Error('Use a nonempty local file up to 65,536 bytes');
    try { return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw)); }
    catch { throw Error('Invalid UTF-8 JSON'); }
  }
  const [op,...files] = args;
  if (op === 'template' && !files.length) return console.log(JSON.stringify(await read(alarm), null, 2));
  if (op === 'challenge' && files.length === 1 && pathOK(files[0])) {
    const input = await read(files[0]);
    const plans = input?.format ? verify(input) : [input];
    const audit = challenge(plans[plans.length-1]);
    console.log(JSON.stringify(audit,null,2));
    process.exitCode = audit.failures.length ? 1 : audit.pairs.some(p => !p.separating.length) ? 2 : 0;
    return;
  }
  if (['freeze','append','revise'].includes(op)) {
    if (files.length !== (op === 'freeze' ? 1 : 2) || !files.every(pathOK) ||
        files.filter(p => p === '-').length > 1) throw Error(usage);
    const first = await read(files[0]);
    const rounds = op === 'freeze' ? [] : verify(first);
    const addition = op === 'freeze' ? first : await read(files[1]);
    if (op === 'append') {
      rounds[rounds.length - 1].observations.push(addition);
    } else {
      explore(addition);
      if (addition.observations.length) throw Error('Freeze predictions before observing outcomes');
      rounds.push(addition);
    }
    return printSnapshot(rounds);
  }
  let path, json = false;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--json' && !json) json = true;
    else if (args[i] === '--file' && !path && pathOK(args[i+1])) path = args[++i];
    else throw Error(usage);
  }
  const input = await read(path || alarm);
  const rounds = input?.format ? verify(input) : [input];
  const results = replay(rounds);
  const result = results[results.length-1];
  if (input?.format) result.rounds = rounds.map((p, i) => ({
    round: i+1, observations: p.observations.length, status: results[i].status, remaining: results[i].remaining,
    target: results[i].target
  }));
  if (json) console.log(JSON.stringify(result, null, 2));
  else {
    if (result.rounds) console.log(result.rounds.map(r => 'Round ' + r.round + ' · ' + r.status + (r.target ? ' · ' + r.target.decision : '')).join('\n'));
    console.log(render(rounds[rounds.length-1], result));
  }
  const unresolved = result.target?.decision === 'unknown';
  process.exitCode = result.status === 'conflict' ? 1 :
    result.status === 'narrowed' && !unresolved ? 0 : 2;
}
