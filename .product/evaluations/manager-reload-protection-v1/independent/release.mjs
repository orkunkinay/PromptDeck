import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { verifyRelease, sha } from '../../popup-library-readiness-discovery-v1/preflight.mjs';

export const requiredObservers = [
  ".product/evaluations/manager-reload-protection-v1/independent/run.mjs",
  ".product/evaluations/manager-reload-protection-v1/independent/actions.mjs",
  ".product/evaluations/manager-reload-protection-v1/independent/probe.mjs",
  ".product/evaluations/manager-reload-protection-v1/independent/reload.mjs",
  ".product/evaluations/manager-reload-protection-v1/independent/gates.mjs",
  ".product/evaluations/manager-reload-protection-v1/independent/release.mjs",
  ".product/evaluations/manager-reload-protection-v1/independent/protocol.json",
  ".product/evaluations/manager-reload-protection-v1/independent/fixtures.json",
  ".product/evaluations/manager-reload-protection-v1/independent/README.md",
  ".product/evaluations/manager-reload-protection-v1/candidate-verification.json",
  ".product/evaluations/manager-reload-protection-v1/protocol.json",
  ".product/evaluations/manager-dirty-reload-v1/release.json",
  ".product/evaluations/manager-dirty-reload-v1/probe.mjs",
  ".product/evaluations/manager-dirty-reload-v1/gates.mjs",
  ".product/evaluations/large-library-selection-preflight-v1/probe.mjs",
  ".product/evaluations/manager-fixture-preflight-v1/fixtures.mjs",
  ".product/evaluations/dirty-saved-new-discovery-v1/helpers.mjs",
  ".product/evaluations/popup-library-readiness-discovery-v1/preflight.mjs",
  ".product/evaluations/popup-library-readiness-discovery-v1/native-observer.mjs",
  ".product/evaluations/popup-library-readiness-discovery-v1/fixture-identity.mjs",
  ".product/evaluations/popup-library-readiness-discovery-v1/launch-budget.mjs",
  ".product/evaluations/manager-reload-protection-v2/reload.mjs",
  ".product/evaluations/manager-reload-protection-v2/boundary-gates.mjs",
  ".product/evaluations/v1/run-owned-chromium.py"
];
export async function released(pathname) {
  const supplied = JSON.parse(await fs.readFile(pathname));
  if (supplied.runtimeAuthorized !== true ||
    !/^[a-f0-9]{40}$/.test(supplied.freezeRevision ?? '') ||
    !/^[a-f0-9]{40}$/.test(supplied.acceptedProductDecisionRevision ?? '')) {
    throw Error('Separate named freeze, accepted product decision and explicit release required');
  }
  for (const revision of [supplied.freezeRevision, supplied.acceptedProductDecisionRevision]) {
    const actual = execFileSync('git', ['rev-parse', '--verify', revision + '^{commit}'], { encoding: 'utf8', timeout: 5000 }).trim();
    if (actual !== revision) throw Error('Named freeze/decision Git object mismatch');
  }
  const protocol = JSON.parse(await fs.readFile(new URL('./protocol.json', import.meta.url)));
  if (!Object.hasOwn(protocol.partitions, supplied.partition)) throw Error('Exact quiet or dirty partition release required');
  if (!['baseline', 'candidate'].includes(supplied.arm)) throw Error('Exact baseline or candidate arm required');
  if (supplied.heldStayBeforeAck === true && supplied.arm !== 'candidate') throw Error('Pre-ack Stay supplement is candidate-only; baseline must preserve registered later warning');
  const accepted = JSON.parse(await fs.readFile(new URL('../../manager-dirty-reload-v1/release.json', import.meta.url)));
  const { baselineSourcePin } = JSON.parse(await fs.readFile(new URL('../protocol.json', import.meta.url)));
  const candidate = JSON.parse(await fs.readFile(new URL('../candidate-verification.json', import.meta.url)));
  if (supplied.acceptedProductDecisionRevision !== accepted.acceptedProductDecisionRevision || baselineSourcePin.revision !== accepted.revision ||
      candidate.verified !== true || candidate.baseRevision !== accepted.revision) throw Error('Accepted baseline and candidate receipt mismatch');
  const bound = supplied.arm === 'candidate' ? candidate : { ...accepted, packageHashes: baselineSourcePin.packageHashes };
  if (supplied.revision !== bound.revision || await fs.realpath(supplied.source) !== await fs.realpath(bound.source) ||
      supplied.executableSha256 !== bound.executableSha256 || JSON.stringify(supplied.packageHashes) !== JSON.stringify(bound.packageHashes)) {
    throw Error('Independent release does not match the recorded arm');
  }
  if (supplied.arm === 'candidate') execFileSync('git', ['merge-base', '--is-ancestor', accepted.revision, bound.revision], { timeout: 5000 });
  const release = await verifyRelease(supplied);
  for (const relative of ['src/options/main.tsx', 'src/options/PromptEditor.tsx', 'src/options/VersionRail.tsx',
    'src/options/Sidebar.tsx', 'src/shared/versioning/versionService.ts', 'src/shared/storage/promptRepository.ts']) {
    const expected = supplied.sourceHashes?.[relative];
    if (!/^[a-f0-9]{64}$/.test(expected ?? '')) throw Error('Exact relevant source hash required: ' + relative);
    const committed = execFileSync('git', ['show', release.revision + ':' + relative], { maxBuffer: 4 * 1024 * 1024, timeout: 5000 });
    if (sha(committed) !== expected || !(await fs.readFile(path.join(release.source, relative))).equals(committed)) throw Error('Relevant Git/archive source mismatch: ' + relative);
  }
  if (sha(await fs.readFile(path.join(release.dist, 'manifest.json'))) !== supplied.manifestSha256) throw Error('Exact accepted manifest mismatch');
  if (!/^[a-f0-9]{64}$/.test(supplied.backgroundSha256 ?? '') ||
    sha(await fs.readFile(path.join(release.dist, 'background/index.js'))) !== supplied.backgroundSha256) {
    throw Error('Exact accepted packaged background required');
  }
  for (const [page, expected] of [[release.optionsPage, supplied.optionsHtmlSha256], [release.popupPage, supplied.popupHtmlSha256]]) {
    const file = path.resolve(release.dist, page.replace(/^\//, ''));
    if (!file.startsWith(release.dist + path.sep) || sha(await fs.readFile(file)) !== expected) throw Error('Exact accepted HTML mismatch: ' + page);
  }
  const files = async directory => {
    const output = [];
    for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
      const pathname = path.join(directory, entry.name);
      if (entry.isDirectory()) output.push(...await files(pathname));
      else if (entry.isFile()) output.push(path.relative(release.dist, pathname));
      else throw Error('Non-regular package entry');
    }
    return output;
  };
  const actualPaths = (await files(release.dist)).sort();
  if (JSON.stringify(actualPaths) !== JSON.stringify(Object.keys(supplied.packageHashes).sort())) throw Error('Exact full package file set required');
  for (const relative of actualPaths) if (sha(await fs.readFile(path.join(release.dist, relative))) !== supplied.packageHashes[relative]) throw Error('Full accepted package mismatch: ' + relative);
  if (JSON.stringify(supplied.limits) !== JSON.stringify(protocol.limits)) throw Error('Frozen limits required');
  for (const relative of requiredObservers) {
    if (!/^[a-f0-9]{64}$/.test(supplied.observerHashes?.[relative] ?? '') ||
      sha(await fs.readFile(relative)) !== supplied.observerHashes[relative]) throw Error('Frozen observer mismatch: ' + relative);
    const frozen = execFileSync('git', ['show', `${supplied.freezeRevision}:${relative}`], { maxBuffer: 4 * 1024 * 1024, timeout: 5000 });
    if (sha(frozen) !== supplied.observerHashes[relative]) throw Error('Observer not committed in named freeze: ' + relative);
  }
  if (supplied.supervisor?.runner !== path.resolve('.product/evaluations/manager-reload-protection-v1/independent/run.mjs') ||
      supplied.supervisor?.runnerSha256 !== supplied.observerHashes[requiredObservers[0]] ||
      supplied.supervisor?.sha256 !== supplied.observerHashes['.product/evaluations/v1/run-owned-chromium.py']) throw Error('Exact shared external supervisor required');
  return { ...release, partition: supplied.partition, backgroundSha256: supplied.backgroundSha256 };
}
