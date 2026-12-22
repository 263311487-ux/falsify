#!/usr/bin/env node
// Local MCP over stdio. Only the scanner and its in-memory arithmetic are loaded.
import { once } from 'node:events';
import { renderScan, scanReport } from './scan.mjs';

const versions = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const serverInfo = { name: 'falsify', version: '0.12.0' };
const tool = {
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
const recordKeys = Object.keys(tool.inputSchema.properties.records.properties);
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
      Object.keys(args).some(k => !Object.prototype.hasOwnProperty.call(tool.inputSchema.properties, k))) {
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
  const json = JSON.stringify(scanResult, fields);
  const report = JSON.parse(json);
  const content = [text(renderScan(report, zh))];
  // Older MCP versions transport the same data in a text block.
  if (version < '2025-06-18') return { isError: false, content: [...content, text(json)] };
  return { isError: false, content, structuredContent: report };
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
    return ok({ tools: [version === '2024-11-05' ? tool : { ...tool, annotations }] });
  }
  if (method !== 'tools/call') return error(id, -32601, 'Method not found');
  if (params.name !== tool.name) return invalid('Unknown tool');
  if (params.task !== undefined) return invalid('Tasks are unavailable');
  if (params.arguments !== undefined && !object(params.arguments)) return invalid('Invalid arguments');
  try {
    return ok(scan(params.arguments ?? {}));
  } catch {
    return error(id, -32603, 'Scan failed');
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
