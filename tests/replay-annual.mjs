// Rebuild the exact sample with --source or replay the bundled texts offline.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { reviewReport } from '../bin/review.mjs';

const args = process.argv.slice(2);
const details = args.includes('--details');
if (details) args.splice(args.indexOf('--details'), 1);
assert.ok(!args.length || (args.length === 2 && args[0] === '--source' && args[1]),
  'Usage: node tests/replay-annual.mjs [--details] [--source tatqa_dataset_train.json]');

const sha256 = data => createHash('sha256').update(data).digest('hex');
const snapshot = JSON.parse(readFileSync(new URL('../docs/finance/annual.json', import.meta.url), 'utf8'));
const { counts, rows } = snapshot;
const digest = '2df6e722cdbaaa37efcbfb280f5c9a15be29a6ec18f618ef936fe63cc6d07c69';
assert.equal(snapshot.commit, '870accc41953dcde885aabeb963d94aabdc0fbc3');
assert.equal(snapshot.sha256, digest);
assert.equal(snapshot.license, 'https://creativecommons.org/licenses/by/4.0/');

// Preserve every source location, including repetitions. Deduplicate only
// exact texts without collapsing whitespace or removing headings.
function rebuild(train, devTexts) {
  const counts = { tables:train.length, paragraphs:0, fragments:0, percent:0, twoYears:0,
    change:0, candidates:0, distinct:0, overlap:0 };
  const groups = new Map();
  for (const [i, doc] of train.entries()) {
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
        if (!groups.has(text)) groups.set(text, []);
        groups.get(text).push({ table:i+1, paragraph:j+1, sentence:k+1, uid:para.uid });
      }
    }
  }
  counts.distinct = groups.size;
  const rows = [];
  for (const [text, locations] of groups) {
    if (devTexts.has(text)) counts.overlap++;
    else rows.push({ text, locations, sha256:sha256(text) });
  }
  rows.sort((a,b) => a.sha256 < b.sha256 ? -1 : a.sha256 > b.sha256 ? 1 : 0);
  return { counts, rows };
}

if (args.length) {
  const raw = readFileSync(args[1]);
  assert.equal(sha256(raw), digest, 'Unexpected TAT-QA training file');
  const dev = JSON.parse(readFileSync(new URL('../docs/finance/sentences.json', import.meta.url), 'utf8'));
  const devTexts = new Set(dev.rows.map(row => row.text));
  assert.equal(devTexts.size, 18);
  const rebuilt = rebuild(JSON.parse(raw.toString('utf8')), devTexts);
  assert.deepEqual(rebuilt, { counts, rows:rows.map(({ text, locations, sha256 }) => ({ text, locations, sha256 })) });
}
assert.deepEqual(counts, { tables:2201, paragraphs:10519, fragments:21472, percent:1392,
  twoYears:455, change:286, candidates:86, distinct:83, overlap:0 });
assert.equal(rows.length, counts.distinct - counts.overlap);
assert.equal(rows.flatMap(row => row.locations).length, counts.candidates);
for (const [i,row] of rows.entries()) {
  assert.equal(sha256(row.text), row.sha256);
  assert.ok(row.locations.length > 0 && row.note);
  if (i) assert.ok(rows[i-1].sha256 < row.sha256);
}
// Lock each annotation and first outcome independently of changes to the
// live recognizer. JSON serialization ignores differences in file line endings.
const frozen = rows.map(row => [row.sha256, row.initial, row.reference]);
assert.equal(sha256(JSON.stringify(frozen)), '6f0e6967348d40a8dd5efd40a5461c12553cd4f92f8598d341a1dea9b60a613c');

// Cross-check Python Fraction references with integer arithmetic. The ratio
// is smallest at the highest old level and lowest new level. All claims here
// are nonzero, so the signed rounded endpoints determine the verdict.
const normalizePercent = s => s.replace(/,/g,'').replace(/\s*(?:%|per\s*cent)$/i,'%');
const places = s => s.split('.')[1]?.length || 0;
function checkReference({ text, reference:r, initial }) {
  if (!r) return assert.equal(initial, 'excluded');
  const { old, now, claimed, direction, expected, status } = r;
  assert.ok(old.year < now.year);
  assert.equal(direction, claimed.startsWith('-') ? -1 : 1);
  const precision = places(claimed.slice(0,-1));
  const target = BigInt(claimed.replace(/[.%]/g,''));
  assert.notEqual(target, 0n);
  const percents = text.match(/\b[\d,]+(?:\.\d+)?\s*(?:%|per\s*cent\b)/gi) || [];
  assert.ok(percents.map(normalizePercent).includes(claimed.replace(/^-/,'')), text);
  const scale = Math.max(...[old.value, old.step, now.value, now.step].map(places));
  const units = s => BigInt(s.replace('.','')) * 10n ** BigInt(scale-places(s));
  for (const side of [old,now]) {
    assert.ok(text.includes(side.quote) && text.includes(side.year), text);
    const [,digits,unit] = /^(?:NT)?\$([\d,.]+)(?: (million|billion))?$/.exec(side.quote);
    const factor = unit === 'billion' ? 9 : unit === 'million' ? 6 : 0;
    const step = 10n ** BigInt(factor+scale-places(digits));
    assert.equal(units(side.step), step, text);
    assert.equal(units(side.value), BigInt(digits.replace(/[,.]/g,''))*step, text);
    assert.ok(units(side.value) > 0n);
  }
  const a = 2n*units(old.value), b = 2n*units(now.value);
  const dx = units(old.step), dy = units(now.step);
  function round(x,y) {
    const scaled = (y-x)*100n*10n**BigInt(precision);
    const magnitude = scaled < 0n ? -scaled : scaled;
    const rounded = (2n*magnitude+x)/(2n*x);
    return scaled < 0n ? -rounded : rounded;
  }
  assert.equal(places(expected.slice(0,-1)), precision);
  assert.equal(round(a,b), BigInt(expected.replace(/[.%]/g,'')), text);
  const low = round(a+dx,b-dy), high = round(a-dx,b+dy);
  const verdict = target < low || target > high ? 'fail' : low === high ? 'pass' : 'skipped';
  assert.equal(status, verdict, text);
  assert.ok(initial === 'unrecognized' || initial === status, text);
}
rows.forEach(checkReference);
const annotated = rows.filter(row => row.reference);
assert.equal(annotated.length, 45);
const countReference = status => annotated.filter(row => row.reference.status === status).length;
const reference = { pass:countReference('pass'), fail:countReference('fail'), skipped:countReference('skipped') };
assert.deepEqual(reference, { pass:17, fail:0, skipped:28 });
const displayDifferences = annotated.filter(({ reference:r }) => r.claimed !== r.expected).length;
assert.equal(displayDifferences, 8);

// Only original fragments reach the reviewer. A parser miss is counted
// separately from a recognized comparison with insufficient precision.
let mutated = 0;
const results = rows.map(({ text, locations, reference, initial, note }) => {
  const report = reviewReport(text);
  const { finance, checks } = report;
  let outcome;
  if (!reference || !finance) {
    assert.ok(!finance, text);
    assert.equal(report.status, 'incomplete', text);
    assert.ok(checks.every(check => check.status === 'skipped'), text);
    outcome = reference ? 'unrecognized' : 'excluded';
  } else {
    for (const side of ['old','now']) {
      const found = finance[side];
      assert.equal(text.slice(found.start,found.end), found.quote, text);
      for (const key of ['quote','year','value','step']) assert.equal(found[key], reference[side][key], text);
    }
    for (const key of ['direction','claimed','expected','status']) assert.equal(finance[key], reference[key], text);
    assert.equal(checks.length, 1, text);
    assert.equal(checks[0].kind, 'finance', text);
    assert.equal(text.slice(checks[0].start,checks[0].end), checks[0].quote, text);
    const magnitude = normalizePercent(checks[0].quote);
    assert.equal(magnitude, reference.claimed.replace(/^-/,''), text);
    outcome = finance.status;
    // Natural references contain no certain contradictions. Change only
    // the last digit of a confirmed percentage, retaining its precision.
    if (outcome === 'pass') {
      const { start, end, quote } = checks[0];
      const wrong = quote.replace(/\d(?=\D*$)/, digit => digit === '9' ? '8' : String(Number(digit)+1));
      const altered = reviewReport(text.slice(0,start)+wrong+text.slice(end));
      assert.equal(altered.finance?.status,'fail',text);
      assert.equal(altered.finance.expected,finance.expected,text);
      assert.equal(altered.status,'fail',text);
      mutated++;
    }
    assert.equal(report.status, outcome === 'skipped' ? 'incomplete' : outcome, text);
  }
  return { text, locations, note, reference, initial, outcome, finance };
});
function summary(key) {
  const count = status => results.filter(row => row[key] === status).length;
  const pass = count('pass'), fail = count('fail'), skipped = count('skipped');
  const unrecognized = count('unrecognized'), excluded = count('excluded');
  const recognized = pass + fail + skipped;
  assert.equal(excluded, 38);
  assert.equal(recognized + unrecognized, annotated.length);
  return { recognized, checked:pass + fail, unchecked:skipped + unrecognized, pass, fail, skipped, unrecognized, excluded };
}
const initial = summary('initial');
assert.deepEqual(initial, { recognized:8, checked:4, unchecked:41, pass:4, fail:0, skipped:4, unrecognized:37, excluded:38 });
const current = summary('outcome');
assert.ok(current.recognized >= 25 && current.pass >= 10, 'Annual coverage regressed');
assert.equal(mutated, current.pass);
console.log(JSON.stringify({
  sourceVerified:!!args.length, ...counts, unique:rows.length, annotated:annotated.length, displayDifferences,
  reference, initial, current, syntheticContradictionsDetected:mutated, ...(details ? { results } : {}),
}, null, 2));
