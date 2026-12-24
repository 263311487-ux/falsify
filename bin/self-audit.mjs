/**
 * Deterministic self-audit primitives for falsify.
 *
 * This module audits the checker as an object of study. It never treats a
 * survived control as proof that a claim is true. A missed mutation creates a
 * blind spot and keeps the result failed until an independent retest covers it.
 */

export const VERDICTS = Object.freeze(['pass', 'fail', 'abstain', 'out-of-scope']);

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const identifier = value => typeof value === 'string' && /^[a-z][a-z0-9._-]{0,31}$/i.test(value);
const asList = value => Array.isArray(value) ? value : value === undefined ? [] : [value];

export function normalizeVerdict(value) {
  const raw = typeof value === 'string' ? value : value?.status ?? value?.verdict;
  if (typeof raw !== 'string') return 'unavailable';
  const verdict = raw.toLowerCase().replace(/_/g, '-');
  if (verdict === 'skipped' || verdict === 'incomplete' || verdict === 'deferred') return 'abstain';
  if (verdict === 'outofscope') return 'out-of-scope';
  return VERDICTS.includes(verdict) ? verdict : 'unavailable';
}

export function validateHypothesis(hypothesis) {
  if (!isObject(hypothesis) || !identifier(hypothesis.id) ||
      typeof hypothesis.claim !== 'string' || !hypothesis.claim.trim())
    throw Error('A hypothesis requires an id and nonblank claim.');
  if (hypothesis.scope !== undefined && typeof hypothesis.scope !== 'string')
    throw Error('Hypothesis scope must be text.');
  if (hypothesis.assumptions !== undefined && !Array.isArray(hypothesis.assumptions))
    throw Error('Hypothesis assumptions must be an array.');
  if (hypothesis.predictions === undefined)
    throw Error('A hypothesis requires predictions.');
  if (!isObject(hypothesis.predictions) && !Array.isArray(hypothesis.predictions))
    throw Error('Hypothesis predictions must be an object or array.');
  if (hypothesis.status !== undefined &&
      !['active', 'refuted', 'survived', 'deferred', 'blind'].includes(hypothesis.status))
    throw Error('Unknown hypothesis status.');
  return true;
}

function predictionFor(hypothesis, test) {
  const predictions = hypothesis.predictions;
  const id = typeof test === 'string' ? test : test?.id;
  if (Array.isArray(predictions)) {
    const row = predictions.find(item => item?.testId === id || item?.id === id);
    return row?.outcome ?? row?.prediction ?? row?.value ?? null;
  }
  if (id !== undefined && Object.prototype.hasOwnProperty.call(predictions, id)) return predictions[id];
  return Object.prototype.hasOwnProperty.call(predictions, 'default') ? predictions.default : null;
}

/** Return what every hypothesis predicts for a candidate test. */
export function predictionVector(test, hypotheses = []) {
  if (!Array.isArray(hypotheses)) throw Error('hypotheses must be an array.');
  return hypotheses.map(hypothesis => {
    validateHypothesis(hypothesis);
    return { hypothesisId: hypothesis.id, prediction: predictionFor(hypothesis, test) };
  });
}

function entropy(groups) {
  const total = groups.reduce((sum, group) => sum + group, 0);
  if (!total || groups.length < 2) return 0;
  return groups.reduce((sum, group) => {
    if (!group) return sum;
    const p = group / total;
    return sum - p * Math.log2(p);
  }, 0);
}

/**
 * Choose the candidate with the most useful separation. Ties are resolved by
 * id so the same plan is produced in every host.
 */
export function selectTest(tests, hypotheses = [], options = {}) {
  if (!Array.isArray(tests) || !tests.length || !Array.isArray(hypotheses) || hypotheses.length < 2) return null;
  const costWeight = Number.isFinite(options.costWeight) ? options.costWeight : 0.05;
  const coverageWeight = Number.isFinite(options.coverageWeight) ? options.coverageWeight : 0.1;
  const blindClasses = new Set(asList(options.blindClasses));
  const scored = tests.map((test, index) => {
    if (!isObject(test) || !identifier(test.id)) throw Error('Every candidate test needs a valid id.');
    const vector = predictionVector(test, hypotheses);
    if (vector.some(row => row.prediction === null || row.prediction === undefined)) return null;
    const groups = new Map();
    for (const row of vector) {
      const key = JSON.stringify(row.prediction);
      groups.set(key, (groups.get(key) || 0) + 1);
    }
    const coverage = asList(test.covers).filter(item => blindClasses.has(item)).length;
    const cost = Number.isFinite(test.cost) && test.cost >= 0 ? test.cost : 0;
    const separation = entropy([...groups.values()]);
    const score = separation - costWeight * cost + coverageWeight * coverage;
    return { test, vector, score, index };
  }).filter(Boolean).filter(row => {
    const distinct = new Set(row.vector.map(item => JSON.stringify(item.prediction))).size;
    return distinct > 1;
  });
  if (!scored.length) return null;
  scored.sort((a, b) => b.score - a.score || (a.test.id < b.test.id ? -1 : a.test.id > b.test.id ? 1 : a.index - b.index));
  const winner = scored[0];
  return { ...winner.test, predictionVector: winner.vector, score: winner.score,
    rationale: { separation: entropy([...new Set(winner.vector.map(row => JSON.stringify(row.prediction)))]
        .map(key => winner.vector.filter(row => JSON.stringify(row.prediction) === key).length)),
      cost: Number.isFinite(winner.test.cost) ? winner.test.cost : 0,
      blindClassCoverage: asList(winner.test.covers).filter(item => blindClasses.has(item)) } };
}

function callChecker(checker, sample) {
  try {
    // Only the observation and its separately supplied evidence reach the
    // checker. Expected verdicts, mutation labels and base-case links stay in
    // the scorer so a checker cannot pass by reading the answer key.
    const result = checker(sample.text, sample.evidence);
    const status = normalizeVerdict(result);
    return status === 'unavailable' ? { status, reason: 'invalid-checker-result' } :
      { status, ...(isObject(result) && typeof result.reason === 'string' ? { reason: result.reason } : {}) };
  } catch {
    return { status: 'unavailable', reason: 'checker-error' };
  }
}

function classification(expected, actual) {
  if (actual === 'unavailable') return 'unavailable';
  if (expected === actual) {
    if (expected === 'fail') return 'detected';
    if (expected === 'pass') return 'accepted';
    if (expected === 'abstain') return 'correctAbstention';
    return 'correctScopeBoundary';
  }
  if (expected === 'fail' && actual === 'pass') return 'missed';
  if (expected === 'pass' && actual === 'fail') return 'falseAlarm';
  if (actual === 'abstain') return 'unresolved';
  if (actual === 'out-of-scope' && expected !== 'out-of-scope') return 'unresolved';
  if (expected === 'abstain' || expected === 'out-of-scope') return 'overreach';
  return 'wrongVerdict';
}

function validateCase(sample, index, mutation = false) {
  const allowed = new Set(['id', 'text', 'evidence', 'expected', ...(mutation ? ['mutationType', 'baseCase'] : [])]);
  if (!isObject(sample) || Object.keys(sample).some(key => !allowed.has(key)) ||
      !identifier(sample.id) || sample.expected === undefined ||
      !VERDICTS.includes(sample.expected))
    throw Error(`Invalid ${mutation ? 'mutation' : 'case'} ${index + 1}.`);
  if (typeof sample.text !== 'string' || !sample.text.trim() || sample.text.length > 20000)
    throw Error(`A ${mutation ? 'mutation' : 'case'} requires nonblank text up to 20,000 characters.`);
  if (sample.evidence !== undefined && (typeof sample.evidence !== 'string' || sample.evidence.length > 20000))
    throw Error('Evidence must be text up to 20,000 characters.');
  if (sample.mutationType !== undefined && !identifier(sample.mutationType)) throw Error('Invalid mutation type.');
  if (sample.baseCase !== undefined && !identifier(sample.baseCase)) throw Error('Invalid base case.');
}

/** Audit a checker against frozen positive, negative and boundary controls. */
export function auditChecker({ cases = [], mutations = [], checker } = {}) {
  if (typeof checker !== 'function') throw Error('checker must be a function.');
  if (!Array.isArray(cases) || !Array.isArray(mutations) || !cases.length || !mutations.length ||
      cases.length > 50 || mutations.length > 50)
    throw Error('Supply 1–50 cases and 1–50 mutations.');
  const samples = [...cases.map((sample, index) => { validateCase(sample, index); return { ...sample, kind: 'case' }; }),
    ...mutations.map((sample, index) => { validateCase(sample, index, true); return { ...sample, kind: 'mutation' }; })];
  if (!samples.length || samples.length > 100) throw Error('Supply 1–100 cases and mutations in total.');
  const ids = new Set();
  for (const sample of samples) {
    if (ids.has(sample.id)) throw Error('Case and mutation IDs must be unique.');
    ids.add(sample.id);
  }
  for (const sample of mutations) {
    if (sample.baseCase !== undefined && !cases.some(row => row.id === sample.baseCase))
      throw Error(`Mutation ${sample.id} refers to an unknown base case.`);
  }
  const rows = samples.map(sample => {
    const observed = callChecker(checker, sample);
    return { id: sample.id, kind: sample.kind, mutationType: sample.mutationType,
      baseCase: sample.baseCase, expected: sample.expected, ...observed,
      classification: classification(sample.expected, observed.status) };
  });
  const summary = { total: rows.length, cases: cases.length, mutations: mutations.length,
    detectedErrors: rows.filter(row => row.classification === 'detected').length,
    missedErrors: rows.filter(row => row.classification === 'missed').length,
    falseAlarms: rows.filter(row => row.classification === 'falseAlarm').length,
    accepted: rows.filter(row => row.classification === 'accepted').length,
    correctAbstentions: rows.filter(row => row.classification === 'correctAbstention').length,
    overreach: rows.filter(row => row.classification === 'overreach').length,
    unavailable: rows.filter(row => row.classification === 'unavailable').length,
    wrongVerdicts: rows.filter(row => row.classification === 'wrongVerdict').length,
    unresolved: rows.filter(row => row.classification === 'unresolved').length,
    unchecked: rows.filter(row => ['correctAbstention', 'correctScopeBoundary', 'overreach', 'unavailable', 'unresolved'].includes(row.classification)).length };
  const byType = new Map();
  for (const row of rows.filter(row => row.expected === 'fail')) {
    const type = row.mutationType || (row.kind === 'mutation' ? 'unspecified' : 'untyped-error');
    const current = byType.get(type) || { mutationType: type, injected: 0, detected: 0, missed: 0 };
    current.injected++;
    if (row.classification === 'detected') current.detected++;
    if (row.classification === 'missed') current.missed++;
    byType.set(type, current);
  }
  const blindSpots = [...byType.values()].filter(row => row.missed).map(row => ({
    id: `blind-${row.mutationType}`.replace(/[^a-z0-9._-]/gi, '-').slice(0, 64),
    class: row.mutationType, missed: row.missed, injected: row.injected,
    coverage: row.injected ? row.detected / row.injected : 0,
    status: 'open',
    proposedTest: `Add an independent control for ${row.mutationType}.` }));
  const expectedErrors = rows.filter(sample => sample.expected === 'fail').length;
  const hasValidControl = cases.some(sample => sample.expected === 'pass');
  const hasKnownError = expectedErrors > 0;
  const hasMutationError = mutations.some(sample => sample.expected === 'fail');
  const status = summary.missedErrors || summary.falseAlarms || summary.overreach || summary.wrongVerdicts ? 'fail' :
    summary.unavailable || summary.unresolved || !hasValidControl || !hasKnownError || !hasMutationError ? 'incomplete' : 'pass';
  const denominator = expectedErrors || 0;
  return { mode: 'self-audit', status, summary, rows, blindSpots,
    coverage: denominator ? summary.detectedErrors / denominator : null,
    blindSpotRate: denominator ? summary.missedErrors / denominator : null,
    errorClasses: [...byType.values()] };
}

const textReplacements = Object.freeze({
  'count-substitution': input => String(input).replace(/\b(\d+)\s*(\/|of)\s*(\d+)\b/, (_, a, op, b) =>
    `${incrementDecimal(a)}${op}${b}`),
  'unbound-body-count': input => {
    const text = String(input);
    const match = /\b(\d+)\b(?=\s*(?:(?:人|笔)|(?:people|events|registrations|signups)\b))/i.exec(text);
    return match ? text.slice(0, match.index) + '999' + text.slice(match.index + match[1].length) : text;
  },
  'percent-substitution': input => String(input).replace(/(\d+(?:\.\d+)?)\s*%/, (_, p) => `${Number(p) + 1}%`),
  'unit-confusion': input => String(input).replace(/percentage points?/ig, 'percent'),
});

function incrementDecimal(value) {
  const digits = String(value);
  let carry = 1, output = '';
  for (let i = digits.length - 1; i >= 0; i--) {
    const n = digits.charCodeAt(i) - 48 + carry;
    output = String(n % 10) + output;
    carry = n >= 10 ? 1 : 0;
  }
  return carry ? '1' + output : output;
}

/** Apply a named deterministic mutation to a textual input. */
export function mutateCase(input, mutationType) {
  if (!Object.prototype.hasOwnProperty.call(textReplacements, mutationType))
    throw Error(`Unknown mutation type: ${mutationType}`);
  const output = textReplacements[mutationType](input);
  if (output === String(input)) throw Error(`Mutation ${mutationType} did not change the input.`);
  return output;
}

/** Run checker audit and optionally choose the next discriminating test. */
export function runSelfAudit(options = {}) {
  const result = auditChecker(options);
  const hypotheses = options.hypotheses || [];
  const candidateTests = options.candidateTests || [];
  const nextTest = candidateTests.length ? selectTest(candidateTests, hypotheses, {
    ...(options.selection || {}), blindClasses: result.blindSpots.map(item => item.class) }) : null;
  return { ...result, ...(nextTest ? { nextTest } : {}),
    limitations: [
      'Coverage is limited to the supplied controls and mutation families.',
      'Mutation classes are supplied labels. A label does not prove that the mutation changed only one factor.',
      'Use paired controls and independent evidence when multiple fields or causes could change together.',
      'A detected mutation shows checker behavior on that mutation, not truth of the underlying claim.',
      'Independent holdout cases are required before claiming transfer to new domains.',
    ] };
}

export function renderSelfAudit(report) {
  if (!isObject(report) || report.mode !== 'self-audit') throw Error('Invalid self-audit report.');
  const s = report.summary;
  const lines = [`falsify · self-audit · ${String(report.status).toUpperCase()}`,
    `Detected errors ${s.detectedErrors} · missed ${s.missedErrors} · false alarms ${s.falseAlarms}`,
    `Accepted ${s.accepted} · abstentions ${s.correctAbstentions} · unavailable ${s.unavailable}`,
    `Coverage ${report.coverage === null ? 'n/a' : report.coverage} · blind-spot rate ${report.blindSpotRate === null ? 'n/a' : report.blindSpotRate}`];
  for (const blind of report.blindSpots || []) lines.push(`Blind spot ${blind.class} · ${blind.missed} missed · coverage ${blind.coverage}`);
  if (report.nextTest) lines.push(`Next test ${report.nextTest.id} · score ${report.nextTest.score}`);
  lines.push(...(report.limitations || []).map(value => `Scope · ${value}`));
  return lines.join('\n');
}
