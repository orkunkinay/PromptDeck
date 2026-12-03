// Source-only independent method; separately frozen exact release and owned supervisor required.
import fs from 'node:fs/promises';
import path from 'node:path';
import { isDeepStrictEqual as equal } from 'node:util';
import { chromium } from 'playwright-core';
import { released } from './release.mjs';
import { fixtures, capture, expectedProbe } from './probe.mjs';
import { assess } from './gates.mjs';
import { installHeldSave, prepareCase } from './actions.mjs';
import { observePreparationDialogs, createIndependentBoundary } from './reload.mjs';
import { exactData, editorIdentity } from '../../manager-dirty-reload-v1/gates.mjs';
import { installObservers, guardPreflight, send, settle, selectCommand } from '../../dirty-saved-new-discovery-v1/helpers.mjs';
import { remainingLaunchBudget, registerAndCheckLaunch } from '../../popup-library-readiness-discovery-v1/launch-budget.mjs';
import { sha } from '../../popup-library-readiness-discovery-v1/preflight.mjs';
const [releasePath, output, parent] = process.argv.slice(2);
if (!parent || !output) throw Error('EXACT_RELEASE NEW_RAW OWNED_PARENT required');
const release = await released(releasePath);
const protocol = JSON.parse(await fs.readFile(new URL('./protocol.json', import.meta.url)));
const spec = JSON.parse(await fs.readFile(new URL('./fixtures.json', import.meta.url)));
const library = fixtures(spec), target = library.find(p => p.id === protocol.targetId);
const expected = await expectedProbe(library, target.id);
const ownedParent = await fs.realpath(parent);
if (path.dirname(ownedParent) !== await fs.realpath('/tmp') || !path.basename(ownedParent).startsWith('promptdeck-owned-') ||
  (await fs.readdir(ownedParent)).length) throw Error('Empty exact supervisor-owned parent required');
const reservation = await fs.open(output, 'wx', 0o600); await reservation.close();
const report = { kind: protocol.kind, release, partition: release.partition, cases: [], outcome: 'incomplete',
  limits: protocol.limits, launch: { headless: true, permissions: [], viewport: protocol.viewport, colorScheme: 'light' } };
let context, current, expired = false;
const deadline = Date.now() + protocol.limits.overallMs;
const watchdog = setTimeout(() => { expired = true; void context?.close().catch(() => {}); }, protocol.limits.overallMs);
async function save() {
  const bytes = JSON.stringify(report, null, 2) + '\n';
  if (Buffer.byteLength(bytes) > protocol.limits.rawBytes) throw Error('First partial retained:2MiB raw cap');
  await fs.writeFile(output, bytes);
}
async function closeOwned() {
  if (!context) return;
  const owned = context; let timer;
  try {
    await Promise.race([owned.close(), new Promise((_, reject) => {
      timer = setTimeout(() => reject(Error('Owned closure cap')), protocol.limits.closureMs);
    })]);
    if (!current.closeEvent || owned.pages().length) throw Error('Assigned owned context closure unconfirmed');
    current.closed = true; context = undefined;
  } finally { clearTimeout(timer); }
}
try {
  for (const kind of protocol.partitions[release.partition]) {
    if (expired || Date.now() >= deadline) throw Error('Overall90s bound reached');
    const record = current = { kind, phase: 'setup', dialogs: [], errors: [], blockedRequests: [],
      heldStayRequired: kind === 'held-save-later-input' && release.heldStayBeforeAck === true,
      specLaterDraft: spec.laterDraft, profilePath: path.join(ownedParent, kind) };
    report.cases.push(record);
    await fs.mkdir(record.profilePath); await save(); // publish immutable exact profile before launch
    let page, boundary, releasePreparation;
    try {
      const budget = remainingLaunchBudget({ now: Date.now(), caseDeadlineAt: deadline,
        overallDeadlineAt: deadline, maximumMs: protocol.limits.launchMs });
      if (!budget) throw Error('No remaining launch budget');
      record.launchStartedAt = Date.now();
      context = await chromium.launchPersistentContext(record.profilePath, {
        headless: true, executablePath: release.executable, timeout: budget, permissions: [],
        viewport: protocol.viewport, colorScheme: 'light',
        args: [`--disable-extensions-except=${release.dist}`, `--load-extension=${release.dist}`]
      });
      record.contextAssigned = true; record.browserVersion = context.browser()?.version() ?? null;
      await registerAndCheckLaunch(context, record, { now: Date.now, caseDeadlineAt: deadline,
        overallDeadlineAt: deadline, caseExpired: () => false, overallExpired: () => expired }, closeOwned);
      await installObservers(context);
      await context.addInitScript(() => { window.reloadObserverDocument = crypto.randomUUID(); });
      await context.addInitScript(installHeldSave, { holdMs: protocol.limits.heldReplyMs });
      const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker', { timeout: protocol.limits.workerMs });
      const origin = 'chrome-extension://' + new URL(worker.url()).host;
      await context.route('**/*', route => {
        if (route.request().url().startsWith(origin + '/')) return route.continue();
        record.blockedRequests.push(route.request().url()); return route.abort();
      });
      page = await context.newPage(); page.setDefaultTimeout(protocol.limits.operationMs);
      page.on('pageerror', e => record.errors.push(String(e)));
      releasePreparation = observePreparationDialogs(page, record);
      await page.goto(origin + '/' + release.optionsPage);
      await page.getByLabel('Prompt title', { exact: true }).waitFor();
      record.guard = await guardPreflight(page);
      record.startupBeforeSeed = await capture(page, target.id);
      const seedMessage = { type: 'PROMPTS_REPLACE_ALL', prompts: library };
      const seedText = JSON.stringify(seedMessage);
      record.setupSeed = { startedAt: Date.now(), request: seedMessage, requestText: seedText,
        requestBytes: Buffer.byteLength(seedText), requestSha256: sha(seedText) };
      await save();
      let seedTimer;
      try {
        await Promise.race([send(page, seedMessage), new Promise((_, reject) => {
          seedTimer = setTimeout(() => reject(Error('Seed10s bound')), protocol.limits.seedMs);
        })]);
      } finally { clearTimeout(seedTimer); }
      record.setupSeed.receivedAt = Date.now();
      record.setupSeed.actualReceipts = await page.evaluate(() => structuredClone(window.observerReceipts.filter(r =>
        r.message.type === 'PROMPTS_REPLACE_ALL')));
      const [seedReceipt] = record.setupSeed.actualReceipts;
      if (seedReceipt?.reply) {
        record.setupSeed.replyText = JSON.stringify(seedReceipt.reply);
        record.setupSeed.replyBytes = Buffer.byteLength(record.setupSeed.replyText);
        record.setupSeed.replySha256 = sha(record.setupSeed.replyText);
      }
      record.seedAcknowledgedState = await capture(page, target.id); // actual UI can still show startup rows
      record.setupSeed.exactAcknowledged = record.setupSeed.actualReceipts.length === 1 &&
        equal(seedReceipt.message, seedMessage) && seedReceipt.reply?.ok === true;
      record.setupSeed.exactNativeAndPublic = exactData(record.seedAcknowledgedState.fingerprints, expected);
      await save();
      if (!record.setupSeed.exactAcknowledged || !record.setupSeed.exactNativeAndPublic) throw Error('Exact real seed acknowledgement/native setup mismatch');
      record.phase = 'setup-reload';
      record.setupReload = { startedAt: Date.now(), beforeDocument: {
        id: record.seedAcknowledgedState.document.id, url: record.seedAcknowledgedState.document.url,
        navigationType: record.seedAcknowledgedState.document.navigationType
      } };
      await save();
      await page.reload({ timeout: protocol.limits.reloadMs }); // ordinary clean setup boundary, not a product arm
      record.setupReload.resolvedAt = Date.now();
      await page.getByLabel('Prompt title', { exact: true }).waitFor();
      record.setupReloadGuard = await guardPreflight(page);
      record.automaticAfterSetupReload = await capture(page, target.id);
      const automatic = record.automaticAfterSetupReload;
      record.setupReload.checks = {
        distinctDocument: automatic.document.id !== record.setupReload.beforeDocument.id,
        sameUrl: automatic.document.url === record.setupReload.beforeDocument.url,
        realReload: automatic.document.navigationType === 'reload',
        initializedReadyManager: automatic.editor.rowCount === library.length && automatic.document.saved &&
          !automatic.document.unsaved && !automatic.form.newDraft && !automatic.form.retainedDeleted,
        exactNativeAndPublic: exactData(automatic.fingerprints, expected),
        exactSettingsAndStorage: equal(automatic.settings, record.seedAcknowledgedState.settings) &&
          equal(automatic.storage, record.seedAcknowledgedState.storage),
        freshGuard: record.setupReloadGuard.denied === 4 && automatic.editor.guard.intact && automatic.editor.guard.calls.length === 0,
        noSetupDialog: record.dialogs.length === 0
      };
      await save();
      if (!Object.values(record.setupReload.checks).every(value => value === true)) throw Error('Clean setup reload/new ready document preflight failed');
      record.phase = 'setup-selected';
      await selectCommand(page, target.command); await settle(page);
      await page.evaluate(() => {
        window.observerReceipts = [];
        window.observerGestures = window.observerGestures.filter(e => e.type === 'click');
        window.reloadTrustedInputs = [];
      });
      record.initial = await capture(page, target.id);
      if (!exactData(record.initial.fingerprints, expected) || !editorIdentity(record.initial, target, [target.body])) throw Error('Exact initial full/native/editor setup mismatch');
      async function ensureBoundary() {
        if (!boundary) boundary = await createIndependentBoundary({ context, page, record, protocol, save, releasePreparation });
        return boundary;
      }
      const preparation = await prepareCase({ kind, page, context, record, spec, library, target, origin, release, expected,
        attemptHeldReload: async () => (await ensureBoundary())('reload-held', record.beforeReload, 'dismiss') });
      record.preconditionsVerified = true;
      await save();
      const navigate = await ensureBoundary();
      if (kind === 'calibration') {
        await navigate('calibration-dismiss', record.beforeReload, 'dismiss');
        record.calibrationDismissed = await capture(page, target.id);
        record.calibrationDismissVerified = record.beforeReload.document.id === record.calibrationDismissed.document.id &&
          equal(record.beforeReload.document.fields, record.calibrationDismissed.document.fields) &&
          equal(record.beforeReload.form.controls, record.calibrationDismissed.form.controls) &&
          equal(record.beforeReload.prompts, record.calibrationDismissed.prompts) &&
          equal(record.beforeReload.native, record.calibrationDismissed.native) &&
          equal(record.beforeReload.storage, record.calibrationDismissed.storage);
        if (!record.calibrationDismissVerified) throw Error('Neutral shared-boundary dismissal changed owned state');
      }
      const expect = kind === 'calibration' ? 'accept' : protocol.warnCases.includes(kind) ? 'dismiss' : 'none';
      await navigate('reload', record.beforeReload, expect);
      if (record.disposition === 'new-document') {
        await page.getByLabel('Prompt title', { exact: true }).waitFor();
        record.afterReloadGuard = await guardPreflight(page);
        record.automaticAfterReload = await capture(page, target.id);
        const reopen = kind === 'untouched-new' || kind === 'edited-new' ? target : record.currentTarget;
        if (record.beforeReload.prompts.some(p => p.id === reopen.id)) {
          await selectCommand(page, reopen.command); await settle(page);
          record.deliberateReopen = await capture(page, target.id);
          record.deliberateReopenVerified = editorIdentity(record.deliberateReopen, reopen,
            [record.savedRecord?.body ?? reopen.body]) && !record.deliberateReopen.form.newDraft;
        }
      }
      record.afterReload = await capture(page, target.id);
      if (preparation.deletionPeer) {
        record.peerAfterReloadGuard = await preparation.deletionPeer.evaluate(() => ({
          intact: observerGuard.intact(), calls: [...observerGuard.calls]
        }));
        if (!record.peerAfterReloadGuard.intact || record.peerAfterReloadGuard.calls.length) throw Error('Deletion peer post-action guard changed');
      }
    } catch (error) {
      record.failure = String(error.stack ?? error);
      if (page && !page.isClosed()) try { record.firstFault = await capture(page, target.id); }
      catch (fault) { record.faultCaptureError = String(fault); }
    } finally {
      try {
        if (boundary) {
          let disposeTimer;
          try { await Promise.race([boundary.dispose(), new Promise((_, reject) => {
            disposeTimer = setTimeout(() => reject(Error('Boundary disposal cap')), protocol.limits.operationMs);
          })]); } finally { clearTimeout(disposeTimer); }
        } else if (releasePreparation) await releasePreparation(protocol.limits.operationMs);
      } catch (error) { record.boundaryDisposeError = String(error); }
      try { await closeOwned(); } catch (error) { record.cleanupError = String(error); }
      if (record.contextAssigned && record.closed && record.closeEvent && !context) {
        await fs.rm(record.profilePath, { recursive: true }); record.profileRemoved = true;
      } else record.profilePreservedForExternalPostPidQuiescence = true;
      expired ||= Date.now() >= deadline; record.overallExpired = expired;
      record.assessment = assess(record, protocol);
      record.complete = !record.failure && !record.cleanupError && !record.boundaryDisposeError && record.assessment.observationValid;
      await save();
    }
    if (!record.complete) throw Error('First incomplete independent case stops partition, no retry');
    if (kind === 'calibration' && !record.assessment.passed) throw Error('Actual calibration failed; no product arm authorized');
  }
  if (expired || Date.now() >= deadline) throw Error('Overall90s after closure');
  report.outcome = 'completed-awaiting-external-containment';
} catch (error) { report.failure = String(error.stack ?? error); process.exitCode = 1; }
finally { clearTimeout(watchdog); report.overallExpired = expired || Date.now() >= deadline; await save(); }
console.log(JSON.stringify({ outcome: report.outcome, partition: report.partition, cases: report.cases.map(r => ({
  kind: r.kind, valid: r.assessment?.observationValid, passed: r.assessment?.passed, failure: r.failure })), overallExpired: report.overallExpired }));
