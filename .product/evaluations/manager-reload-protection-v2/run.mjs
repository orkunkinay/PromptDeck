// Prospective preparation only: explicit reviewed runtime release required.
import fs from 'node:fs/promises';
import path from 'node:path';
import { isDeepStrictEqual as equal } from 'node:util';
import { chromium } from 'playwright-core';
import { released } from './release.mjs';
import { createReloadBoundary } from './reload.mjs';
import { eventAuthority } from './gates.mjs';
import { protectionChecks, reviewedDraftBeforeProceed } from '../manager-reload-protection-v1/gates.mjs';
import { fixtures, expectedProbe, capture, mutationReceipts } from '../manager-dirty-reload-v1/probe.mjs';
import { exactData, savedEvolution, editorIdentity, checks } from '../manager-dirty-reload-v1/gates.mjs';
import { installObservers, guardPreflight, send, settle, selectCommand } from '../dirty-saved-new-discovery-v1/helpers.mjs';
import { remainingLaunchBudget, registerAndCheckLaunch } from '../popup-library-readiness-discovery-v1/launch-budget.mjs';
const [releasePath, output, parent] = process.argv.slice(2);
if (!releasePath || !output || !parent) throw Error('RELEASE_JSON NEW_RAW_JSON OWNED_PARENT required');
const release = await released(releasePath);
const protocol = JSON.parse(await fs.readFile(new URL('./protocol.json', import.meta.url)));
const spec = JSON.parse(await fs.readFile(new URL(protocol.fixturePath, import.meta.url)));
const library = fixtures(spec), target = library.find(prompt => prompt.id === protocol.targetId);
const expected = await expectedProbe(library, target.id);
const ownedParent = await fs.realpath(parent);
if (path.dirname(ownedParent) !== await fs.realpath('/tmp') || !path.basename(ownedParent).startsWith('promptdeck-owned-') || (await fs.readdir(ownedParent)).length) throw Error('Empty exact supervisor-owned parent required');
const reservation = await fs.open(output, 'wx', 0o600); await reservation.close();
const report = { kind: protocol.kind, release, cases: [], outcome: 'incomplete', launch: { headless: true, permissions: [], viewport: protocol.viewport, colorScheme: 'light' } };
let context, current, expired = false;
const deadline = Date.now() + protocol.limits.overallMs;
const watchdog = setTimeout(() => { expired = true; void context?.close().catch(() => {}); }, protocol.limits.overallMs);
async function save() {
  const bytes = JSON.stringify(report, null, 2) + '\n';
  if (Buffer.byteLength(bytes) > protocol.limits.rawBytes) throw Error('First partial retained: 512 KiB receipt cap');
  await fs.writeFile(output, bytes);
}
async function closeOwned() {
  if (!context) return;
  const owned = context; let timer;
  try {
    await Promise.race([owned.close(), new Promise((_, reject) => { timer = setTimeout(() => reject(Error('Owned close cap')), protocol.limits.closureMs); })]);
    if (!current.closeEvent || owned.pages().length) throw Error('Assigned owned context closure unconfirmed');
    current.closed = true; context = undefined;
  } finally { clearTimeout(timer); }
}
try {
  for (const kind of protocol.runOrder) {
    if (expired || Date.now() >= deadline) throw Error('Overall75s cap');
    const record = current = { kind, phase: 'setup', dialogs: [], errors: [], blockedRequests: [] };
    report.cases.push(record);
    Object.defineProperty(record, 'profilePath', { value: path.join(ownedParent, 'pd102v2-' + kind), enumerable: true });
    await fs.mkdir(record.profilePath); await save();
    let page, reloadOwned;
    try {
      const budget = remainingLaunchBudget({ now: Date.now(), caseDeadlineAt: deadline, overallDeadlineAt: deadline, maximumMs: protocol.limits.launchMs });
      if (!budget) throw Error('No launch budget');
      context = await chromium.launchPersistentContext(record.profilePath, { headless: true, executablePath: release.executable, timeout: budget,
        permissions: [], viewport: protocol.viewport, colorScheme: 'light', args: [`--disable-extensions-except=${release.dist}`, `--load-extension=${release.dist}`] });
      record.contextAssigned = true; record.browserVersion = context.browser()?.version() ?? null;
      await registerAndCheckLaunch(context, record, { now: Date.now, caseDeadlineAt: deadline, overallDeadlineAt: deadline,
        caseExpired: () => false, overallExpired: () => expired }, closeOwned);
      await installObservers(context);
      await context.addInitScript(() => { window.reloadObserverDocument = crypto.randomUUID(); });
      const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker', { timeout: 5000 });
      const origin = 'chrome-extension://' + new URL(worker.url()).host;
      await context.route('**/*', route => {
        if (route.request().url().startsWith(origin + '/')) return route.continue();
        record.blockedRequests.push(route.request().url()); return route.abort();
      });
      page = await context.newPage(); page.setDefaultTimeout(protocol.limits.operationMs);
      page.on('pageerror', error => record.errors.push(String(error)));
      reloadOwned = await createReloadBoundary({ context, page, record, protocol, save });
      await page.goto(origin + '/' + release.optionsPage); await page.getByLabel('Prompt title', { exact: true }).waitFor();
      record.guard = await guardPreflight(page);
      let seedTimer;
      try { await Promise.race([send(page, { type: 'PROMPTS_REPLACE_ALL', prompts: library }), new Promise((_, reject) => { seedTimer = setTimeout(() => reject(Error('Seed cap')), protocol.limits.seedMs); })]); }
      finally { clearTimeout(seedTimer); }
      await page.reload({ timeout: protocol.limits.reloadMs }); await page.getByLabel('Prompt title', { exact: true }).waitFor();
      await guardPreflight(page); await selectCommand(page, target.command); await settle(page);
      await page.evaluate(() => { window.observerReceipts = []; window.observerGestures = window.observerGestures.filter(event => event.type === 'click'); });
      record.initial = await capture(page, target.id);
      if (!exactData(record.initial.fingerprints, expected) || !editorIdentity(record.initial, target, [target.body])) throw Error('Initial exact public/native/history/editor preflight failed');
      if (kind === 'calibration') {
        await page.evaluate(() => {
          const handler = event => { event.preventDefault(); event.returnValue = ''; };
          window.addEventListener('beforeunload', handler);
        });
        record.syntheticHandlerInstalled = true;
      }
      if (kind === 'dirty' || kind === 'explicit-save') {
        await page.getByLabel('Prompt content', { exact: true }).fill(spec.draft); await settle(page);
        record.dirty = await capture(page, target.id);
        if (!record.dirty.document.unsaved || !record.dirty.document.sticky || record.dirty.editor.body !== spec.draft ||
            !record.dirty.editor.gestures.some(event => event.type === 'input' && event.trusted && event.label === 'Prompt content') ||
            !equal(record.initial.settings, record.dirty.settings) || !equal(record.initial.storage, record.dirty.storage) ||
            !equal(record.initial.prompts, record.dirty.prompts) || mutationReceipts(record.dirty).length) throw Error('Trusted dirty/stored-original preflight failed');
      }
      if (kind === 'explicit-save') {
        await page.getByLabel('Changelog', { exact: true }).fill(spec.note);
        await page.getByRole('button', { name: 'Save', exact: true }).click();
        await page.waitForFunction(() => window.observerReceipts.some(receipt => receipt.message.type === 'PROMPTS_SAVE' && receipt.reply?.ok === true));
        await page.waitForFunction(() => {
          const header = document.querySelector('[aria-label="Prompt title"]')?.closest('header');
          const status = [...(header?.querySelectorAll('span') ?? [])].filter(node => node.getClientRects().length).map(node => node.textContent);
          return status.some(text => text === 'Saved' || text === 'Saved locally') && !status.includes('Unsaved changes');
        });
        await settle(page);
        record.saved = await capture(page, target.id);
        const receipts = mutationReceipts(record.saved);
        record.savedRecord = record.saved.prompts.find(prompt => prompt.id === target.id);
        record.trustedSaveClick = record.saved.editor.gestures.filter(event => event.type === 'click' && event.trusted && event.label?.trim() === 'Save').length === 1;
        record.saveAcknowledged = receipts.length === 1 && receipts[0].message.type === 'PROMPTS_SAVE' && receipts[0].reply?.ok === true && receipts[0].message.content === spec.draft && receipts[0].message.changelog === spec.note &&
          receipts[0].message.minorEdit === false && receipts[0].message.prompt?.id === target.id && receipts[0].message.prompt?.body === spec.draft && equal(receipts[0].message.expectedPrompt, target) && equal(receipts[0].reply.data, record.savedRecord);
        record.saveHistoryVerified = savedEvolution(target, record.savedRecord, spec) && equal(record.saved.prompts.find(prompt => prompt.id !== target.id), library.find(prompt => prompt.id !== target.id));
        const storageWithoutSignal = state => Object.fromEntries(Object.entries(state).filter(([key]) => key !== 'promptdeck.state'));
        record.saveOtherStateVerified = equal(record.initial.settings, record.saved.settings) && equal(storageWithoutSignal(record.initial.storage), storageWithoutSignal(record.saved.storage)) &&
          record.saved.storage['promptdeck.state']?.reason === 'prompts';
        const savedExpected = await expectedProbe(record.saved.prompts, target.id, target.id);
        if (!record.trustedSaveClick || !record.saveAcknowledged || !record.saveHistoryVerified || !record.saveOtherStateVerified || !record.saved.document.saved || record.saved.document.unsaved || !exactData(record.saved.fingerprints, savedExpected)) throw Error('Actual acknowledged Save/history/native preflight failed');
      }
      record.beforeReload = await capture(page, target.id);
      const expectedBefore = kind === 'explicit-save' ? await expectedProbe(record.saved.prompts, target.id, target.id) : expected;
      record.beforeReloadVerified = exactData(record.beforeReload.fingerprints, expectedBefore) &&
        equal(record.beforeReload.prompts, kind === 'explicit-save' ? record.saved.prompts : record.initial.prompts);
      if (!record.beforeReloadVerified) throw Error('Exact actual pre-reload native/public state mismatch');
      if (!record.beforeReload.document.sticky) throw Error('Actual sticky activation missing');
      if (kind === 'calibration') {
        record.calibrationStay = await reloadOwned('calibration-dismiss', record.beforeReload, 'dismiss');
        record.afterCalibrationStay = await capture(page, target.id);
        record.calibrationStayVerified = Object.values(record.calibrationStay.checks).every(value => value === true) &&
          record.afterCalibrationStay.document.id === record.beforeReload.document.id &&
          equal(record.afterCalibrationStay.document.fields, record.beforeReload.document.fields) &&
          equal(record.afterCalibrationStay.prompts, record.beforeReload.prompts) && equal(record.afterCalibrationStay.settings, record.beforeReload.settings) &&
          equal(record.afterCalibrationStay.storage, record.beforeReload.storage) && equal(record.afterCalibrationStay.fingerprints, record.beforeReload.fingerprints);
        if (!record.calibrationStayVerified) throw Error('Neutral CDP dismissal calibration failed; no product arms');
      }
      Object.assign(record, await reloadOwned('reload', record.beforeReload, kind === 'calibration' ? 'accept' : kind === 'dirty' ? 'dismiss' : 'none'));
      const reloadDialogs = record.dialogs.filter(dialog => dialog.phase === 'reload');
      const dismissed = reloadDialogs.length === 1 && reloadDialogs[0].policy === 'dismiss' && reloadDialogs[0].handled;
      const same = record.beforeReload.document.id === record.afterAction.id;
      if (kind === 'calibration') {
        await page.getByLabel('Prompt title', { exact: true }).waitFor();
        record.afterReloadGuard = await guardPreflight(page);
        record.afterReload = await capture(page, target.id);
        record.calibrated = record.calibrationStayVerified === true && record.dialogs.length === 2 && record.syntheticHandlerInstalled && record.beforeReload.document.sticky && reloadDialogs.length === 1 &&
          reloadDialogs[0].classification === 'synthetic-calibration-beforeunload' && reloadDialogs[0].policy === 'accept' && reloadDialogs[0].handled &&
          record.reloadResolved === true && !same && record.afterAction.navigationType === 'reload' && record.afterAction.url === record.beforeReload.document.url;
        if (!record.calibrated) throw Error('Synthetic same-API unload calibration failed; product arms not authorized');
      } else {
        if (record.reloadDisposition === 'new-document') {
          await page.getByLabel('Prompt title', { exact: true }).waitFor();
          record.afterReloadGuard = await guardPreflight(page);
          record.automaticAfterReload = await capture(page, target.id); // actual auto state, never proof of deliberate reopen
          await selectCommand(page, target.command); await settle(page);
        }
        record.afterReload = await capture(page, target.id);
        const afterExpected = await expectedProbe(record.afterReload.prompts, target.id, kind === 'explicit-save' ? target.id : undefined);
        const expectedRecords = kind === 'explicit-save' ? record.beforeReload.prompts : library;
        record.expectedAfterVerified = equal(record.afterReload.prompts, record.beforeReload.prompts) &&
          equal([...record.afterReload.prompts].sort((a,b) => a.id.localeCompare(b.id)), [...expectedRecords].sort((a,b) => a.id.localeCompare(b.id))) && exactData(record.afterReload.fingerprints, afterExpected);
        if (record.reloadDisposition === 'unclassified') record.observation = 'unclassified-reload';
        else if (kind === 'dirty') record.observation = dismissed ? 'contrary-real-leave-warning' : record.afterReload.editor.body === spec.draft ? 'contrary-exact-recovered-draft' : 'draft-absent-after-reload';
        else record.observation = dismissed ? 'unexpected-product-control-warning' : 'control-completed';
        if (kind === 'dirty') {
          const stayChecks = checks(record, spec, target);
          record.stayVerified = dismissed && record.reloadDisposition === 'cancelled-after-known-beforeunload-dismiss' &&
            Object.entries(stayChecks).filter(([key]) => key !== 'closedAndDeadline').every(([, value]) => value === true);
          if (!record.stayVerified) throw Error('Fixed first warning/dismiss exact draft/storage gate failed');
          record.observation = 'warned-and-stayed';
          record.beforeProceed = await capture(page, target.id); await save();
          if (!reviewedDraftBeforeProceed(record)) throw Error('Exact reviewed draft changed before the second reload');
          record.proceed = await reloadOwned('reload-accept', record.beforeProceed, 'accept'); // separate explicit reload API call
          await page.getByLabel('Prompt title', { exact: true }).waitFor();
          record.proceedGuard = await guardPreflight(page);
          record.automaticAfterProceed = await capture(page, target.id);
          await selectCommand(page, target.command); await settle(page);
          record.afterProceed = await capture(page, target.id);
          record.proceedExpectedVerified = exactData(record.afterProceed.fingerprints, expected);
          if (Object.values(protectionChecks(record, target)).every(value => value === true)) record.observation = 'warned-stayed-then-deliberately-proceeded';
        }

      }
    } catch (error) {
      record.failure = String(error);
      if (page && !page.isClosed()) try { record.fault = await capture(page, target.id); } catch (fault) { record.faultCaptureError = String(fault); }
    } finally {
      if (reloadOwned) try { await reloadOwned.dispose(); } catch (error) { record.sessionDisposeError = String(error); }
      try { await closeOwned(); } catch (error) { record.cleanupError = String(error); }
      if (record.contextAssigned && record.closed && record.closeEvent) { await fs.rm(record.profilePath, { recursive: true }); record.profileRemoved = true; }
      expired ||= Date.now() >= deadline; record.overallExpired = expired;
      record.checks = kind === 'calibration' ? { calibrated: record.calibrated === true, guarded: [record.initial,record.beforeReload,record.afterReload].every(state => state?.editor.guard.intact && state.editor.guard.calls.length === 0),
        noSyntheticSideEffects: equal(record.beforeReload?.prompts, record.afterReload?.prompts) && equal(record.beforeReload?.settings, record.afterReload?.settings) && equal(record.beforeReload?.storage, record.afterReload?.storage),
        noErrors: record.errors.length === 0 && record.blockedRequests.length === 0, closed: record.closed === true && record.closeEvent === true && record.profileRemoved === true && !expired } : checks(record, spec, target);
      if (kind !== 'calibration') Object.assign(record.checks, protectionChecks(record, target));
      record.checks.calibratedEventAuthority = eventAuthority(record);
      record.complete = !record.failure && !record.cleanupError && !record.sessionDisposeError && Object.values(record.checks).every(value => value === true);
      await save();
    }
    if (!record.complete) throw Error('First incomplete or unexpected control stops sequence; inspect actual observation separately');
  }
  expired ||= Date.now() >= deadline;
  if (expired) throw Error('Overall75s after closure');
  report.outcome = 'observed-awaiting-external-containment';
} catch (error) { report.failure = String(error); process.exitCode = 1; }
finally { clearTimeout(watchdog); report.overallExpired = expired; await save(); }
