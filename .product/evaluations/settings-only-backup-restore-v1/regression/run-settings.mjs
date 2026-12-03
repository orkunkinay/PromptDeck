import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createReadStream } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const [releasePath, rawPath, ownedParent] = process.argv.slice(2);
if (!releasePath || !rawPath || !ownedParent) throw Error('EXACT_RELEASE NEW_RAW OWNED_PARENT required');
const release = JSON.parse(await fs.readFile(releasePath));
const original = '.product/evaluations/backup-settings-browser-v1/run.mjs';
const initialCandidate = '.product/evaluations/settings-only-backup-restore-v1/candidate-verification.json';
const noReplayCandidate = '.product/evaluations/settings-only-backup-restore-v1/candidate-transport-verification.json';
const candidatePath = release.candidateVerificationPath ?? initialCandidate;
if (![initialCandidate, noReplayCandidate].includes(candidatePath)) throw Error('Unexpected candidate receipt');
const required = [
  '.product/evaluations/settings-only-backup-restore-v1/regression/run-settings.mjs',
  original,
  '.product/evaluations/backup-settings-browser-v1/fixture.json',
  '.product/evaluations/manager-render-diagnosis-v1/observer.mjs',
  '.product/evaluations/v1/run-owned-chromium.py',
  candidatePath
];
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const exactRevision = revision => execFileSync('git', ['rev-parse', '--verify', `${revision}^{commit}`],
  { encoding: 'utf8', timeout: 3000 }).trim() === revision;
if (release.runtimeAuthorized !== true || release.original !== original || !exactRevision(release.revision) ||
    required.some(file => !/^[a-f0-9]{64}$/.test(release.observerHashes?.[file] ?? '')) ||
    !exactRevision(release.freezeRevision)) throw Error('Exact Settings regression release required');
for (const [file, hash] of Object.entries(release.observerHashes)) {
  const actual = await fs.readFile(file);
  const committed = execFileSync('git', ['show', `${release.freezeRevision}:${file}`], { timeout: 3000, maxBuffer: 4194304 });
  if (!actual.equals(committed) || sha(actual) !== hash) throw Error(`Exact observer mismatch: ${file}`);
}
const candidate = JSON.parse(await fs.readFile(candidatePath));
if (candidate.verified !== true || release.revision !== candidate.revision ||
    await fs.realpath(release.source) !== await fs.realpath(candidate.source) ||
    release.optionsSha256 !== candidate.optionsSha256) throw Error('Exact candidate artifact required');
const dist = path.join(candidate.source, 'dist');
const files = await fs.readdir(dist, { recursive: true, withFileTypes: true });
const expectedFiles = candidate.chrome.fileSha256;
let fileCount = 0;
for (const file of files) {
  if (file.isDirectory()) continue;
  const actualPath = path.join(file.parentPath, file.name);
  const relative = path.relative(dist, actualPath);
  if (!file.isFile() || sha(await fs.readFile(actualPath)) !== expectedFiles[relative]) {
    throw Error(`Exact Chrome artifact mismatch: ${relative}`);
  }
  fileCount += 1;
}
if (fileCount !== Object.keys(expectedFiles).length) throw Error('Chrome artifact inventory differs');
const browserHash = createHash('sha256');
for await (const chunk of createReadStream(chromium.executablePath())) browserHash.update(chunk);
if (browserHash.digest('hex') !== candidate.chromiumSha256) throw Error('Exact Chromium executable required');

const parent = await fs.realpath(ownedParent);
if (!path.basename(parent).startsWith('promptdeck-owned-') || (await fs.readdir(parent)).length !== 0) {
  throw Error('Fresh external-supervisor directory required');
}
process.env.TMPDIR = parent;
const report = { kind: 'O106 unchanged O64 settings regression adapter', revision: release.revision };
await fs.writeFile(rawPath, JSON.stringify(report) + '\n', { flag: 'wx', mode: 0o600 });

const originalRaw = path.join(path.dirname(rawPath), 'original-settings.json');
const ownedPrefix = path.join(parent, 'pd-backup-settings-fixed-');
const nativeMkdtemp = fs.mkdtemp;
fs.mkdtemp = async function (prefix, ...args) {
  if (!report.ownedProfile && prefix !== ownedPrefix) throw Error('Historical profile prefix changed before launch');
  if (prefix === ownedPrefix && report.ownedProfile) throw Error('Unexpected additional historical profile');
  const directory = await nativeMkdtemp(prefix, ...args);
  if (prefix === ownedPrefix) {
    report.ownedProfile = path.join(directory, 'owned-profile');
    await fs.writeFile(rawPath, JSON.stringify(report) + '\n');
  }
  return directory;
};

try {
  process.argv = [process.execPath, original, release.source, release.revision, originalRaw, release.optionsSha256];
  await import(pathToFileURL(original));
  const bytes = await fs.readFile(originalRaw);
  if (bytes.length > 2097152) throw Error('Historical raw output exceeds 2 MiB');
  const result = JSON.parse(bytes);
  report.originalRaw = { bytes: bytes.length, sha256: sha(bytes) };
  report.groups = [result.passed, result.total];
  report.assertions = result.assertions;
  report.originalCleanup = result.cleanup;
  report.originalFailure = result.observerFailure;
  report.outcome = result.sourceRevision === release.revision && result.passed === 10 && result.total === 10 &&
    result.assertions.passed === 106 && result.assertions.total === 106 && !result.observerFailure &&
    result.cleanup.browserClosed && result.cleanup.ownedTemporaryRemoved ? 'historical-settings-pass' : 'historical-settings-incomplete';
} finally {
  fs.mkdtemp = nativeMkdtemp;
  await fs.writeFile(rawPath, JSON.stringify(report, null, 2) + '\n');
}
