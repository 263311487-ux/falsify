// Replay the original solution strings. The two curated replays prepare different inputs.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { scanReport } from '../bin/scan.mjs';

assert.equal(process.argv.length, 3, 'Usage: node tests/replay-raw.mjs example_model_solutions.jsonl');
const bytes = readFileSync(process.argv[2]);
const sha256 = createHash('sha256').update(bytes).digest('hex');
assert.equal(sha256, '4bc62db838f8418365d51c627bd66294cbdca9fb7f01519cb13f0dce8c51580b',
  'Expected the original GSM8K example_model_solutions.jsonl with unchanged line endings');
const lines = bytes.toString('utf8').trimEnd().split('\n');
assert.equal(lines.length, 1319);

const fields = ['6b_finetuning', '6b_verification', '175b_finetuning', '175b_verification'];
const cases = name => JSON.parse(readFileSync(new URL('../docs/cases/' + name, import.meta.url), 'utf8'));
const equations = new Set(cases('records.json').flatMap(({ line, answers }) =>
  answers.map(({ field }) => line + ':' + field)));
const percentages = new Map(cases('percentages.json').map(q => [q.line, q.question]));

// Compare the last printed percentage on the preceding line with A: for the
// 44-answer subset only. Ignore trailing decimal zeros without rounding.
function alignment(solution) {
  const [previous, final] = solution.trimEnd().split('\n').slice(-2);
  const [, answer] = /^A: (\d+(?:\.\d+)?)$/.exec(final);
  const shown = [...previous.matchAll(/(?<![\d.])(\d+(?:\.\d+)?) *%/g)].pop();
  if (!shown) return 'absent';
  const normalize = value => value.replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
  return normalize(shown[1]) === normalize(answer) ? 'equal' : 'different';
}

const rows = lines.flatMap((text, index) => {
  const q = JSON.parse(text);
  const line = index + 1;
  const selected = /what percent/i.test(q.question) && !/[%$]/.test(q.question);
  if (selected) assert.equal(percentages.get(line), q.question);
  return fields.map(field => {
    const { solution, is_correct } = q[field];
    assert.equal(typeof solution, 'string');
    assert.equal(typeof is_correct, 'boolean');
    const report = scanReport(solution);
    return {
      line, field, correct: is_correct, report, percentSign: /[%％]/.test(solution),
      equation: equations.has(line + ':' + field),
      alignment: selected ? alignment(solution) : undefined,
    };
  });
});

const subset = rows.filter(r => r.alignment);
const selectedEquations = rows.filter(r => r.equation);
const overlap = subset.filter(r => r.equation);
const withSign = rows.filter(r => r.percentSign);
const questions = group => new Set(group.map(r => r.line)).size;
assert.equal(questions(subset), percentages.size);
assert.equal(selectedEquations.length, equations.size);
assert.deepEqual([rows.length, withSign.length, questions(withSign)], [5276, 351, 150]);
assert.deepEqual([subset.length, selectedEquations.length, overlap.length, questions(overlap)], [44, 20, 13, 6]);

function totals(items, other) {
  const count = status => items.filter(item => item.status === status).length;
  return { pass: count('pass'), fail: count('fail'), [other]: count(other) };
}

function summarize(group) {
  const count = predicate => group.filter(predicate).length;
  const reports = correct => totals(group.filter(r => r.correct === correct).map(r => r.report), 'incomplete');
  const candidates = group.flatMap(r => r.report.results);
  return {
    questions: questions(group), responses: group.length,
    finalCorrect: reports(true), finalIncorrect: reports(false),
    noPercentages: count(r => r.report.reason === 'no-percentages'),
    candidates: {
      ...totals(candidates, 'skipped'),
      unpaired: candidates.filter(c => c.reason === 'unpaired').length,
    },
  };
}

// Count each response once even if it contains multiple scaled expressions.
// Keep skipped matches and partial reports in the audit trail.
const scaled = candidate => candidate.kind === 'scaled';
const matched = rows.filter(r => r.report.results.some(scaled));
const matches = matched.flatMap(({ line, field, report, correct }) =>
  report.results.filter(scaled).map(c => ({
    sourceLine: line, field, solutionLine: c.line, column: c.column,
    input: c.input, status: c.status, expectedPercent: c.expectedPercent, reason: c.reason,
    reportStatus: report.status, finalCorrect: correct,
  })));

const aligned = state => subset.filter(r => r.alignment === state).length;
const precedingLine = { equal: aligned('equal'), different: aligned('different'), absent: aligned('absent') };
assert.deepEqual(precedingLine, { equal: 33, different: 1, absent: 10 });
console.log(JSON.stringify({
  sha256, all: summarize(rows), withPercentSign: summarize(withSign),
  percentageReplay: { ...summarize(subset), precedingLine },
  equationReplay: summarize(selectedEquations),
  overlap: { questions: questions(overlap), responses: overlap.length },
  scaled: {
    questions: questions(matched), responses: matched.length,
    reports: totals(matched.map(r => r.report), 'incomplete'),
    expressions: totals(matches, 'skipped'), matches,
  },
}, null, 2));
