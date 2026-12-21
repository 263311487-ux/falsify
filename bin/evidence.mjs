// A local, one-to-one list of expected counts, supplied separately from the report.
import { constants, openSync, closeSync, fstatSync, readSync } from 'node:fs';
import { TextDecoder } from 'node:util';

export const byteLimit = 65536;
const record = /^([A-Za-z][A-Za-z0-9_-]{0,47})[ \t]+([0-9]{1,30})\/([0-9]{1,30})$/;

// Never interpret paths found inside a report. Only the CLI operator selects this file.
export function readEvidence(path) {
  let fd;
  try {
    // A FIFO can block on open before fstat has the chance to reject it.
    fd = openSync(path, constants.O_RDONLY | (constants.O_NONBLOCK || 0));
    const stat = fstatSync(fd);
    if (!stat.isFile()) return { reason: 'evidence-unreadable' };
    if (stat.size > byteLimit) return { reason: 'evidence-too-large' };
    const data = Buffer.alloc(byteLimit+1);
    let n = 0;
    while (n <= byteLimit) {
      const size = readSync(fd, data, n, data.length-n, null);
      if (!size) break;
      n += size;
    }
    if (n > byteLimit) return { reason: 'evidence-too-large' };
    return new TextDecoder('utf-8', { fatal: true }).decode(data.subarray(0,n));
  } catch {
    return { reason: 'evidence-unreadable' };
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
}

export function matchEvidence(text, rows) {
  if (text === undefined) return rows.some(r => r.id) ? { reason: 'evidence-required' } : {};
  if (typeof text !== 'string') return { reason: text?.reason || 'evidence-unreadable' };
  if (Buffer.byteLength(text) > byteLimit) return { reason: 'evidence-too-large' };
  const counts = new Map();
  for (const [i,line] of text.split(/\r\n?|\n/).entries()) {
    if (!line.trim()) continue;
    const m = record.exec(line.trim());
    if (!m || BigInt(m[3]) === 0n || BigInt(m[2]) > BigInt(m[3]))
      return { reason: 'invalid-evidence', evidenceLine: i+1 };
    const id = m[1];
    if (counts.has(id)) return { reason: 'duplicate-evidence', evidenceLine: i+1, id };
    counts.set(id, { expected: BigInt(m[2]) + '/' + BigInt(m[3]), evidenceLine: i+1 });
    if (counts.size > 100) return { reason: 'too-many-assertions' };
  }
  if (!counts.size) return { reason: 'empty-evidence' };
  const used = new Set();
  for (const { id, line } of rows) {
    if (!id) return { reason: 'missing-id', line };
    if (used.has(id)) return { reason: 'duplicate-id', line, id };
    if (!counts.has(id)) return { reason: 'unknown-id', line, id };
    used.add(id);
  }
  for (const [id,entry] of counts) {
    if (!used.has(id)) return { reason: 'unused-id', evidenceLine: entry.evidenceLine, id };
  }
  return { counts };
}
