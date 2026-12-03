import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { verifyRelease, sha } from '../popup-library-readiness-discovery-v1/preflight.mjs';

export const requiredObservers = [".product/evaluations/large-library-selection-preflight-v1/run.mjs", ".product/evaluations/large-library-selection-preflight-v1/release.mjs", ".product/evaluations/large-library-selection-preflight-v1/probe.mjs", ".product/evaluations/large-library-selection-preflight-v1/observers.mjs", ".product/evaluations/large-library-selection-preflight-v1/gates.mjs", ".product/evaluations/large-library-selection-preflight-v1/assess.mjs", ".product/evaluations/large-library-selection-preflight-v1/protocol.json", ".product/evaluations/large-library-selection-preflight-v1/README.md", ".product/evaluations/large-library-selection-preflight-v1/probe.test.mjs", ".product/evaluations/large-library-selection-preflight-v1/source-query-receipt.json", ".product/evaluations/sidebar-rendering-v1/fixtures.mjs", ".product/evaluations/popup-library-readiness-discovery-v1/preflight.mjs", ".product/evaluations/popup-library-readiness-discovery-v1/fixture-identity.mjs", ".product/evaluations/popup-library-readiness-discovery-v1/launch-budget.mjs", ".product/evaluations/dirty-saved-new-discovery-v1/helpers.mjs", ".product/evaluations/v1/run-owned-chromium.py"];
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
  for (const field of ['revision', 'optionsSha256', 'popupSha256', 'backgroundSha256', 'manifestSha256', 'optionsHtmlSha256', 'popupHtmlSha256']) {
    if (supplied[field] !== protocol.sourcePin[field]) throw Error('Pinned accepted O98 product mismatch: ' + field);
  }
  if (await fs.realpath(supplied.source) !== await fs.realpath(protocol.sourcePin.source)) throw Error('Exact accepted source archive required');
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
  if (JSON.stringify(supplied.limits) !== JSON.stringify(protocol.limits)) throw Error('Frozen limits required');
  for (const relative of requiredObservers) {
    if (!/^[a-f0-9]{64}$/.test(supplied.observerHashes?.[relative] ?? '') ||
      sha(await fs.readFile(relative)) !== supplied.observerHashes[relative]) throw Error('Frozen observer mismatch: ' + relative);
    const frozen = execFileSync('git', ['show', `${supplied.freezeRevision}:${relative}`], { maxBuffer: 4 * 1024 * 1024, timeout: 5000 });
    if (sha(frozen) !== supplied.observerHashes[relative]) throw Error('Observer not committed in named freeze: ' + relative);
  }
  if (sha(await fs.readFile(new URL('../sidebar-rendering-v1/fixtures.mjs', import.meta.url))) !== protocol.fixtureSha256) throw Error('Original O79 fixture changed');
  if (supplied.supervisor?.runner !== path.resolve('.product/evaluations/large-library-selection-preflight-v1/run.mjs') ||
      supplied.supervisor?.runnerSha256 !== supplied.observerHashes[requiredObservers[0]] ||
      supplied.supervisor?.sha256 !== supplied.observerHashes['.product/evaluations/v1/run-owned-chromium.py']) throw Error('Exact shared external supervisor required');
  return { ...release, backgroundSha256: supplied.backgroundSha256 };
}
