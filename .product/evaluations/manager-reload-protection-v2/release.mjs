import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { verifyRelease, sha } from '../popup-library-readiness-discovery-v1/preflight.mjs';

export const requiredObservers = [
  ".product/evaluations/manager-reload-protection-v2/run.mjs",
  ".product/evaluations/manager-reload-protection-v2/reload.mjs",
  ".product/evaluations/manager-reload-protection-v2/boundary-gates.mjs",
  ".product/evaluations/manager-reload-protection-v2/boundary-gates.test.mjs",
  ".product/evaluations/manager-reload-protection-v2/gates.mjs",
  ".product/evaluations/manager-reload-protection-v2/release.mjs",
  ".product/evaluations/manager-reload-protection-v2/assess.mjs",
  ".product/evaluations/manager-reload-protection-v2/protocol.json",
  ".product/evaluations/manager-reload-protection-v2/README.md",
  ".product/evaluations/manager-reload-protection-v2/navigation-calibration.md",
  ".product/evaluations/manager-reload-protection-v1/gates.mjs",
  ".product/evaluations/manager-reload-protection-v1/first/raw.json",
  ".product/evaluations/manager-reload-protection-v1/first/assessment.json",
  ".product/evaluations/manager-reload-protection-v1/first/containment.json",
  ".product/evaluations/manager-dirty-reload-v1/probe.mjs",
  ".product/evaluations/manager-dirty-reload-v1/gates.mjs",
  ".product/evaluations/manager-dirty-reload-v1/fixtures.json",
  ".product/evaluations/manager-dirty-reload-v1/first/raw.json",
  ".product/evaluations/manager-dirty-reload-v1/first/assessment.json",
  ".product/evaluations/manager-dirty-reload-v1/first/containment.json",
  ".product/evaluations/large-library-selection-preflight-v1/probe.mjs",
  ".product/evaluations/manager-fixture-preflight-v1/fixtures.mjs",
  ".product/evaluations/dirty-saved-new-discovery-v1/helpers.mjs",
  ".product/evaluations/popup-library-readiness-discovery-v1/preflight.mjs",
  ".product/evaluations/popup-library-readiness-discovery-v1/fixture-identity.mjs",
  ".product/evaluations/popup-library-readiness-discovery-v1/launch-budget.mjs",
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
  const verificationPath = '.product/evaluations/manager-reload-protection-v1/candidate-verification.json';
  if (path.resolve(supplied.candidateVerificationPath ?? '') !== path.resolve(verificationPath)) throw Error('Exact committed candidate verification required');
  const verificationBytes = await fs.readFile(verificationPath);
  if (sha(verificationBytes) !== supplied.candidateVerificationSha256 || sha(execFileSync('git', ['show', `${supplied.freezeRevision}:${verificationPath}`], { timeout: 5000 })) !== supplied.candidateVerificationSha256) throw Error('Candidate verification not frozen');
  const verification = JSON.parse(verificationBytes);
  if (verification.verified !== true || verification.baseRevision !== protocol.baselineSourcePin.revision) throw Error('Verified candidate on accepted baseline required');
  for (const field of ['revision','optionsSha256','popupSha256','backgroundSha256','manifestSha256','optionsHtmlSha256','popupHtmlSha256','executableSha256']) {
    if (supplied[field] !== verification[field]) throw Error('Candidate verified release mismatch: ' + field);
  }
  if (await fs.realpath(supplied.source) !== await fs.realpath(verification.source)) throw Error('Exact verified candidate archive required');
  execFileSync('git', ['merge-base', '--is-ancestor', verification.baseRevision, verification.revision], { timeout: 5000 });
  for (const relative of ['src/options/main.tsx','src/options/PromptEditor.tsx']) {
    const git = execFileSync('git', ['show', `${verification.revision}:${relative}`], { timeout: 5000 });
    if (!git.equals(await fs.readFile(path.join(verification.source, relative)))) throw Error('Candidate archive/Git source mismatch: ' + relative);
  }
  for (const [relative, digest] of Object.entries({ ...protocol.baselineReceipts, ...protocol.preservedV1Receipts })) if (sha(await fs.readFile(relative)) !== digest) throw Error('Retained O101 baseline changed: ' + relative);
  const release = await verifyRelease(supplied);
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
  if (JSON.stringify(actualPaths) !== JSON.stringify(Object.keys(verification.packageHashes).sort())) throw Error('Exact full package file set required');
  for (const relative of actualPaths) if (sha(await fs.readFile(path.join(release.dist, relative))) !== verification.packageHashes[relative]) throw Error('Full accepted package mismatch: ' + relative);
  if (JSON.stringify(supplied.limits) !== JSON.stringify(protocol.limits)) throw Error('Frozen limits required');
  for (const relative of requiredObservers) {
    if (!/^[a-f0-9]{64}$/.test(supplied.observerHashes?.[relative] ?? '') ||
      sha(await fs.readFile(relative)) !== supplied.observerHashes[relative]) throw Error('Frozen observer mismatch: ' + relative);
    const frozen = execFileSync('git', ['show', `${supplied.freezeRevision}:${relative}`], { maxBuffer: 4 * 1024 * 1024, timeout: 5000 });
    if (sha(frozen) !== supplied.observerHashes[relative]) throw Error('Observer not committed in named freeze: ' + relative);
  }
  if (supplied.supervisor?.runner !== path.resolve('.product/evaluations/manager-reload-protection-v2/run.mjs') ||
      supplied.supervisor?.runnerSha256 !== supplied.observerHashes[requiredObservers[0]] ||
      supplied.supervisor?.sha256 !== supplied.observerHashes['.product/evaluations/v1/run-owned-chromium.py']) throw Error('Exact shared external supervisor required');
  return { ...release, backgroundSha256: supplied.backgroundSha256 };
}
