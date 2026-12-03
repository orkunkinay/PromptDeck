import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

function git(args, options = {}) {
  return execFileSync('git', args, { timeout: 5000, maxBuffer: 16 * 1024 * 1024, ...options });
}

export function verifyArchiveInputs(revision, archive, selectedPaths) {
  if (!/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(revision) || !selectedPaths.length) {
    throw Error('An exact commit, archive and explicit input paths are required');
  }
  if (git(['rev-parse', '--verify', `${revision}^{commit}`]).toString('ascii').trim() !== revision) {
    throw Error('The revision must name the exact commit object');
  }
  const source = realpathSync(archive);
  const manifest = git(['ls-tree', '-rz', revision, '--', ...selectedPaths]);
  const entries = manifest.toString('utf8').split('\0').filter(Boolean).map(line => {
    const tab = line.indexOf('\t');
    const [mode, type, oid] = line.slice(0, tab).split(' ');
    const name = line.slice(tab + 1);
    if (tab < 0 || !/^100[67][0-7][0-7]$/.test(mode) || type !== 'blob' || !name) {
      throw Error(`Expected a regular Git input: ${name}`);
    }
    return { oid, name };
  });
  if (!entries.length) throw Error('No Git inputs matched the selected paths');

  const batch = git(['cat-file', '--batch'], { input: entries.map(entry => entry.oid).join('\n') + '\n' });
  let offset = 0;
  for (const { oid, name } of entries) {
    const headerEnd = batch.indexOf(10, offset);
    const header = headerEnd > offset && /^(\S+) blob (\d+)$/.exec(batch.toString('ascii', offset, headerEnd));
    if (!header || header[1] !== oid) throw Error(`Git did not return the expected blob: ${name}`);
    const start = headerEnd + 1;
    const size = Number(header[2]);
    const end = start + size;
    if (!Number.isSafeInteger(size) || end >= batch.length || batch[end] !== 10) {
      throw Error(`Invalid Git blob boundary: ${name}`);
    }
    const file = path.resolve(source, name);
    if (!file.startsWith(source + path.sep) || !lstatSync(file).isFile() ||
        !realpathSync(file).startsWith(source + path.sep) ||
        !readFileSync(file).equals(batch.subarray(start, end))) {
      throw Error(`Archive bytes differ from Git: ${name}`);
    }
    offset = end + 1;
  }
  if (offset !== batch.length) throw Error('Unconsumed Git batch output');
  return {
    count: entries.length,
    gitBlobListSha256: createHash('sha256').update(manifest).digest('hex')
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [revision, archive, ...selectedPaths] = process.argv.slice(2);
  console.log(JSON.stringify(verifyArchiveInputs(revision, archive, selectedPaths)));
}
