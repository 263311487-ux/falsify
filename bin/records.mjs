// One physical row per sample. Trimming is the same for labels, IDs and cells.
// Keep the original line numbers, never the sample identifiers, in results.
function recordCells(line, delimiter) {
  const cells = [];
  let start = 0, quoted = false;
  for (let i = 0; i <= line.length; i++) {
    if (line[i] === '"') quoted = !quoted;
    if (quoted || (i < line.length && line[i] !== delimiter)) continue;
    if (cells.length === 64) return;
    const raw = line.slice(start,i).trim();
    if (!raw.includes('"')) cells.push(raw);
    else {
      if (!/^"(?:[^"]|"")*"$/.test(raw)) return;
      cells.push(raw.slice(1,-1).replace(/""/g,'"').trim());
    }
    start = i+1;
  }
  if (!quoted) return cells;
}

export const blankRecord = line => !line.includes('\t') && !line.trim();

function recordHeader(lines) {
  const index = lines.findIndex(line => !blankRecord(line));
  if (index < 0) return { reason: 'empty-evidence' };
  const line = lines[index];
  const evidenceLine = index+1;
  const invalid = { reason: 'records-header', evidenceLine };
  // Never guess which of two possible splits the operator meant.
  let quoted = false, delimiter;
  for (const c of line) {
    if (c === '"') quoted = !quoted;
    if (quoted || (c !== ',' && c !== '\t')) continue;
    if (delimiter && delimiter !== c) return invalid;
    delimiter = c;
  }
  if (!delimiter) return invalid;
  const headers = recordCells(line, delimiter);
  if (!headers || headers.some(h => !h || h.length > 128) || new Set(headers).size !== headers.length)
    return invalid;
  return { headers, delimiter, evidenceLine };
}

export function recordHeaders(text) {
  return recordHeader(text.split(/\r\n?|\n/)).headers ?? [];
}

export function recordMapping(options) {
  if (!options || typeof options !== 'object' || Array.isArray(options)) return;
  const fields = {};
  for (const [key,value] of Object.entries(options)) {
    if (!['id','outcome','group','yes','no'].includes(key) || typeof value !== 'string' ||
        !value.trim() || value.trim().length > 128 || /[\r\n]/.test(value)) return;
    fields[key] = value.trim();
  }
  const { id, outcome, group, yes = '1', no = '0' } = fields;
  if (!id || !outcome || new Set([id,outcome,group]).size !== 3 ||
      !!fields.yes !== !!fields.no || yes === no) return;
  return { id, outcome, group, yes, no };
}

export function parseRecords(text, options, rows, poolName, metricName) {
  const lines = text.split(/\r\n?|\n/);
  const header = recordHeader(lines);
  if (header.reason) return header;
  const mapping = recordMapping(options);
  if (!mapping) return { reason: 'records-mapping' };
  const { headers, delimiter } = header;
  const { id, outcome, group, yes, no } = mapping;
  const key = headers.indexOf(id), flag = headers.indexOf(outcome), by = headers.indexOf(group);
  if (key < 0 || flag < 0 || (group && by < 0))
    return { reason: 'records-column', evidenceLine: header.evidenceLine };
  if (!group && (poolName !== undefined || rows.length !== 1 || !rows[0].id))
    return { reason: 'records-single' };

  const counts = new Map(), seen = new Map();
  for (let i = header.evidenceLine; i < lines.length; i++) {
    if (blankRecord(lines[i])) continue;
    const evidenceLine = i+1;
    const cells = recordCells(lines[i],delimiter);
    if (!cells || cells.length !== headers.length) return { reason: 'records-row', evidenceLine };
    if (headers.every((h,j) => cells[j] === h)) return { reason: 'records-repeated-header', evidenceLine };
    const sample = cells[key], value = cells[flag], name = group ? cells[by] : rows[0].id;
    if (!sample) return { reason: 'records-id', evidenceLine };
    if (seen.has(sample)) return { reason: 'records-duplicate', evidenceLine, firstLine: seen.get(sample) };
    if (seen.size === 2000) return { reason: 'records-limit', evidenceLine };
    seen.set(sample,evidenceLine);
    if (value !== yes && value !== no) return { reason: 'records-outcome', evidenceLine };
    if (!metricName.test(name)) return { reason: 'records-group', evidenceLine };
    if (!counts.has(name)) {
      if (counts.size === 100) return { reason: 'pool-limit', evidenceLine };
      counts.set(name, { records: { lines: [], positiveLines: [] } });
    }
    const { records } = counts.get(name);
    records.lines.push(evidenceLine);
    if (value === yes) records.positiveLines.push(evidenceLine);
  }
  if (!counts.size) return { reason: 'empty-evidence' };
  for (const entry of counts.values())
    entry.expected = entry.records.positiveLines.length + '/' + entry.records.lines.length;
  return { counts };
}
