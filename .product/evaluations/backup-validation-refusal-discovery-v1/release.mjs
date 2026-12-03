import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { verifyRelease, sha } from '../popup-library-readiness-discovery-v1/preflight.mjs';

export const requiredObservers = [
  '.product/evaluations/backup-validation-refusal-discovery-v1/run.mjs',
  '.product/evaluations/backup-validation-refusal-discovery-v1/preflight.mjs',
  '.product/evaluations/backup-validation-refusal-discovery-v1/release.mjs',
  '.product/evaluations/backup-validation-refusal-discovery-v1/gates.mjs',
  '.product/evaluations/backup-validation-refusal-discovery-v1/gates.test.mjs',
  '.product/evaluations/backup-validation-refusal-discovery-v1/fixtures.json',
  '.product/evaluations/backup-validation-refusal-discovery-v1/protocol.json',
  '.product/evaluations/backup-validation-refusal-discovery-v1/new-invalid-note.json',
  '.product/evaluations/backup-validation-refusal-discovery-v1/mixed-invalid-note.json',
  '.product/evaluations/backup-validation-refusal-discovery-v1/earlier-recovery.json',
  '.product/evaluations/popup-library-readiness-discovery-v1/preflight.mjs',
  '.product/evaluations/popup-library-readiness-discovery-v1/native-observer.mjs',
  '.product/evaluations/popup-library-readiness-discovery-v1/fixture-identity.mjs',
  '.product/evaluations/popup-library-readiness-discovery-v1/launch-budget.mjs',
  '.product/evaluations/dirty-saved-new-discovery-v1/helpers.mjs'
];
export async function released(pathname, kind) {
  const supplied = JSON.parse(await fs.readFile(pathname));
  if (supplied[kind === 'browser' ? 'runtimeAuthorized' : 'offlineAuthorized'] !== true ||
    !/^[a-f0-9]{40}$/.test(supplied.freezeRevision ?? '') ||
    !/^[a-f0-9]{40}$/.test(supplied.acceptedProductDecisionRevision ?? '')) {
    throw Error('Separate named freeze, accepted product decision and explicit release required');
  }
  for (const revision of [supplied.freezeRevision, supplied.acceptedProductDecisionRevision]) {
    const actual = execFileSync('git', ['rev-parse', '--verify', revision + '^{commit}'], { encoding: 'utf8', timeout: 5000 }).trim();
    if (actual !== revision) throw Error('Named freeze/decision Git object mismatch');
  }
  const protocol = JSON.parse(await fs.readFile(new URL('./protocol.json', import.meta.url)));
  for (const field of ['revision', 'optionsSha256', 'popupSha256', 'backgroundSha256', 'manifestSha256']) {
    if (supplied[field] !== protocol.sourcePin[field]) throw Error('Pinned accepted O96 product mismatch: ' + field);
  }
  if (await fs.realpath(supplied.source) !== await fs.realpath(protocol.sourcePin.source)) throw Error('Exact accepted source archive required');
  const release = await verifyRelease(supplied);
  if (sha(await fs.readFile(path.join(release.dist, 'manifest.json'))) !== supplied.manifestSha256) throw Error('Exact accepted manifest mismatch');
  if (!/^[a-f0-9]{64}$/.test(supplied.backgroundSha256 ?? '') ||
    sha(await fs.readFile(path.join(release.dist, 'background/index.js'))) !== supplied.backgroundSha256) {
    throw Error('Exact accepted packaged background required');
  }
  for (const relative of requiredObservers) {
    if (!/^[a-f0-9]{64}$/.test(supplied.observerHashes?.[relative] ?? '') ||
      sha(await fs.readFile(relative)) !== supplied.observerHashes[relative]) throw Error('Frozen observer mismatch: ' + relative);
    const frozen = execFileSync('git', ['show', `${supplied.freezeRevision}:${relative}`], { maxBuffer: 4 * 1024 * 1024, timeout: 5000 });
    if (sha(frozen) !== supplied.observerHashes[relative]) throw Error('Observer not committed in named freeze: ' + relative);
  }
  return { ...release, backgroundSha256: supplied.backgroundSha256 };
}
