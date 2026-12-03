import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { verifyRelease, sha } from '../../popup-library-readiness-discovery-v1/preflight.mjs';
import { remainingLaunchBudget, registerAndCheckLaunch } from '../../popup-library-readiness-discovery-v1/launch-budget.mjs';

const [releaseFile, output, parent] = process.argv.slice(2);
const supplied = JSON.parse(await fs.readFile(releaseFile));
if (supplied.runtimeAuthorized !== true || supplied.arm !== 'neutral') throw Error('Neutral release required');
for (const [file, hash] of Object.entries(supplied.observerHashes)) {
  if (sha(await fs.readFile(file)) !== hash) throw Error('Released observer mismatch: ' + file);
}
const release = await verifyRelease(supplied);
const manifest = await fs.readFile(path.join(release.dist, 'manifest.json'));
const worker = JSON.parse(manifest).background.service_worker;
const workerPath = path.resolve(release.dist, worker);
if (!workerPath.startsWith(release.dist + path.sep) || sha(manifest) !== supplied.manifestSha256 ||
    sha(await fs.readFile(workerPath)) !== supplied.backgroundSha256) throw Error('Packaged worker mismatch');
const ownedParent = await fs.realpath(parent);
if ((await fs.readdir(ownedParent)).length) throw Error('Owned profile parent must be empty');
const ownedProfile = path.join(ownedParent, 'launch-check-profile');
const report = { kind: 'Neutral headless launch and cleanup calibration', revision: release.revision, ownedProfile };
await fs.writeFile(output, JSON.stringify(report, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
const started = Date.now();
const deadline = started + 20000;
let context;
async function closeOwned() {
  let timer;
  try {
    await Promise.race([context.close(), new Promise((_, reject) => {
      timer = setTimeout(() => reject(Error('Owned closure cap')), 5000);
    })]);
    report.closed = context.pages().length === 0 && report.closeEvent === true;
    context = undefined;
  } finally { clearTimeout(timer); }
}
try {
  const timeout = remainingLaunchBudget({ now: Date.now(), caseDeadlineAt: deadline, overallDeadlineAt: deadline });
  context = await chromium.launchPersistentContext(ownedProfile, {
    headless: true, executablePath: release.executable, timeout, permissions: [], acceptDownloads: true,
    viewport: { width: 1280, height: 900 },
    args: [`--disable-extensions-except=${release.dist}`, `--load-extension=${release.dist}`]
  });
  await registerAndCheckLaunch(context, report, {
    now: Date.now, caseDeadlineAt: deadline, overallDeadlineAt: deadline,
    caseExpired: () => false, overallExpired: () => false
  }, closeOwned);
  const installedWorker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker', { timeout: 5000 });
  const identity = new URL(installedWorker.url());
  report.exactWorkerReady = identity.protocol === 'chrome-extension:' && identity.pathname === '/' + worker;
  report.initialPages = context.pages().map(page => page.url());
} catch (error) {
  report.error = String(error.stack ?? error);
} finally {
  try {
    if (context) await closeOwned();
    if (report.closed) await fs.rm(ownedProfile, { recursive: true, force: true });
  } catch (error) { report.cleanupError = String(error.stack ?? error); }
  report.wallMs = Date.now() - started;
  report.passed = report.exactWorkerReady === true && report.closed === true && !report.error &&
    !report.cleanupError && !report.expiredDuringLaunch && report.initialPages.every(url => url === 'about:blank');
  await fs.writeFile(output, JSON.stringify(report, null, 2) + '\n');
}
