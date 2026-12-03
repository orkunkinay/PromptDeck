import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const [releasePath, rawPath, ownedParent] = process.argv.slice(2);
if (!releasePath || !rawPath || !ownedParent) throw Error('EXACT_RELEASE NEW_RAW OWNED_PARENT required');
const release = JSON.parse(await fs.readFile(releasePath));
const original = '.product/evaluations/backup-settings-browser-v1/run.mjs';
const required = [
  '.product/evaluations/settings-only-backup-restore-v1/regression/run-settings.mjs',
  original,
  '.product/evaluations/backup-settings-browser-v1/fixture.json',
  '.product/evaluations/manager-render-diagnosis-v1/observer.mjs',
  '.product/evaluations/v1/run-owned-chromium.py',
  '.product/evaluations/settings-only-backup-restore-v1/candidate-verification.json'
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
const candidate = JSON.parse(await fs.readFile(required.at(-1)));
if (candidate.verified !== true || release.revision !== candidate.revision ||
    await fs.realpath(release.source) !== await fs.realpath(candidate.source) ||
    release.optionsSha256 !== candidate.optionsSha256) throw Error('Exact candidate artifact required');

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
  const directory = await nativeMkdtemp(prefix, ...args);
  if (prefix === ownedPrefix) {
    if (report.ownedProfile) throw Error('Unexpected additional historical profile');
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
