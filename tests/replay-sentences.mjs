// Offline replay of verbatim TAT-QA development fragments. No training or model call.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { refineFinance } from '../bin/finance-review.mjs';
import { reviewReport } from '../bin/review.mjs';

const snapshot = JSON.parse(readFileSync(new URL('../docs/finance/sentences.json', import.meta.url), 'utf8'));
const { counts, rows, tableCheck } = snapshot;
const digest = '8da095a819af6db3c14877c6df2d4d29960e41d1a63dd1fa853507bd2a616af5';
assert.equal(snapshot.commit, '870accc41953dcde885aabeb963d94aabdc0fbc3');
assert.equal(snapshot.sha256, digest);
const args = process.argv.slice(2);
const details = args.includes('--details');
if (details) args.splice(args.indexOf('--details'), 1);
assert.ok(!args.length || (args.length === 2 && args[0] === '--source' && args[1]),
  'Usage: node tests/replay-sentences.mjs [--details] [--source tatqa_dataset_dev.json]');

// The filter deliberately retains lookalikes. Do not normalize punctuation,
// internal newlines, nonbreaking spaces or headings before deduplication.
function rebuild(dev) {
  const counts = { tables:dev.length, paragraphs:0, fragments:0, percent:0, twoYears:0, change:0, candidates:0 };
  const selected = new Map();
  for (const [i, doc] of dev.entries()) {
    for (const [j, para] of doc.paragraphs.entries()) {
      counts.paragraphs++;
      for (const [k, text] of para.text.split(/(?<=\.)\s+/).entries()) {
        counts.fragments++;
        if (!/\d\s*(?:%|per\s*cent\b)/i.test(text)) continue;
        counts.percent++;
        if (new Set(text.match(/\b20\d\d\b/g)).size < 2) continue;
        counts.twoYears++;
        if (!/\b(?:increase[ds]?|decrease[ds]?)\b/i.test(text)) continue;
        counts.change++;
        const amounts = text.match(/(?:\$\s*\d[\d,]*(?:\.\d+)?|\b\d[\d,]*(?:\.\d+)?\s+(?:million|billion)\b)/gi);
        if (!amounts || amounts.length < 2) continue;
        counts.candidates++;
        if (!selected.has(text)) selected.set(text, { text, locations:[] });
        selected.get(text).locations.push({ table:i+1, paragraph:j+1, sentence:k+1, uid:para.uid });
      }
    }
  }
  return { counts, rows:[...selected.values()] };
}

if (args.length) {
  const raw = readFileSync(args[1]);
  assert.equal(createHash('sha256').update(raw).digest('hex'), digest, 'Unexpected TAT-QA dev file');
  const dev = JSON.parse(raw.toString('utf8'));
  assert.deepEqual(rebuild(dev), { counts, rows:rows.map(({ text, locations }) => ({ text, locations })) });
  const source = dev[tableCheck.table-1].table;
  assert.equal(source.uid, tableCheck.uid);
  assert.match(dev[tableCheck.table-1].paragraphs[6].text,/dollars in thousands/);
  const table = source.table;
  assert.equal(table[tableCheck.row-1][0], tableCheck.label);
  for (const { column, header, metric, cell } of [tableCheck.old, tableCheck.now]) {
    assert.equal(table[0][column-1], header);
    assert.equal(table[1][column-1], metric);
    assert.equal(table[tableCheck.row-1][column-1], cell);
  }
}
assert.deepEqual(counts, { tables:278, paragraphs:1356, fragments:2768, percent:185,
  twoYears:67, change:34, candidates:19 });
assert.equal(rows.flatMap(row => row.locations).length, counts.candidates);
assert.equal(rows.length, 18);
assert.equal(new Set(rows.map(row => row.text)).size, 18);

// Independent exact arithmetic on the hand annotations. Work at twice the
// common decimal scale so both half-step endpoints are integers. With a
// positive base, the change is smallest at (largest old, smallest new).
function rounded(old, now, precision) {
  const numerator = (now-old) * 100n * 10n ** BigInt(precision);
  const magnitude = numerator < 0n ? -numerator : numerator;
  let units = magnitude / old;
  if (2n * (magnitude % old) >= old) units++;
  const digits = units.toString().padStart(precision+1, '0');
  const sign = numerator < 0n && units !== 0n ? '-' : '';
  return sign + (precision ? digits.slice(0,-precision) + '.' + digits.slice(-precision) : digits) + '%';
}

function checkReference({ old, now, claimed, expected, confirmed }) {
  const places = value => value.split('.')[1]?.length || 0;
  const scale = Math.max(...[old.value, old.step, now.value, now.step].map(places));
  const units = value => BigInt(value.replace('.', '')) * 10n ** BigInt(scale-places(value));
  const a = 2n * units(old.value), b = 2n * units(now.value);
  const da = units(old.step), db = units(now.step);
  assert.ok(a > da && b > db && da > 0n && db > 0n && old.year < now.year);
  const precision = places(claimed.slice(0,-1));
  assert.equal(rounded(a,b,precision), expected);
  const lower = rounded(a+da,b-db,precision);
  const upper = rounded(a-da,b+db,precision);
  assert.equal(lower === claimed && upper === claimed, confirmed);
  const number = value => BigInt(value.replace(/[.%]/g, ''));
  assert.ok(number(lower) <= number(claimed) && number(claimed) <= number(upper));
}

const annotated = rows.filter(row => row.reference);
assert.equal(annotated.length, 11);
assert.equal(annotated.filter(row => row.reference.confirmed).length, 6);
for (const row of annotated) checkReference(row.reference);

// This control illustrates why a discrepancy between displayed amounts
// can disappear at higher precision. The paragraph alone is still ambiguous.
const controls = annotated.filter(row => row.locations.some(loc => loc.table === tableCheck.table));
assert.equal(controls.length, 1);
const control = controls[0].reference;
assert.equal(control.confirmed, false);
assert.notEqual(control.expected, control.claimed);
for (const key of ['old','now']) assert.ok(tableCheck[key].header.endsWith(control[key].year));
const amount = side => BigInt(side.cell.replace(/[$,]/g,''));
assert.deepEqual([tableCheck.table, tableCheck.row, tableCheck.old.column, tableCheck.now.column], [255,7,4,2]);
assert.deepEqual([amount(tableCheck.old), amount(tableCheck.now)], [1200181n,1382818n]);
const tableResult = rounded(amount(tableCheck.old), amount(tableCheck.now), 1);
assert.equal(tableResult, tableCheck.expected);
assert.equal(tableResult, control.claimed);

// No coordinates, annotations, rewritten equations or table data go to the engine.
const reports = rows.map(({ text }) => reviewReport(text));
const recheck = refineFinance(reports[rows.indexOf(controls[0])].finance,
  tableCheck.old.cell.slice(1), tableCheck.now.cell.slice(1), 3);
assert.equal(recheck.status,'pass');
assert.equal(recheck.expected,tableResult);
const results = reports.map((report, i) => {
  const { reference, locations, text, excluded } = rows[i];
  const { finance } = report;
  let outcome;
  if (!reference || !finance) {
    assert.equal(report.status, 'incomplete', text);
    assert.ok(!finance, text);
    assert.ok(report.checks.every(row => row.status === 'skipped'), text);
    outcome = reference ? 'unrecognized' : 'excluded';
  } else {
    for (const key of ['old','now']) {
      assert.equal(finance[key].year, reference[key].year, text);
      assert.equal(finance[key].value, reference[key].value, text);
      assert.equal(finance[key].step, reference[key].step, text);
    }
    assert.equal(finance.claimed, reference.claimed, text);
    assert.equal(finance.expected, reference.expected, text);
    outcome = finance.status;
    assert.equal(outcome, reference.confirmed ? 'pass' : 'skipped', text);
    assert.equal(report.status, outcome === 'skipped' ? 'incomplete' : outcome, text);
  }
  return { locations, outcome, text, excluded, reference, finance };
});
const count = outcome => results.filter(r => r.outcome === outcome).length;
const pass = count('pass'), fail = count('fail'), skipped = count('skipped'), unrecognized = count('unrecognized');
const excluded = count('excluded');
assert.equal(excluded, 7);
assert.ok(pass >= 5 && pass + skipped >= 10, 'Annual sentence coverage regressed');
assert.equal(pass + skipped + unrecognized, annotated.length);
console.log(JSON.stringify({
  sourceVerified:!!args.length, ...counts, unique:rows.length, excluded, annotated:annotated.length,
  recognized:pass + fail + skipped, checked:pass + fail, unchecked:skipped + unrecognized,
  outcomes:{ pass, fail, skipped, unrecognized }, tableResult,
  ...(details ? { results } : {}),
}, null, 2));
