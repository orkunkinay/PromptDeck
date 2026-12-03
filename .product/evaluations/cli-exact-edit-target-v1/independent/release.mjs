import fs from 'node:fs/promises';
import path from 'node:path';
import { createReadStream } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
export const sha = bytes => createHash('sha256').update(bytes).digest('hex');
export const observerFiles = [
  '.product/evaluations/cli-exact-edit-target-v1/independent/run.mjs',
  '.product/evaluations/cli-exact-edit-target-v1/independent/release.mjs',
  '.product/evaluations/cli-exact-edit-target-v1/independent/gates.mjs',
  '.product/evaluations/cli-exact-edit-target-v1/independent/assess.mjs',
  '.product/evaluations/cli-exact-edit-target-v1/independent/supervise.py',
  '.product/evaluations/cli-exact-edit-target-v1/independent/editor.cjs',
  '.product/evaluations/cli-exact-edit-target-v1/independent/protocol.json',
  '.product/evaluations/cli-exact-edit-target-v1/independent/fixture.json',
  '.product/evaluations/cli-exact-edit-target-v1/independent/README.md',
  '.product/evaluations/cli-exact-edit-target-v1/candidate-verification.json',
  '.product/evaluations/cli-exact-edit-target-v1/fixed/protocol.json',
  '.product/evaluations/cli-edit-complete-target-discovery-v1/gates.mjs',
  '.product/evaluations/cli-remove-target-scope-v1/fixture.json'
];
export async function released(filename) {
  const r = JSON.parse(await fs.readFile(filename));
  if (r.runtimeAuthorized !== true || !/^[a-f0-9]{40}$/.test(r.freezeRevision ?? '') ||
    !/^[a-f0-9]{40}$/.test(r.revision ?? '') || !/^[a-f0-9]{64}$/.test(r.nodeSha256 ?? '')) throw Error('Explicit exact CLI/Node/method release required');
  for (const revision of [r.revision, r.freezeRevision]) {
    if (execFileSync('git', ['rev-parse', '--verify', revision + '^{commit}'], { encoding: 'utf8', timeout: 3000 }).trim() !== revision) throw Error('Exact Git object mismatch');
  }
  const candidate = JSON.parse(await fs.readFile(new URL('../candidate-verification.json', import.meta.url)));
  const fixed = JSON.parse(await fs.readFile(new URL('../fixed/protocol.json', import.meta.url)));
  const source = await fs.realpath(r.source), bundle = path.resolve(source, r.bundlePath);
  if (candidate.verified !== true || candidate.baseRevision !== fixed.baselineRevision || candidate.revision !== r.revision ||
    await fs.realpath(candidate.source) !== source || r.bundlePath !== 'bin/promptdeck.mjs' || candidate.cliSha256 !== r.bundleSha256 ||
    candidate.nodeSha256 !== r.nodeSha256) throw Error('Exact verified independent candidate required');
  execFileSync('git', ['merge-base', '--is-ancestor', candidate.baseRevision, candidate.revision], { timeout: 3000 });
  if (!bundle.startsWith(source + path.sep) || sha(await fs.readFile(bundle)) !== r.bundleSha256) throw Error('Actual packaged CLI mismatch');
  const nodeDigest = createHash('sha256');
  for await (const chunk of createReadStream(process.execPath)) nodeDigest.update(chunk);
  if (nodeDigest.digest('hex') !== r.nodeSha256) throw Error('Actual Node executable mismatch');
  for (const relative of ['src/cli/run.ts', 'src/cli/args.ts', 'src/core/library.ts', 'src/core/fileStore.ts',
    'src/core/resolve.ts', 'src/core/promptDocument.ts', 'src/shared/versioning/versionService.ts', 'src/shared/seedPrompts.ts']) {
    const bytes = await fs.readFile(path.join(source, relative));
    if (!/^[a-f0-9]{64}$/.test(r.sourceHashes?.[relative] ?? '') || sha(bytes) !== r.sourceHashes[relative] ||
      !bytes.equals(execFileSync('git', ['show', r.revision + ':' + relative], { timeout: 3000, maxBuffer: 1048576 }))) throw Error('Exact source/Git mismatch: ' + relative);
  }
  for (const relative of observerFiles) {
    const actual = sha(await fs.readFile(relative));
    if (actual !== r.observerHashes?.[relative] || actual !== sha(execFileSync('git', ['show', r.freezeRevision + ':' + relative],
      { timeout: 3000, maxBuffer: 2097152 }))) throw Error('Exact frozen method mismatch: ' + relative);
  }
  const protocol = JSON.parse(await fs.readFile(new URL('./protocol.json', import.meta.url)));
  if (JSON.stringify(r.limits) !== JSON.stringify(protocol.limits)) throw Error('Frozen limits mismatch');
  return { ...r, source, bundle, nodeExecutable: process.execPath, nodeVersion: process.version };
}
