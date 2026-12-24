#!/usr/bin/env node
// Local MCP over stdio. All tools operate on inline arguments only.
import { once } from 'node:events';
import { discover } from './discover.mjs';
import { explore } from './explore.mjs';
import { renderScan, scanReport } from './scan.mjs';
import { auditVariables } from './variables.mjs';
import { labelStructure } from './structure.mjs';
import { planMeasurement as replayMeasurement } from './measurement-plan.mjs';
import { runSelfAudit, renderSelfAudit } from './self-audit.mjs';

const versions = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const serverInfo = { name: 'falsify', version: '0.22.0' };
const scanTool = {
  name: 'scan_report',
  description: 'Check displayed percentages against counts, rounded half up. ' +
    'Set requireEvidence to true to require independent sources even for inline counts. ' +
    'Use baseline to flag metrics from a previous approved report that the current report omits. ' +
    'For individual samples, map the evidence columns with records. To combine groups, set pool to the total metric name. ' +
    'Returns pass, fail or incomplete with line numbers. Only recognized arithmetic is checked. ' +
    'Inline text only, up to 65,536 UTF-8 bytes each for report, evidence and baseline. No file access, network, Lean or installation.',
  inputSchema: {
    type: 'object', required: ['report'], additionalProperties: false,
    properties: {
      report: { type: 'string', description: 'Report text, e.g. 7/20 (35%), or signup: 35% with evidence.' },
      baseline: { type: 'string', description: 'Previous approved report with unique named percentages. The current report must retain each exact name. New metrics and changed values are allowed. Prior counts never supply evidence.' },
      evidence: { type: 'string', description: 'Inline counts keyed by metric, e.g. metric,count,total\nsignup,7,20, or individual samples with records. Required with pool, records or requireEvidence set to true.' },
      requireEvidence: { type: 'boolean', default: false, description: 'Require independent evidence for each recognized percentage. Missing evidence yields incomplete. Check gaps for reasons and line numbers.' },
      pool: { type: 'string', minLength: 1, description: 'Optional total metric in the report. Requires evidence with at least two disjoint groups. Only precomputed counts may include a total row, which must match both sums.' },
      records: {
        type: 'object', required: ['id', 'outcome'], additionalProperties: false,
        description: 'Map CSV or TSV headers in evidence. Supply one sample per row and no totals. Without group, report one named metric and omit pool. Supply yes and no together for custom case-sensitive outcome values.',
        properties: {
          id: { type: 'string', minLength: 1, description: 'Header for sample IDs unique across all groups.' },
          outcome: { type: 'string', minLength: 1, description: 'Header for the binary outcome.' },
          group: { type: 'string', minLength: 1, description: 'Optional header for group names. Required when combining records with pool.' },
          yes: { type: 'string', minLength: 1, description: 'Positive outcome value. Defaults to "1".' },
          no: { type: 'string', minLength: 1, description: 'Negative outcome value. Defaults to "0".' },
        },
        dependentRequired: { yes: ['no'], no: ['yes'] },
      },
    },
  },
};

const identifier = { type: 'string', pattern: '^[A-Za-z][A-Za-z0-9._-]{0,31}$' };
const nonempty = maxLength => ({ type: 'string', minLength: 1, maxLength, pattern: '\\S' });
const label = nonempty(240);
const category = nonempty(120);
const boundedNumber = { type: 'number', minimum: Number.MIN_SAFE_INTEGER, maximum: Number.MAX_SAFE_INTEGER };
const interval = {
  type: 'array', minItems: 2, maxItems: 2, items: boundedNumber,
  description: 'Inclusive [min, max]. Use equal endpoints for a point measurement.',
};
const shape = (required, optional = {}) => ({
  type: 'object', required: Object.keys(required), additionalProperties: false, properties: { ...required, ...optional },
});
const compareTool = {
  name: 'compare_hypotheses',
  description: 'Rank tests that can distinguish competing hypotheses and replay observations against their predictions. ' +
    'Returns remaining IDs, exclusions, reasons and a suggested next test. A survivor is provisional. ' +
    'Withdraw unreliable sources in observations. An optional target reveals a threshold decision. ' +
    'Inline plan only, up to 65,536 UTF-8 bytes. Use non-sensitive IDs. No test execution, file or network access.',
  inputSchema: shape({
    plan: shape({
      version: { type: 'integer', enum: [1] },
      question: nonempty(500),
      hypotheses: { type: 'array', minItems: 2, maxItems: 12, items: shape({ id: identifier, label }) },
      tests: {
        type: 'array', minItems: 1, maxItems: 32,
        items: shape({
          id: identifier, label,
          source: { ...identifier, description: 'Reuse the same ID for tests sharing a source.' },
          cost: { type: 'integer', minimum: 1, maximum: 1000000 },
          independent: { type: 'boolean', description: 'Declare independence from the original evidence.' },
          predictions: {
            type: 'object', minProperties: 2, maxProperties: 12, propertyNames: identifier,
            description: 'One entry per hypothesis ID. Use intervals for all hypotheses or category lists for all.',
            additionalProperties: { oneOf: [interval, {
              type: 'array', minItems: 1, maxItems: 32, uniqueItems: true, items: category,
            }] },
          },
        }),
      },
      observations: {
        type: 'array', maxItems: 64,
        description: 'Start with []. Resubmit the full plan each time. Allow one reading per test and one withdrawal per previously observed source.',
        items: { oneOf: [
          shape({
            test: identifier,
            control: { type: 'string', enum: ['pass', 'fail', 'unknown'] },
            value: { oneOf: [interval, category, { type: 'null' }] },
          }),
          shape({ withdraw: { ...identifier, description: 'Source ID. Retract all readings from this source.' } }),
        ] },
      },
    }, {
      target: shape({
        tests: {
          type: 'array', minItems: 1, maxItems: 32, uniqueItems: true, items: identifier,
          description: 'Independent test IDs with identical numeric predictions measuring the same quantity with hard bounds.',
        },
        atLeast: { ...boundedNumber, description: 'Inclusive threshold applied to the intersection of accepted measurements.' },
      }),
    }),
  }),
};
const discoverTool = {
  name: 'discover_rules',
  description: 'Generate competing rules for an integer sequence and choose a fresh term to test. ' +
    'The bounded search cannot establish a unique continuation. Derived formulas, integer predictions, ' +
    'witness values, rule IDs and source IDs may reveal the data. Use non-sensitive numbers and IDs. ' +
    'Inline plan only. No code execution, file or network access.',
  inputSchema: shape({
    plan: shape({
      version: { type: 'integer', enum: [1] },
      prefix: {
        type: 'array', minItems: 3, maxItems: 16,
        items: { type: 'integer', minimum: -1000000000, maximum: 1000000000 },
        description: 'Consecutive terms starting at index 1. Keep later observations in events.',
      },
      horizon: { type: 'integer', minimum: 1, maximum: 8, description: 'Number of future terms to forecast.' },
      events: {
        type: 'array', maxItems: 17,
        description: 'Start with []. Replay the full plan. Use each future index once. Expand once only if canExpand is true.',
        items: { oneOf: [
          shape({
            index: { type: 'integer', minimum: 4, maximum: 24, description: 'One-based index within the forecast horizon.' },
            value: { oneOf: [
              { ...boundedNumber, type: 'integer' },
              { type: 'string', pattern: '^(?:0|-?[1-9][0-9]{0,59})$' },
              { type: 'null' },
            ] },
            source: { ...identifier, description: 'Non-sensitive source ID. Reuse it for observations from the same source.' },
            control: { type: 'string', enum: ['pass', 'fail', 'unknown'] },
            independent: { type: 'boolean', description: 'True only for independent evidence.' },
          }),
          shape({ withdraw: { ...identifier, description: 'Retract all observations from a previously observed source.' } }),
          shape({ expand: { oneOf: [{type:'boolean',enum:[true]},{type:'string',enum:['adapt']}],
            description:'true widens the search. Use "adapt" to also test changes, saturation and rounded ratios.' } }),
        ] },
      },
    }),
  }),
};
const measurement = { type: 'integer', minimum: -1000000000, maximum: 1000000000 };
const variableRow = { inputs: { type: 'array', minItems: 1, maxItems: 4, items: measurement }, value: measurement };
const variableTool = {
  name: 'audit_variables',
  description: 'Find identical inputs with conflicting exact outputs. Search for minimal sets of additional ' +
    'measured fields that separate those records and retest them on held-out rows. ' +
    'Consistency cannot establish causation. Results include field IDs and one-based row numbers. ' +
    'Use non-sensitive IDs. Inline plan only. No file or network access.',
  inputSchema: shape({
    plan: shape({
      version: { type: 'integer', enum: [1] },
      records: {
        type: 'array', minItems: 2, maxItems: 128, items: shape(variableRow),
        description: 'Original rows. Use the same input order and width in every row, including holdout.',
      },
      fields: {
        type: 'array', maxItems: 10,
        description: 'Give each measured field a unique ID and one value per original row in order. Use [] to check for conflicts alone.',
        items: shape({
          name: { type: 'string', pattern: '^[A-Za-z][A-Za-z0-9_-]{0,31}$' },
          values: { type: 'array', minItems: 2, maxItems: 128, items: measurement },
        }),
      },
    }, {
      holdout: {
        type: 'array', maxItems: 128,
        description: 'Fresh rows reserved for retesting. Supply one value per field in the same order as fields.',
        items: shape({ ...variableRow, values: { type: 'array', maxItems: 10, items: measurement } }),
      },
    }),
  }),
};
const trace = { type: 'string', pattern: '^[A-Z]+$', minLength: 1, maxLength: 16 };
const traceObservation = (minLength, maxLength, reading=measurement) => shape({
  trace: { ...trace, minLength, maxLength },
  control: { type: 'string', enum: ['pass', 'fail', 'unknown'] },
  value: { oneOf: [reading, { type: 'null' }], description: 'A passing control requires an exact integer.' },
});
const measureTool = {
  name: 'design_measurement',
  description: 'Find compact counting rules on ordered symbol traces and suggest a fresh trace to test. ' +
    'Supply counts alone to detect when order is missing. Search up to three signed symbol or adjacent-pair counts. ' +
    'With one shortest fit, add challenge: [] to test for blind spots using two traces with identical counts. ' +
    'With two symbols and ordered records, add revision: [] to search longer patterns. ' +
    'For exact readings with zero empty baseline, add expansion: [] to infer weighted terms and inspect repeating increments. ' +
    'Add structure: [] to compare local patterns, position, global counts and switching state. ' +
    'The server only plans and replays tests. Use non-sensitive data, as results can reveal traces and readings. ' +
    'Inline plan only. No code execution, file or network access.',
  inputSchema: shape({
    plan: shape({
      version: { type: 'integer', enum: [1] },
      alphabet: {
        type: 'string', pattern: '^[A-Z]+$', minLength: 2, maxLength: 4,
        description: 'Distinct uppercase ASCII symbols. Their order defines the counts vector.',
      },
      records: {
        type: 'array', minItems: 2, maxItems: 32,
        description: 'Supply traces over the alphabet for every row, or counts for every row. Each row covers 1–16 symbols.',
        items: { oneOf: [
          shape({ trace, value: measurement }),
          shape({
            counts: {
              type: 'array', minItems: 2, maxItems: 4, items: { type: 'integer', minimum: 0, maximum: 16 },
              description: 'One count for each symbol in alphabet order, summing to 1–16.',
            },
            value: measurement,
          }),
        ] },
      },
      events: {
        type: 'array', maxItems: 12,
        description: 'Start with []. Resubmit the entire plan. For traces, each test must match the previous next.trace. With counts, keep events empty.',
        items: traceObservation(1, 4),
      },
    }, {
      challenge: {
        type: 'array', maxItems: 2,
        description: 'Optional after one shortest fit. Start with [] and keep records and events fixed. ' +
          'Append readings for challenge.nextTrace in order. Read the current top-level status. The prior report is historical.',
        items: traceObservation(8, 8),
      },
      revision: {
        type: 'array', maxItems: 12,
        description: 'Optional for two symbols and ordered records. Finish any challenge first. ' +
          'Keep earlier readings fixed. Start with [] and append readings for next.trace to revision. ' +
          'Search signed counts up to four symbols long. Check top-level status and any outside rival.',
        items: traceObservation(1, 8),
      },
      expansion: {
        type: 'array', maxItems: 64,
        description: 'Two symbols and ordered traces. Keep any earlier revision fixed and complete the challenge if present. ' +
          'Start with []. Save next.prediction before measuring next.trace. Append to expansion. Inspect terms, ' +
          'runRival, boundary and current status. A survived model can still be refuted.',
        items: traceObservation(1, 10),
      },
      structure: {
        type: 'array', maxItems: 40,
        description: 'Two symbols and ordered records. Keep earlier phases fixed and finish any requested challenge. ' +
          'Start with []. Calibrate single symbols first (absolute value up to 1e12). Save predictions, ' +
          'measure next.trace and append the controlled reading to structure. Only the current status applies.',
        items: traceObservation(1, 10, {type:'integer',minimum:-1e14,maximum:1e14}),
      },
      contrast: {
        ...traceObservation(1, 16, {type:'integer',minimum:-1e12,maximum:1e12}),
        description: 'Optional one-shot test after expansion survived. Measure runRival.trace or boundary.pattern ' +
          'separately. Submit the unchanged plan plus this reading. The earlier survival is historical.',
      },
    }),
  }),
};
const selfAuditTool = {
  name: 'self_audit',
  description: 'Audit a checker against frozen valid controls and deliberate mutations. Returns detected errors, missed errors, false alarms, unavailable results and open blind spots. This is coverage evidence for the supplied controls, never proof that a claim is true. Inline plan only, up to 65,536 UTF-8 bytes. No code execution, file or network access.',
  inputSchema: shape({
    plan: shape({
      cases: { type: 'array', minItems: 1, maxItems: 50, items: shape({
        id: identifier, text: { type: 'string', minLength: 1, maxLength: 20000 },
        expected: { type: 'string', enum: ['pass','fail','abstain','out-of-scope'] },
      }, { evidence: { type: 'string', maxLength: 20000 } }) },
      mutations: { type: 'array', minItems: 1, maxItems: 50, items: shape({
        id: identifier, text: { type: 'string', minLength: 1, maxLength: 20000 },
        expected: { type: 'string', enum: ['pass','fail','abstain','out-of-scope'] },
      }, {
        evidence: { type: 'string', maxLength: 20000 }, mutationType: identifier, baseCase: identifier,
      }) },
    }),
  }),
};
const tools = new Map([
  [scanTool.name, { schema: scanTool, run: scan, failure: 'Scan failed' }],
  [compareTool.name, { schema: compareTool, run: compare, failure: 'Comparison failed' }],
  [discoverTool.name, { schema: discoverTool, run: discoverRules, failure: 'Discovery failed' }],
  [variableTool.name, { schema: variableTool, run: checkVariables, failure: 'Variable audit failed' }],
  [measureTool.name, { schema: measureTool, run: planMeasurement, failure: 'Measurement design failed' }],
  [selfAuditTool.name, { schema: selfAuditTool, run: selfAudit, failure: 'Self-audit failed' }],
]);
const annotations = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const object = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const text = value => ({ type: 'text', text: value });
const error = (id, code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });
let version;
let ready = false;

// Only share normalized numeric facts, locations and scanner status codes.
// Omit raw lines, metric names, sample IDs, column names and outcome labels.
const fields = [
  'mode', 'kind', 'engine', 'status', 'summary', 'total', 'passed', 'failed', 'skipped', 'results',
  'reason', 'line', 'column', 'formula', 'arithmetic', 'percent', 'expectedPercent',
  'evidence', 'expected', 'observed', 'match', 'evidenceLine', 'pool', 'parts', 'supplied',
  'records', 'lines', 'positiveLines', 'firstLine', 'baselineLine', 'gaps',
];

const nonblank = value => typeof value === 'string' && value.trim().length > 0;
const recordKeys = Object.keys(scanTool.inputSchema.properties.records.properties);
function validRecords(value) {
  return object(value) && nonblank(value.id) && nonblank(value.outcome) &&
    (value.yes === undefined) === (value.no === undefined) &&
    Object.entries(value).every(([key, field]) => recordKeys.includes(key) && nonblank(field));
}

function scan(args) {
  const zh = typeof args.report === 'string' && /[\u4e00-\u9fff]/.test(args.report);
  if (typeof args.report !== 'string' ||
      (args.evidence !== undefined && typeof args.evidence !== 'string') ||
      (args.baseline !== undefined && typeof args.baseline !== 'string') ||
      (args.pool !== undefined && !nonblank(args.pool)) ||
      Object.keys(args).some(k => !Object.prototype.hasOwnProperty.call(scanTool.inputSchema.properties, k))) {
    const help = zh ? '仅支持 report、evidence、baseline、requireEvidence、pool 和 records。报告、证据和基准报告请直接传文本。若提供 pool，请填写非空的合计指标名。' :
      'Use only report, evidence, baseline, requireEvidence, pool and records. Supply report, evidence and baseline as inline strings. An optional pool must be a nonblank metric name.';
    return { isError: true, content: [text(help)] };
  }
  if (args.requireEvidence !== undefined && typeof args.requireEvidence !== 'boolean') {
    const help = zh ? 'requireEvidence 须为布尔值 true 或 false。' : 'Use a boolean for requireEvidence, either true or false.';
    return { isError: true, content: [text(help)] };
  }
  if (args.records !== undefined && !validRecords(args.records)) {
    const help = zh ? 'records 必须是对象，请提供 id 和 outcome 列名。可选填 group 列名，yes 和 no 须成对提供。各值均须为非空字符串。' :
      'Supply records as an object with id and outcome headers, an optional group header, and both yes and no if customized. Use nonblank strings for all values.';
    return { isError: true, content: [text(help)] };
  }
  const scanResult = scanReport(args.report, undefined, args.evidence, args.pool, args.records, args.requireEvidence, args.baseline);
  // A gap only needs a scanner reason and locations. Templates can contain user labels.
  if (scanResult.gaps) scanResult.gaps = scanResult.gaps.map(({ reason, line, column, firstLine, evidenceLine, baselineLine }) =>
    ({ reason, line, column, firstLine, evidenceLine, baselineLine }));
  return success(JSON.stringify(scanResult, fields), report => renderScan(report, zh));
}

function publicSelfAudit(report) {
  const summary = Object.fromEntries([
    'total', 'cases', 'mutations', 'detectedErrors', 'missedErrors', 'falseAlarms',
    'accepted', 'correctAbstentions', 'overreach', 'unavailable', 'wrongVerdicts',
    'unresolved', 'unchecked',
  ].map(key => [key, report.summary[key]]));
  return {
    mode: report.mode,
    status: report.status,
    summary,
    coverage: report.coverage,
    blindSpotRate: report.blindSpotRate,
    blindSpots: (report.blindSpots || []).map(({ id, class: category, missed, injected, coverage, status, proposedTest }) =>
      ({ id, class: category, missed, injected, coverage, status, proposedTest })),
    errorClasses: (report.errorClasses || []).map(({ mutationType, injected, detected, missed }) =>
      ({ mutationType, injected, detected, missed })),
    ...(report.nextTest ? {
      nextTest: {
        id: report.nextTest.id,
        score: report.nextTest.score,
        rationale: report.nextTest.rationale,
      },
    } : {}),
    limitations: report.limitations,
  };
}

function selfAudit({ plan, ...extra }) {
  if (Object.keys(extra).length || !object(plan))
    return { isError: true, content: [text('Supply only an inline self-audit plan object.')] };
  let encoded;
  try { encoded = JSON.stringify(plan); } catch { return { isError: true, content: [text('Invalid self-audit plan.')] }; }
  if (Buffer.byteLength(encoded) > 65536)
    return { isError: true, content: [text('Limit the self-audit plan to 65,536 UTF-8 bytes.')] };
  if (Object.keys(plan).some(key => !['cases', 'mutations'].includes(key)) ||
      !Array.isArray(plan.cases) || !Array.isArray(plan.mutations) ||
      !plan.cases.length || !plan.mutations.length || plan.cases.length > 50 || plan.mutations.length > 50)
    return { isError: true, content: [text('Self-audit requires cases and mutations arrays.')] };
  try {
    const result = runSelfAudit({ ...plan, checker: (text, evidence) => {
      const report = scanReport(text, undefined, evidence);
      return report.status === 'incomplete' ? 'abstain' : report.status;
    }});
    const publicResult = publicSelfAudit(result);
    return success(JSON.stringify(publicResult), report => {
      const s = report.summary;
      const coverage = report.coverage === null ? 'n/a' : report.coverage;
      return `${report.status}. Detected ${s.detectedErrors}, missed ${s.missedErrors}, false alarms ${s.falseAlarms}. ` +
        `Coverage ${coverage}. ${report.blindSpots.length} open blind spots. ` +
        'This is coverage evidence for the supplied controls, not proof of the underlying claim.';
    });
  } catch {
    return { isError: true, content: [text('Invalid self-audit plan. Check unique IDs, expected verdicts and nonblank inputs.')] };
  }
}

function success(json, render) {
  const result = JSON.parse(json);
  const content = [text(render(result))];
  // Older MCP versions transport the same data in a text block.
  if (version < '2025-06-18') return { isError: false, content: [...content, text(json)] };
  return { isError: false, content, structuredContent: result };
}

// Exclude questions, labels, predictions, thresholds and measurement values from both transports.
const comparisonFields = [
  'status', 'remaining', 'next', 'ranking', 'id', 'guaranteed', 'possible', 'cost', 'eligible', 'reason',
  'history', 'test', 'source', 'used', 'excluded', 'dependencies', 'target', 'decision',
];
function compare({ plan, ...extra }) {
  const zh = typeof plan?.question === 'string' && /[\u4e00-\u9fff]/.test(plan.question);
  const invalid = message => ({ isError: true, content: [text(message)] });
  if (Object.keys(extra).length || !object(plan))
    return invalid(zh ? '仅接受内联的 plan 对象。' : 'Supply only an inline plan object.');
  let result;
  try {
    if (Buffer.byteLength(JSON.stringify(plan)) > 65536)
      return invalid(zh ? '计划不得超过 65,536 个 UTF-8 字节。' : 'Limit the plan to 65,536 UTF-8 bytes.');
    result = explore(plan);
  } catch {
    return invalid(zh ? '计划无效。请核对版本、各项编号、预测范围、观测记录、撤回事件和目标。' :
      'Invalid plan. Check the version, IDs, predictions, observations, withdrawals and target against the tool schema.');
  }
  return success(JSON.stringify(result, comparisonFields), ({ status, remaining, next, target }) => {
    const action = {
      open: zh ? '建议下一项检验为 ' + next + '。' : 'Suggested next test is ' + next + '.',
      narrowed: zh ? '仅剩的解释仍需独立复核。' : 'Retest the remaining hypothesis independently.',
      conflict: zh ? '请复核测量过程和候选解释。' : 'Review the measurements and candidate hypotheses.',
      indistinguishable: zh ? '请设计能区分剩余解释的独立检验。' : 'Design an independent test with different predictions.',
    }[status];
    let summary = zh ? `${status}。剩余 ${remaining.length} 个假设。${action}` :
      `${status}. ${remaining.length} of ${plan.hypotheses.length} hypotheses remain. ${action}`;
    if (target) summary += zh ? `阈值判断为 ${target.decision}。` : ` Threshold decision is ${target.decision}.`;
    if (target?.next) summary += zh ? `建议用 ${target.next} 复核阈值。` : ` Check the threshold with ${target.next}.`;
    return summary;
  });
}

// One representative formula per forecast. Prediction keys are one-based indices.
// Keep the derived numbers, omit the raw prefix, event values and alias lists.
const discoveryFields = [
  'status', 'next', 'purpose', 'canExpand', 'expanded', 'adapted', 'fitThrough', 'candidates', 'remaining', 'history',
  'dependencies', 'witness', 'confirmed', 'prior', 'ranking', 'refitSources', 'sources',
  'id', 'family', 'formula', 'predictions', 'index', 'source', 'reason', 'used', 'excluded',
  'first', 'alternative', 'guaranteed', 'possible', ...Array.from({ length: 21 }, (_, i) => String(i + 4)),
];
function discoverRules({ plan, ...extra }) {
  if (Object.keys(extra).length || !object(plan))
    return { isError: true, content: [text('Supply only an inline discovery plan object.')] };
  let result;
  try {
    result = discover(plan);
  } catch {
    return { isError: true, content: [text('Invalid discovery plan. Check the prefix, horizon, event order, source IDs and exact integer values.')] };
  }
  return success(JSON.stringify(result, discoveryFields), ({ status, remaining, next, purpose, canExpand }) => {
    const action = next !== null ? `Check term ${next} to ${purpose === 'distinguish' ? 'distinguish rules' : 'retest the forecast'}.` :
      canExpand ? 'Review the evidence before expanding the search.' : 'Review the evidence and search limits.';
    const count = remaining.length === 1 ? 'One forecast remains.' : `${remaining.length} forecasts remain.`;
    return `${status}. ${count} ${action} A finite prefix allows other continuations.`;
  });
}

function checkVariables({ plan, ...extra }) {
  if (Object.keys(extra).length || !object(plan))
    return { isError: true, content: [text('Supply only an inline variable audit plan object.')] };
  let result;
  try {
    result = auditVariables(plan);
  } catch {
    return { isError: true, content: [text('Invalid variable audit plan. Check integer bounds, input widths, field IDs and the alignment of records, field values and holdout rows.')] };
  }
  return success(JSON.stringify(result), ({ status, witness, solutions }) => {
    if (!witness) {
      const [original] = solutions;
      const action = {
        pending: 'No comparable held-out pairs. Collect fresh rows with repeated inputs.',
        refuted: 'Held-out evidence refuted the original input set. Check measurements or collect more fields.',
        survived: 'The original input set survived retesting. Consistency cannot establish causation.',
      }[original.retest];
      return `${status} on the original records. ${action}`;
    }
    const summary = `${status}. Rows ${witness[0]} and ${witness[1]} have the same inputs but different outputs. `;
    if (!solutions.length) return summary + 'No supplied field set resolves all conflicts. Check measurements or collect more fields.';
    const count = state => solutions.filter(s => s.retest === state).length;
    return summary + `Field sets on retest (${count('refuted')} refuted, ${count('survived')} survived, ` +
      `${count('pending')} pending). Consistency cannot establish causation.`;
  });
}

function planMeasurement({ plan, ...extra }) {
  if (Object.keys(extra).length || !object(plan))
    return { isError: true, content: [text('Supply only an inline measurement plan object.')] };
  let result;
  try {
    result = replayMeasurement(plan);
  } catch {
    return { isError: true, content: [text('Invalid measurement plan. Check alphabet, traces or counts, integer readings, test order and optional challenge. Revision, expansion and structure require two symbols, ordered records and any challenge completed.')] };
  }
  return success(JSON.stringify(result), ({ phase, status, count, next, challenge, rule, retests, terms, focus, boundary, runRival, contrast, model, memory, missing }) => {
    if (phase === 'structure') {
      const finding = missing.length ? 'Calibration missing for ' + missing.join(', ') + '.' :
        model ? labelStructure(model) + ' with ' + retests + ' fresh matches.' : count + ' models fit.';
      const proposal = next ? ' Next input ' + next.trace + ' (' + next.purpose + ').' +
        (next.predictions.length ? ' Forecasts include ' + next.predictions.slice(0,8).map(p=>p.value).join(', ') + '.' : '') :
        ' Review evidence and search limits.';
      const witness = memory ? ' Appending ' + memory.suffix + ' to ' + memory.prefixes.join(' / ') +
        ' changes the totals by ' + memory.deltas.join(' / ') + '.' : '';
      return status + '. ' + finding + proposal + witness + ' Limited search. Earlier results are historical. No test ran here.';
    }
    if (phase === 'contrast') {
      const { trace, windows, rival, kind } = contrast;
      return `${status} on ${trace}. Windows predicted ${windows.prediction} (${windows.status}). ` +
        `${kind} predicted ${rival.prediction} (${rival.status}). The prior result is historical. No test ran here.`;
    }
    if (phase === 'expansion') {
      const action = next ? ` Next input ${next.trace} (${next.purpose}), forecast ${next.prediction}.` :
        ' Review the measurement record and the limits on fresh tests.';
      const outside = boundary ? ` On ${boundary.pattern} an omitted term changes ${boundary.prediction} to ${boundary.rival}.` : '';
      const rival = runRival ? ` Repeating increments predict ${runRival.runs} on ${runRival.trace} against ${runRival.windows}.` : '';
      const check = status === 'survived' ? ' To compare, supply contrast for ' +
        (runRival ? runRival.trace+' or ' : '') + boundary.pattern + '.' : '';
      const mismatch = focus ? ` Unresolved input ${focus}.` : '';
      return `${status}. Derived terms: ${terms.length}. Fresh matches: ${retests}.` +
        mismatch + action + outside + rival + check + ' Earlier results are historical. No test ran here.';
    }
    if (phase === 'revision') {
      const finding = rule ? `One fit ${rule} with ${retests} fresh ${retests===1?'match':'matches'}.` : `${count} fits in this search.`;
      const suggestion = next ? ` Next input ${next.trace} (${next.purpose}). Forecasts include ` +
        next.predictions.map(p => p.value).join(', ') + '.' : ' Review the data and search limits.';
      const outside = next?.boundary ? ` An outside rival ${next.boundary.rival} predicts ${next.boundary.prediction}.` : '';
      return `${status}. ${finding}${suggestion}${outside} Earlier results are historical. No test ran here.`;
    }
    if (challenge) {
      const finding = {
        'challenge-pending': 'The matched test is unfinished.',
        'rule-refuted': 'A trusted reading contradicts the rule. This does not establish a split.',
        'family-refuted': 'The two trusted readings differ despite identical symbol and adjacent-pair counts. Review the measurement method.',
        'inconclusive': 'The comparison needs two trusted readings. Check the controls.',
        'challenge-matched': 'Both readings match. Other blind spots may remain.',
      }[status];
      const action = challenge.nextTrace ?
        ` Test ${challenge.nextTrace} separately. The original prediction for both traces was ${challenge.prediction}.` : '';
      return `${status}. ${finding}${action} The prior report is historical.`;
    }
    if (status === 'need-traces') return status + '. Obtain ordered traces before testing order-sensitive rules.';
    if (status === 'same-trace-conflict') return status + '. Check for measurement error or missing information beyond the trace.';
    if (status === 'out-of-family') return status + '. Review the measurements and the limits of the rule family.';
    const summary = count === 1 ? 'One rule fits with the fewest terms. Add "challenge": [] for a matched test.' :
      `${count} rules fit with the fewest terms.`;
    if (!next) return `${status}. ${summary} Review the evidence and search limits.`;
    const purpose = next.purpose === 'distinguish' ? 'distinguish the rules' : 'retest the leading rule';
    const predictions = next.predictions.map(p => p.value).join(', ');
    return `${status}. ${summary} Test ${next.trace} to ${purpose}. Forecasts include ${predictions}. This call ran no test.`;
  });
}

function dispatch(message) {
  if (!object(message) || message.jsonrpc !== '2.0')
    return error(undefined, -32600, 'Invalid request');
  const { id, method, params = {} } = message;
  if (id !== undefined && typeof id !== 'string' && !Number.isSafeInteger(id))
    return error(undefined, -32600, 'Invalid request ID');
  if (method !== undefined && ('result' in message || 'error' in message))
    return error(id, -32600, 'Invalid request');
  if (typeof method !== 'string') {
    // Never respond to responses.
    if (method === undefined && (object(message.result) || object(message.error))) return;
    return error(id, -32600, 'Invalid request');
  }
  if (id === undefined) {
    if (method === 'notifications/initialized' && version && object(params)) ready = true;
    return;
  }
  const ok = result => ({ jsonrpc: '2.0', id, result });
  const invalid = message => error(id, -32602, message);
  if (!object(params)) return invalid('Expected a params object');
  if (method === 'ping') return ok({});
  if (method === 'initialize') {
    if (version) return error(id, -32600, 'Already initialized');
    const { protocolVersion, clientInfo, capabilities } = params;
    if (typeof protocolVersion !== 'string' || !object(capabilities) ||
        typeof clientInfo?.name !== 'string' || typeof clientInfo?.version !== 'string')
      return invalid('Expected protocolVersion, capabilities and clientInfo');
    version = versions.includes(protocolVersion) ? protocolVersion : versions[0];
    return ok({ protocolVersion: version, serverInfo, capabilities: { tools: {} } });
  }
  if (!ready) return error(id, -32002, 'Initialize the session first');
  if (method === 'tools/list') {
    if (params.cursor !== undefined) return invalid('Invalid cursor');
    return ok({ tools: Array.from(tools.values(), ({ schema }) =>
      version === '2024-11-05' ? schema : { ...schema, annotations }) });
  }
  if (method !== 'tools/call') return error(id, -32601, 'Method not found');
  const tool = tools.get(params.name);
  if (!tool) return invalid('Unknown tool');
  if (params.task !== undefined) return invalid('Tasks are unavailable');
  if (params.arguments !== undefined && !object(params.arguments)) return invalid('Invalid arguments');
  try {
    return ok(tool.run(params.arguments ?? {}));
  } catch {
    return error(id, -32603, tool.failure);
  }
}

const decoder = new TextDecoder('utf-8', { fatal: true });
function handle(line) {
  let message;
  try {
    message = JSON.parse(decoder.decode(line));
  } catch {
    return error(undefined, -32700, 'Parse error');
  }
  if (!Array.isArray(message)) return dispatch(message);
  // Only the March 2025 protocol requires receiving JSON-RPC batches.
  if (version !== '2025-03-26' || !message.length || message.length > 100)
    return error(undefined, -32600, 'Invalid batch');
  const responses = message.map(dispatch).filter(Boolean);
  if (responses.length) return responses;
}

// Text fields may contain escaped Unicode. Discard oversized frames through
// the next newline without buffering the remainder or losing the next request.
const frame = Buffer.alloc(1024 * 1024);
let size = 0;
async function reply() {
  const response = size > frame.length ? error(undefined, -32600, 'Frame too large')
    : handle(frame.subarray(0, size));
  size = 0;
  if (response && !process.stdout.write(JSON.stringify(response) + '\n'))
    await once(process.stdout, 'drain');
}

for await (const chunk of process.stdin) {
  let start = 0;
  while (start < chunk.length) {
    const nl = chunk.indexOf(10, start);
    const end = nl < 0 ? chunk.length : nl;
    if (size + end - start <= frame.length) chunk.copy(frame, size, start, end);
    size += end - start;
    if (nl < 0) break;
    await reply();
    start = nl + 1;
  }
}
if (size) await reply();
