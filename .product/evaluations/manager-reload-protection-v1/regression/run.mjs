// Versioned ownership entry only. Original product actions and scorers remain frozen.
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { prepare, root, sha, finishOwnership } from './prepare.mjs';
import { verifyRelease } from '../../popup-library-readiness-discovery-v1/preflight.mjs';
const [releasePath, output, parentPath] = process.argv.slice(2);
if (!output || !parentPath) throw Error('RELEASE_JSON NEW_RAW_JSON OWNED_EMPTY_PROFILE_PARENT required');
const supplied = JSON.parse(await fs.readFile(releasePath));
if (supplied.runtimeAuthorized !== true || !/^[a-f0-9]{40}$/.test(supplied.freezeRevision ?? '')) throw Error('Named freeze and explicit runtime release required');
for (const name of ['prepare.mjs', 'run.mjs', 'originals.json', 'README.md']) {
  const relative = '.product/evaluations/manager-reload-protection-v1/regression/' + name;
  const expected = supplied.observerHashes?.[relative];
  if (!/^[a-f0-9]{64}$/.test(expected ?? '') || sha(await fs.readFile(path.join(root, relative))) !== expected ||
    sha(execFileSync('git', ['show', `${supplied.freezeRevision}:${relative}`], { cwd: root, timeout: 5000, maxBuffer: 4 * 1024 * 1024 })) !== expected) throw Error('Unfrozen adapter: ' + relative);
}
const prepared = await prepare(supplied.regressionSuite);
const verification = JSON.parse(await fs.readFile(path.join(root, prepared.lock.candidateVerification)));
if (verification.verified !== true || supplied.revision !== verification.revision || path.resolve(supplied.source) !== path.resolve(verification.source) ||
  JSON.stringify(Object.keys(supplied.packageHashes ?? {}).sort()) !== JSON.stringify(Object.keys(verification.packageHashes).sort()) ||
  Object.entries(verification.packageHashes).some(([relative, digest]) => supplied.packageHashes?.[relative] !== digest)) throw Error('Released candidate differs from committed O102 verification');
const release = await verifyRelease(supplied);
if (!supplied.packageHashes || Object.keys(supplied.packageHashes).length === 0) throw Error('Exact whole-package hashes required');
async function packageFiles(directory, prefix = '') {
  const files = [];
  for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
    const relative = prefix + entry.name;
    if (entry.isDirectory()) files.push(...await packageFiles(path.join(directory, entry.name), relative + '/'));
    else if (entry.isFile()) files.push(relative);
    else throw Error('Unexpected packaged filesystem type');
  }
  return files;
}
const actualFiles = (await packageFiles(release.dist)).sort();
if (JSON.stringify(actualFiles) !== JSON.stringify(Object.keys(supplied.packageHashes).sort())) throw Error('Whole package file set mismatch');
for (const relative of actualFiles) {
  if (sha(await fs.readFile(path.join(release.dist, relative))) !== supplied.packageHashes[relative]) throw Error('Exact package mismatch: ' + relative);
}
if (supplied.limits?.outerMs !== prepared.spec.outerMs) throw Error('Historical suite outer cap differs');
const parent = await fs.realpath(parentPath);
if ((await fs.readdir(parent)).length !== 0) throw Error('Owned supervisor parent must be empty');
const outputPath = path.resolve(output), scorePath = outputPath.replace(/\.json$/, '') + '-score.json';
const startedAt = Date.now(), profiles = new Set();
async function absent(filename) {
  return fs.stat(filename).then(() => false, error => { if (error.code === 'ENOENT') return true; throw error; });
}
globalThis.__historicalOwnership = {
  parent,
  async beforeLaunch(current, profile, report) {
    const resolved = path.resolve(profile);
    if (!resolved.startsWith(parent + path.sep) || profiles.has(resolved) || !await absent(resolved)) throw Error('Owned profile path invalid or reused');
    profiles.add(resolved);
    report.ownershipAdapter = { ...prepared.identity, parent, startedAt, outerMs: prepared.spec.outerMs };
    current.profilePath = resolved; current.profilePublishedAt = Date.now();
  },
  removed: absent,
  async finish(temporary, context, report) {
    await finishOwnership({ temporary, parent, profiles, context, report, spec: prepared.spec, startedAt });
  }
};
const originalArgv = process.argv;
try {
  process.argv = [process.execPath, path.join(root, prepared.spec.runner), release.source, release.revision,
    release.optionsSha256, release.executableSha256, outputPath];
  await import('data:text/javascript;base64,' + Buffer.from(prepared.source).toString('base64'));
  const raw = JSON.parse(await fs.readFile(outputPath));
  const closureKey = supplied.regressionSuite === 'sidebar' ? 'contextCloseEventObserved' : 'closeEvent';
  const returnedKey = supplied.regressionSuite === 'sidebar' ? 'browserClosed' : 'closeCompleted';
  if (raw.observerFailure || raw.closeFailure || raw.cases.length !== prepared.spec.cases ||
    !raw.ownershipCleanup?.profilesRemoved || !raw.ownershipCleanup?.deadlineMet || !raw.ownershipCleanup?.contextReleased ||
    raw.cases.some(entry => !entry[closureKey] || !entry[returnedKey] || !entry.profileRemoved || !profiles.has(entry.profilePath)) ||
    raw.cases.length !== profiles.size || Buffer.byteLength(JSON.stringify(raw)) > prepared.spec.rawBytes) throw Error('Historical observation or ownership incomplete; preserve first raw');
  process.argv = [process.execPath, path.join(root, prepared.spec.scorer), outputPath, scorePath];
  await import(pathToFileURL(path.join(root, prepared.spec.scorer)).href);
  const score = JSON.parse(await fs.readFile(scorePath));
  if (score.total !== prepared.spec.cases || score.passed !== score.total || score.checksPassed !== score.checksTotal) process.exitCode = 1;
} finally {
  process.argv = originalArgv;
  delete globalThis.__historicalOwnership;
}
