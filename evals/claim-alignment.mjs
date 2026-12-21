// Compare source-aware checks with the same Lean checker given just a bare formula.
import { readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { verifyStatement } from '../bin/claim-alignment.mjs';
import { verifyRate } from '../bin/lean-rate.mjs';

const cases = JSON.parse(readFileSync(new URL('./alignment.json', import.meta.url), 'utf8'));
const started = performance.now();
const summary = {
  scheduled: cases.length, matched: 0, proved: 0, refuted: 0, mismatch: 0, unsupported: 0,
  bareProved: 0, bareRefuted: 0, executionErrors: 0, unexpected: 0,
};
const rows = [];
for (const { id, statement, translation, expected } of cases) {
  const result = verifyStatement(statement, translation);
  const actual = result.checked ? result.verdict : result.reason;
  summary[result.alignment]++;
  if (result.checked) summary[result.verdict]++;
  else if (result.alignment === 'matched') summary.executionErrors++;
  if (actual !== expected) summary.unexpected++;
  const row = { id, expected, actual, alignment: result.alignment, checked: result.checked };
  if (result.differences?.length) row.differences = result.differences;
  if (expected === 'mismatch') {
    // Deliberately discard names and event types on the pre-labelled mutation set only.
    // This is an arithmetic control, never an answer to the original statement.
    const formula = translation.replace(/(?:failure|success)\([A-Z]:(\d+\/\d+)\)/g, '$1');
    const control = verifyRate(formula);
    row.bareFormula = formula;
    row.bareVerdict = control.checked ? control.verdict : control.reason;
    if (!control.checked) summary.executionErrors++;
    else if (control.verdict === 'proved') summary.bareProved++;
    else summary.bareRefuted++;
  }
  rows.push(row);
}
summary.elapsedMs = Math.round(performance.now() - started);
if (process.argv.includes('--json')) console.log(JSON.stringify({ summary, rows }, null, 2));
else {
  console.table(rows);
  console.log('Alignment benchmark', JSON.stringify(summary));
}
if (summary.executionErrors || summary.unexpected) process.exitCode = 2;
