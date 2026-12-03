import fs from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
export const sha = bytes => createHash('sha256').update(bytes).digest('hex');
export const observerFiles = [
  '.product/evaluations/cli-edit-complete-target-discovery-v1/run.mjs',
  '.product/evaluations/cli-edit-complete-target-discovery-v1/release.mjs',
  '.product/evaluations/cli-edit-complete-target-discovery-v1/gates.mjs',
  '.product/evaluations/cli-edit-complete-target-discovery-v1/assess.mjs',
  '.product/evaluations/cli-edit-complete-target-discovery-v1/protocol.json',
  '.product/evaluations/cli-edit-complete-target-discovery-v1/README.md',
  '.product/evaluations/cli-remove-target-scope-v1/fixture.json',
  '.product/evaluations/manager-reload-protection-v2/integrated-verification.json'
];
export async function released(file) {
  const release = JSON.parse(await fs.readFile(file));
  const protocol = JSON.parse(await fs.readFile(new URL('./protocol.json', import.meta.url)));
  if (release.runtimeAuthorized !== true || !/^[0-9a-f]{40}$/.test(release.freezeRevision ?? '') || !/^[0-9a-f]{64}$/.test(release.nodeSha256 ?? '')) throw Error('Named freeze and exact authorized CLI/Node release required');
  for (const field of ['source','revision','bundleSha256']) if (release[field] !== protocol[field]) throw Error('Exact integrated O102 pin required: ' + field);
  for (const revision of [release.revision, release.freezeRevision]) if (execFileSync('git',['rev-parse','--verify',revision+'^{commit}'],{encoding:'utf8',timeout:3000}).trim() !== revision) throw Error('Exact Git object mismatch');
  const source = await fs.realpath(release.source), bundle = path.join(source, protocol.bundle);
  if (sha(await fs.readFile(bundle)) !== protocol.bundleSha256) throw Error('Canonical packaged CLI mismatch');
  const executable = createHash('sha256'); for await (const chunk of createReadStream(process.execPath)) executable.update(chunk);
  if (executable.digest('hex') !== release.nodeSha256) throw Error('Exact Node executable mismatch');
  for (const [relative,digest] of Object.entries(protocol.sourceHashes)) {
    const bytes = await fs.readFile(path.join(source, relative));
    if (sha(bytes) !== digest || !bytes.equals(execFileSync('git',['show',`${release.revision}:${relative}`],{timeout:3000,maxBuffer:1048576}))) throw Error('Actual source/Git mismatch: ' + relative);
  }
  for (const relative of observerFiles) {
    const actual = sha(await fs.readFile(relative));
    if (actual !== release.observerHashes?.[relative] || actual !== sha(execFileSync('git',['show',`${release.freezeRevision}:${relative}`],{timeout:3000,maxBuffer:1048576}))) throw Error('Observer not exact committed freeze: ' + relative);
  }
  if (sha(await fs.readFile(new URL(protocol.fixturePath, import.meta.url))) !== protocol.fixtureSha256 || sha(await fs.readFile(new URL(protocol.integrationPath, import.meta.url))) !== protocol.integrationSha256) throw Error('Immutable fixture/integration receipt mismatch');
  return { ...release, source, bundle, nodeExecutable: process.execPath, nodeVersion: process.version };
}
