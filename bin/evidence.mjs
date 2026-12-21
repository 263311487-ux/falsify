// A local, one-to-one list of expected counts, supplied separately from the report.
import { constants, openSync, closeSync, fstatSync, readSync } from 'node:fs';
import { TextDecoder } from 'node:util';

import { byteLimit } from './counts.mjs';
export { byteLimit, matchEvidence } from './counts.mjs';
export const readEvidence = path => readLocalFile(path);

// Never interpret paths found inside a report. Only the CLI operator selects this file.
export function readLocalFile(path, kind = 'evidence') {
  let fd;
  try {
    // A FIFO can block on open before fstat has the chance to reject it.
    fd = openSync(path, constants.O_RDONLY | (constants.O_NONBLOCK || 0));
    const stat = fstatSync(fd);
    if (!stat.isFile()) return { reason: kind + '-unreadable' };
    if (stat.size > byteLimit) return { reason: kind + '-too-large' };
    const data = Buffer.alloc(byteLimit+1);
    let n = 0;
    while (n <= byteLimit) {
      const size = readSync(fd, data, n, data.length-n, null);
      if (!size) break;
      n += size;
    }
    if (n > byteLimit) return { reason: kind + '-too-large' };
    if (kind === 'document') return data.subarray(0,n);
    return new TextDecoder('utf-8', { fatal: true }).decode(data.subarray(0,n));
  } catch {
    return { reason: kind + '-unreadable' };
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
}
