// Local replay only. Append validates and emits a new plan on stdout.
import { fileURLToPath } from 'node:url';
import { readLocalFile, byteLimit } from './evidence.mjs';
import { discover } from './discover.mjs';
import { runBytes } from './discover-bytes.mjs';
import { chooseObservation } from './discover-choice.mjs';

const demo = fileURLToPath(new URL('../docs/discover/demo.json', import.meta.url));
const usage = 'Use --discover [--file PLAN | "1,2,4,8,16"] [--json] [--far] | bytes [--json] | template | append PLAN EVENT';
const pathOK = p => typeof p === 'string' && p.trim() && (p === '-' || !p.startsWith('-'));

function render(plan, s) {
  const lines = ['falsify · ' + s.status.toUpperCase(),
    'Observed prefix · ' + plan.prefix.join(', ')];
  for (const row of s.history) {
    const label = row.index ? 'n = ' + row.index + ' · ' : '';
    lines.push(label + (row.source ? row.source + ' · ' : '') + row.reason +
      (row.excluded.length ? ' · excluded ' + row.excluded.join(', ') : ''));
  }
  if (s.adapted) lines.push('Included increment patterns, limits and rounded ratios.');
  if (s.expanded) lines.push('Refit through n = ' + s.fitThrough + ' · previous search ' + s.prior.status);
  lines.push('Remaining forecast groups · ' + (s.remaining.join(', ') || 'none'));
  if (s.selected !== null) {
    const why = s.selected !== s.next ? 'farther retest' : s.purpose;
    lines.push('Next observation · n = ' + s.selected + ' · ' + why);
  }
  for (const h of s.candidates.filter(h => s.remaining.includes(h.id))) {
    const outcome = s.selected === null ? '' : ' → ' + h.predictions[s.selected];
    lines.push('  ' + h.id + ' · ' + h.formula + outcome +
      (h.aliases.length ? ' · other formulas with this forecast ' + h.aliases.length : ''));
  }
  if (s.status === 'conflict') lines.push('All groups failed. Review the readings and the search limits.');
  if (s.status === 'unsupported') lines.push('No generated rule fits the training prefix.');
  if (s.status === 'indistinguishable') lines.push('No untried position separates the remaining groups.');
  if (s.canExpand) lines.push('Expand with {"expand":true} or try new representations with {"expand":"adapt"}. Reserve a fresh test.');
  lines.push('Matches since fit · ' + s.confirmed + (s.matchSources.length ? ' · sources ' + s.matchSources.join(', ') : ''));
  if (s.dependencies.length) lines.push('Candidate set or refit depends on · ' + s.dependencies.join(', '));
  const w = s.witness;
  lines.push('Without search bounds, compatible rules can give ' + w.first + ' or ' + w.alternative + ' at n = ' + w.index + '.',
    'A fit cannot identify the mechanism. Controls and independence are supplied by the operator.');
  return lines.join('\n');
}

export async function runDiscover(args, readStdin) {
  async function read(path) {
    const raw = path !== '-' ? readLocalFile(path,'document') :
      process.stdin.isTTY ? null : await readStdin(byteLimit);
    if (!raw?.length || raw.length > byteLimit) throw Error('Use a nonempty local file up to 65,536 bytes');
    try { return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw)); }
    catch { throw Error('Invalid UTF-8 JSON'); }
  }
  const [op,...files] = args;
  if (op === 'bytes' && (!files.length || (files.length===1 && files[0]==='--json'))) {
    const result = runBytes(discover);
    const {cycling,ascending,revision} = result;
    const rows = ['UTF-8 bytes of compact JSON arrays · one local runtime',
      'Cycling 1–9 · ' + cycling.state.confirmed + ' matching terms since fit',
      'Ascending IDs · length / predicted / observed'];
    for (const r of ascending.trials) rows.push('  ' + [r.index,r.predicted,r.observed].join(' / '));
    rows.push('After expansion · ' + ascending.state.status,
      'First disagreement · ' + result.contrast, ...result.formulas,
      'Fitted rules · length / step / decimal widths / observed');
    for (const r of revision) rows.push('  ' + [r.index,r.patch,r.digits,r.observed].join(' / '));
    return console.log(files[0] === '--json' ? JSON.stringify(result,null,2) : rows.join('\n'));
  }
  if (op === 'template' && !files.length) return console.log(JSON.stringify(await read(demo),null,2));
  if (op === 'append') {
    if (files.length !== 2 || !files.every(pathOK) || files.every(p => p === '-')) throw Error(usage);
    const plan = await read(files[0]);
    discover(plan);
    plan.events.push(await read(files[1]));
    discover(plan);
    return console.log(JSON.stringify(plan,null,2));
  }
  let path, prefix, json = false, far = false;
  for (let i=0; i<args.length; i++) {
    const arg = args[i];
    if (arg === '--json' && !json) json = true;
    else if (arg === '--far' && !far) far = true;
    else if (arg === '--file' && !path && !prefix && pathOK(args[i+1])) path = args[++i];
    else if (!path && !prefix && arg.length <= 300 && /^-?\d+(?:\s*,\s*-?\d+){2,15}$/.test(arg.trim()))
      prefix = arg.split(',').map(Number);
    else throw Error(usage);
  }
  const plan = prefix ? {version:1,prefix,horizon:6,events:[]} : await read(path || demo);
  const state = discover(plan);
  state.selected = chooseObservation(state,plan.prefix.length+plan.horizon,far);
  // With a skipped index, interpolate two completions with all other gaps
  // zero. Keep the default next index available for comparison.
  if (state.selected !== state.next) state.witness = {index:state.selected,first:'0',alternative:'1'};
  const lastFit = state.history.findIndex(row => row.reason==='expanded');
  const used = state.history.slice(lastFit+1).filter(row => row.used);
  state.matchSources = state.confirmed ? [...new Set(used.map(row => row.source))] : [];
  console.log(json ? JSON.stringify(state,null,2) : render(plan,state));
  process.exitCode = state.status === 'conflict' ? 1 :
    state.status === 'narrowed' && state.confirmed > 0 ? 0 : 2;
}
