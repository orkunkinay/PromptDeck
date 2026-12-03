// Prospective preparation only. A named freeze and exact accepted runtime release are mandatory.
import fs from 'node:fs/promises';
import path from 'node:path';
import { isDeepStrictEqual as equal } from 'node:util';
import { chromium } from 'playwright-core';
import { released } from './release.mjs';
import { expectedStoredPrompts } from '../../popup-library-readiness-discovery-v1/fixture-identity.mjs';
import { setupChecks, safetyKey } from '../../backup-validation-refusal-discovery-v1/gates.mjs';
import { sha } from '../../popup-library-readiness-discovery-v1/preflight.mjs';
import { nativeSnapshot } from '../../popup-library-readiness-discovery-v1/native-observer.mjs';
import { remainingLaunchBudget, registerAndCheckLaunch } from '../../popup-library-readiness-discovery-v1/launch-budget.mjs';
import { installObservers, guardPreflight, send, settle } from '../../dirty-saved-new-discovery-v1/helpers.mjs';
const [releasePath, output, profileParent] = process.argv.slice(2);
if (!output || !profileParent) throw Error('RELEASE_JSON NEW_JSON OWNED_PROFILE_PARENT required');
const release = await released(releasePath, 'browser');
const fixtureBytes = await fs.readFile(new URL('./fixtures.json', import.meta.url));
const fixtures = JSON.parse(fixtureBytes);
const backupBytes = await fs.readFile(new URL('./eligible.json', import.meta.url));
const backup = JSON.parse(backupBytes);
if (!equal(backup.data, { prompts: [fixtures.validNew], settings: fixtures.settings })) throw Error('Eligible fixture mismatch');
const protocol = { kind: 'Synthetic exact-package late import outcomes', limits: { overallMs: 120000, caseMs: 30000, operationMs: 5000, closureMs: 5000, rawBytes: 4194304 } };
const earlierRecovery = await fs.readFile(new URL('../earlier-recovery.json', import.meta.url), 'utf8');
const ownedParent = await fs.realpath(profileParent);
if ((await fs.readdir(ownedParent)).length) throw Error('Owned profile parent must be empty');
const reserved = await fs.open(output, 'wx', 0o600); await reserved.close();
const temporary = await fs.mkdtemp(path.join(ownedParent, 'pd098-late-'));
const report = { kind: protocol.kind, release, fixtureSha256: sha(fixtureBytes), backupSha256: sha(backupBytes), earlierRecoverySha256: sha(earlierRecovery), cases: [], cleanup: {} };
const startedAt = Date.now();
const deadlineAt = startedAt + protocol.limits.overallMs;
report.startedAt = startedAt; report.deadlineAt = deadlineAt;
let context, current, overallExpired = false;
const watchdog = setTimeout(() => { overallExpired = true; void context?.close().catch(() => {}); }, protocol.limits.overallMs);
async function save() {
  const bytes = JSON.stringify(report, null, 2) + '\n';
  if (Buffer.byteLength(bytes) > protocol.limits.rawBytes) throw Error('Raw output cap');
  await fs.writeFile(output, bytes);
}
async function closeOwned() {
  if (!context) return;
  const owned = context; let timer;
  try {
    await Promise.race([owned.close(), new Promise((_, reject) => { timer = setTimeout(() => reject(Error('Owned close cap')), protocol.limits.closureMs); })]);
    if (owned.pages().length) throw Error('Owned pages remain');
    context = undefined; current.closed = true;
  } finally { clearTimeout(timer); }
}
async function snapshot(manager, peer, label) {
  return { label, prompts: await send(peer, { type: 'PROMPTS_LIST' }), settings: await send(peer, { type: 'SETTINGS_GET' }),
    raw: await nativeSnapshot(peer), storage: await peer.evaluate(key => chrome.storage.local.get([key, 'promptdeck.settings']), safetyKey),
    ui: await manager.evaluate(() => ({ text: document.body.innerText,
      dialog: document.querySelector('dialog[open]')?.innerText ?? null,
      receipts: structuredClone(window.observerReceipts), gestures: structuredClone(window.observerGestures),
      guard: { intact: window.observerGuard.intact(), calls: [...window.observerGuard.calls] },
      review: (() => {
        const dialog = document.querySelector('dialog[open]');
        const apply = [...(dialog?.querySelectorAll('button') ?? [])].find(e => e.textContent.trim() === 'Apply import');
        const rect = e => { const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height }; };
        return { sameNode: Boolean(dialog && dialog === window.fixedReviewNode),
          focusInside: Boolean(dialog?.contains(document.activeElement)),
          applyEnabled: Boolean(apply && !apply.disabled), viewport: { width: innerWidth, height: innerHeight },
          notices: [...(dialog?.querySelectorAll('[role="status"],[role="alert"]') ?? [])].map(e => {
            const b = e.getBoundingClientRect();
            const hit = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
            return { role: e.getAttribute('role'), text: e.textContent, rect: rect(e),
              focus: document.activeElement === e, hitOwned: hit === e || e.contains(hit) };
          }) };
      })() })) };
}
try {
  for (const arm of fixtures.cases) {
    if (overallExpired || Date.now() >= deadlineAt) throw Error('Overall cap reached');
    const record = current = { id: arm.id, states: [], blockedRequests: [], errors: [], dialogs: [] };
    report.cases.push(record);
    const directory = path.join(temporary, arm.id);
    record.profilePath = path.join(directory, 'profile'); record.ownedDirectory = directory;
    await fs.mkdir(directory);
    record.startedAt = Date.now();
    const caseDeadlineAt = record.startedAt + protocol.limits.caseMs;
    const timer = setTimeout(() => { record.caseExpired = true; void context?.close().catch(() => {}); }, protocol.limits.caseMs);
    let manager, peer, worker;
    try {
      // Publish exact owned profile and bounds in raw before launching.
      record.bounds = { ...protocol.limits, caseDeadlineAt, deadlineAt }; await save();
      const budget = remainingLaunchBudget({ now: Date.now(), caseDeadlineAt, overallDeadlineAt: deadlineAt });
      if (!budget) throw Error('No launch budget');
      record.launchStartedAt = Date.now();
      context = await chromium.launchPersistentContext(record.profilePath, { headless: true, executablePath: release.executable,
        timeout: budget, permissions: [], viewport: { width: 1280, height: 900 },
        args: [`--disable-extensions-except=${release.dist}`, `--load-extension=${release.dist}`] });
      record.contextAssigned = true;
      await registerAndCheckLaunch(context, record, { now: Date.now, caseDeadlineAt, overallDeadlineAt: deadlineAt,
        caseExpired: () => Boolean(record.caseExpired), overallExpired: () => overallExpired }, closeOwned);
      await installObservers(context);
      worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker', { timeout: 10000 });
      const origin = 'chrome-extension://' + new URL(worker.url()).host;
      await context.route('**/*', route => {
        if (route.request().url().startsWith(origin + '/')) return route.continue();
        record.blockedRequests.push(route.request().url()); return route.abort();
      });
      async function page(name) {
        const tab = await context.newPage(); tab.setDefaultTimeout(protocol.limits.operationMs);
        tab.on('pageerror', error => record.errors.push({ name, error: String(error) }));
        tab.on('dialog', async dialog => { record.dialogs.push({ name, type: dialog.type(), message: dialog.message() }); await dialog.dismiss(); });
        await tab.goto(origin + '/' + release.optionsPage); await tab.getByLabel('Prompt title', { exact: true }).waitFor();
        record[name + 'Guard'] = await guardPreflight(tab); return tab;
      }
      peer = await page('peer'); await send(peer, { type: 'PROMPTS_LIST' });
      await send(peer, { type: 'PROMPTS_REPLACE_ALL', prompts: [fixtures.incumbent] });
      await send(peer, { type: 'SETTINGS_SAVE', settings: fixtures.settings });
      await peer.evaluate(({ key, value }) => chrome.storage.local.set({ [key]: value }), { key: safetyKey, value: earlierRecovery });
      manager = await page('importer');
      await manager.waitForFunction(title => document.querySelector('[aria-label="Prompt title"]')?.value === title, fixtures.incumbent.title);
      record.before = await snapshot(manager, peer, 'earlier-recovery-before'); record.states.push(record.before);
      record.setupChecks = setupChecks(fixtures, record.before, earlierRecovery);
      if (!Object.values(record.setupChecks).every(Boolean)) throw Error('Exact setup mismatch');
      await manager.evaluate(() => {
        window.observerReceipts = []; window.observerGestures = []; window.lateFiles = [];
        const native = File.prototype.text;
        File.prototype.text = function (...args) {
          const entry = { name: this.name, size: this.size }; window.lateFiles.push(entry);
          return native.apply(this, args).then(text => { entry.text = text; entry.complete = true; return text; });
        };
      });
      await manager.locator('input[type=file]').setInputFiles({ name: 'eligible.json', mimeType: 'application/json', buffer: backupBytes });
      await manager.locator('dialog[open]').waitFor();
      await manager.getByRole('button', { name: /^Merge safely/ }).click();
      await settle(manager);
      record.preview = await snapshot(manager, peer, 'eligible-preview'); record.states.push(record.preview);
      record.fileReads = await manager.evaluate(() => structuredClone(window.lateFiles));
      if (record.fileReads.length !== 1 || record.fileReads[0].text !== backupBytes.toString('utf8') || !record.fileReads[0].complete) throw Error('Real File read mismatch');
      await manager.evaluate(() => { window.observerReceipts = []; window.observerGestures = []; });
      {
        await worker.evaluate(failNotification => {
          const nativeSet = chrome.storage.local.set.bind(chrome.storage.local);
          const probe = globalThis.lateOutcome = { transactions: [], excludedTransactions: [], triggered: 0,
            observerFaults: [], notifications: [], hookedMethods: [] };
          const transactions = new WeakMap(), completion = new WeakMap(), originals = new Map();
          probe.restore = () => {
            chrome.storage.local.set = nativeSet;
            for (const [method, descriptor] of originals) Object.defineProperty(IDBObjectStore.prototype, method, descriptor);
          };
          function observe(store) {
            const tx = store.transaction;
            if (tx.db.name !== 'PromptDeckDB' || tx.mode !== 'readwrite' || ![...tx.objectStoreNames].includes('prompts')) return null;
            if (transactions.has(tx)) return transactions.get(tx);
            const entry = { stores: [...tx.objectStoreNames], startedAt: Date.now(), operations: [] };
            transactions.set(tx, entry);
            const authoritative = entry.stores.length === 1 && entry.stores[0] === 'prompts';
            (authoritative ? probe.transactions : probe.excludedTransactions).push(entry);
            completion.set(entry, new Promise(resolve => {
              tx.addEventListener('complete', event => {
                entry.completedAt = Date.now(); entry.trusted = event.isTrusted; resolve();
              }, true);
              tx.addEventListener('abort', event => {
                entry.aborted = true; entry.abortedAt = Date.now(); entry.abortTrusted = event.isTrusted; resolve();
              }, true);
            }));
            return entry;
          }
          for (const method of ['getAllRecords', 'getAll', 'openCursor', 'get', 'clear', 'put', 'add']) {
            const descriptor = Object.getOwnPropertyDescriptor(IDBObjectStore.prototype, method);
            if (typeof descriptor?.value !== 'function') continue;
            originals.set(method, descriptor); probe.hookedMethods.push(method);
            Object.defineProperty(IDBObjectStore.prototype, method, { ...descriptor, value: function (...args) {
              const entry = observe(this);
              const operation = entry ? { method, store: this.name, at: Date.now(),
                ...(['put', 'add'].includes(method) ? { id: args[0]?.id } : {}) } : null;
              if (operation) entry.operations.push(operation);
              const request = descriptor.value.apply(this, args);
              if (operation) {
                operation.returned = true;
                request.addEventListener('success', event => { operation.successTrusted = event.isTrusted; }, true);
                request.addEventListener('error', event => { operation.errorTrusted = event.isTrusted; operation.errorName = request.error?.name; }, true);
              }
              return request;
            } });
          }
          async function rejectAfterCompletion(items, args) {
            const [entry] = probe.transactions;
            let timer;
            if (entry) {
              try {
                await Promise.race([completion.get(entry), new Promise(resolve => {
                  timer = setTimeout(resolve, 500);
                })]);
              } finally { clearTimeout(timer); }
            }
            const committed = probe.transactions.length === 1 && entry?.trusted === true &&
              Boolean(entry.completedAt) && !entry.aborted;
            if (!committed) {
              probe.observerFaults.push('Import notification without one observed authoritative trusted commit');
              return nativeSet(items, ...args);
            }
            probe.triggered++; probe.notificationAt = Date.now();
            throw Error('Synthetic notification failure after database commit');
          }
          chrome.storage.local.set = (items, ...args) => {
            if (Object.hasOwn(items, 'promptdeck.state')) {
              const reason = items['promptdeck.state']?.reason;
              probe.notifications.push({ reason, at: Date.now() });
              if (failNotification && reason === 'import' && !probe.injectionRequested) {
                probe.injectionRequested = true;
                return rejectAfterCompletion(items, args);
              }
            }
            return nativeSet(items, ...args);
          };
        }, arm.id === 'notification-after-commit');
      }
      if (arm.id === 'lost-successful-reply') {
        await manager.evaluate(() => {
          const native = chrome.runtime.sendMessage.bind(chrome.runtime);
          const probe = window.lateOutcome = { requests: 0, replies: [] };
          chrome.runtime.sendMessage = (message, ...args) => {
            if (message.type !== 'PROMPTS_REPLACE_ALL' || probe.requests++) return native(message, ...args);
            const callback = typeof args.at(-1) === 'function' ? args.pop() : null;
            const hide = response => {
              probe.replies.push(structuredClone(response));
              if (!response?.ok) throw Error('Observer fault: response was not successful');
              probe.hiddenAt = Date.now();
              if (!callback) throw Error('The message port closed before a response was received.');
              const descriptor = Object.getOwnPropertyDescriptor(chrome.runtime, 'lastError');
              Object.defineProperty(chrome.runtime, 'lastError', { configurable: true, get: () => ({ message: 'The message port closed before a response was received.' }) });
              try { callback(undefined); } finally {
                if (descriptor) Object.defineProperty(chrome.runtime, 'lastError', descriptor); else delete chrome.runtime.lastError;
              }
            };
            if (callback) return native(message, ...args, hide);
            return native(message, ...args).then(hide);
          };
        });
      } else if (arm.id === 'stale-preview') {
        // A real concurrent Save after the preview, with no direct persistence shortcut.
        await peer.evaluate(() => { window.observerReceipts = []; });
        await peer.getByRole('button', { name: 'New prompt', exact: true }).click();
        await peer.getByLabel('Prompt title', { exact: true }).fill('Late concurrent prompt');
        await peer.getByLabel('Command', { exact: true }).fill('late-concurrent');
        await peer.getByLabel('Prompt content', { exact: true }).fill('CONCURRENT SAVE EXACT');
        await peer.getByRole('button', { name: 'Save', exact: true }).click();
        await peer.getByText('Saved locally', { exact: true }).first().waitFor();
        record.concurrent = await snapshot(manager, peer, 'real-save-after-preview'); record.states.push(record.concurrent);
        record.concurrentReceipts = await peer.evaluate(() => structuredClone(window.observerReceipts));
      }
      if (arm.id === 'stale-preview') await worker.evaluate(() => { globalThis.lateOutcome.transactions = []; });
      await manager.evaluate(() => {
        window.fixedReviewNode = document.querySelector('dialog[open]');
        window.fixedReviewTextBeforeApply = window.fixedReviewNode?.innerText;
      });
      record.applyStartedAt = Date.now();
      await manager.getByRole('button', { name: 'Apply import', exact: true }).click();
      const outcomeText = arm.id === 'notification-after-commit' ? 'Prompts were imported, but settings or the manager could not be refreshed.' :
        arm.id === 'lost-successful-reply' ? 'The import outcome could not be confirmed.' : 'Review the refreshed import preview before applying.';
      await manager.waitForFunction(() => {
        const replied = window.observerReceipts.some(item => item.message.type === 'PROMPTS_REPLACE_ALL' && Object.hasOwn(item, 'reply'));
        if (!replied) return false;
        const dialog = document.querySelector('dialog[open]');
        if (!dialog) return true;
        const apply = [...dialog.querySelectorAll('button')].find(button => button.textContent.trim() === 'Apply import');
        return dialog === window.fixedReviewNode && dialog.innerText !== window.fixedReviewTextBeforeApply &&
          Boolean(apply && !apply.disabled) && dialog.getAttribute('aria-busy') !== 'true';
      });
      await settle(manager);
      record.after = await snapshot(manager, peer, 'settled-no-replay'); record.afterAt = Date.now(); record.states.push(record.after);
      record.workerTrace = await worker.evaluate(() => {
        const probe = globalThis.lateOutcome; probe.restore(); return { transactions: probe.transactions, excludedTransactions: probe.excludedTransactions, triggered: probe.triggered, notificationAt: probe.notificationAt, observerFaults: probe.observerFaults, notifications: probe.notifications, hookedMethods: probe.hookedMethods };
      });
      if (arm.id === 'notification-after-commit') record.injection = record.workerTrace;
      if (arm.id === 'lost-successful-reply') record.injection = await manager.evaluate(() => structuredClone(window.lateOutcome));
      const fresh = await page('fresh');
      await fresh.waitForFunction(() => window.observerReceipts.some(item => item.message.type === 'PROMPTS_LIST' && item.reply?.ok));
      await settle(fresh);
      record.fresh = await snapshot(fresh, peer, 'fresh-manager-read'); record.states.push(record.fresh);
      record.freshEditor = await fresh.getByLabel('Prompt title', { exact: true }).inputValue();
      const after = record.after, writes = after.ui.receipts.filter(item => item.message.type === 'PROMPTS_REPLACE_ALL');
      const expected = arm.id === 'stale-preview' ? record.concurrent.prompts : [fixtures.incumbent, fixtures.validNew];
      const sorted = rows => [...rows].sort((a, b) => a.id.localeCompare(b.id));
      const recovery = JSON.parse(after.storage[safetyKey]);
      const expectedRecovery = arm.id === 'stale-preview' ? record.concurrent.prompts : record.before.prompts;
      const expectedRecoveryEnvelope = { kind: 'promptdeck.backup', schemaVersion: 1, appVersion: '0.1.0', exportedAt: recovery.exportedAt,
        data: { prompts: expectedRecovery, settings: fixtures.settings } };
      const authoritativeOperations = record.workerTrace.transactions.flatMap(tx => tx.operations);
      const mutations = authoritativeOperations.filter(operation => ['clear', 'put', 'add'].includes(operation.method));
      record.checks = {
        oneTrustedApply: after.ui.gestures.filter(item => item.type === 'click' && item.trusted && item.label?.trim() === 'Apply import').length === 1,
        oneReplacementOnly: writes.length === 1,
        exactExpectedSnapshot: equal(writes[0]?.message.expectedPrompts, record.before.prompts),
        exactEligibleSubmission: equal(sorted(writes[0]?.message.prompts ?? []), sorted([fixtures.incumbent, fixtures.validNew])),
        exactDurableRecords: equal(sorted(after.prompts), sorted(expected)) && equal(sorted(after.raw.prompts), sorted(expectedStoredPrompts(expected))),
        exactUnchangedSettings: equal(after.settings, fixtures.settings) && equal(after.storage['promptdeck.settings'], fixtures.settings),
        exactActualImportTransaction: record.workerTrace.transactions.length === 1 && equal(record.workerTrace.transactions[0].stores, ['prompts']) && (arm.id === 'stale-preview' ? record.workerTrace.transactions[0].aborted === true && record.workerTrace.transactions[0].abortTrusted === true && !record.workerTrace.transactions[0].completedAt : record.workerTrace.transactions[0].trusted === true && Boolean(record.workerTrace.transactions[0].completedAt)),
        actualOperationAuthority: record.workerTrace.observerFaults.length === 0 && authoritativeOperations.length > 0 &&
          authoritativeOperations.every(operation => operation.store === 'prompts' && operation.returned === true) &&
          (arm.id === 'stale-preview' ? mutations.length === 0 :
            mutations.length === 3 && mutations.filter(operation => operation.method === 'clear').length === 1 &&
            equal(mutations.filter(operation => operation.method === 'put').map(operation => operation.id).sort(), [fixtures.incumbent.id, fixtures.validNew.id].sort()) &&
            mutations.every(operation => operation.successTrusted === true)),
        noSettingsWrite: !after.ui.receipts.some(item => item.message.type === 'SETTINGS_SAVE'),
        earlierToFreshRecovery: after.storage[safetyKey] !== earlierRecovery && after.storage[safetyKey] === JSON.stringify(expectedRecoveryEnvelope, null, 2) && equal(recovery, expectedRecoveryEnvelope) &&
          Date.parse(recovery.exportedAt) >= record.applyStartedAt && Date.parse(recovery.exportedAt) <= record.afterAt,
        freshManagerReadsExactRecords: equal(sorted(record.fresh.prompts), sorted(expected)) && equal(sorted(record.fresh.raw.prompts), sorted(expectedStoredPrompts(expected))) && equal(record.fresh.settings, fixtures.settings) && record.fresh.storage[safetyKey] === after.storage[safetyKey] && expected.some(prompt => prompt.title === record.freshEditor),
        guardsAndErrors: record.blockedRequests.length === 0 && record.errors.length === 0 && record.dialogs.length === 0 && record.states.every(state => state.ui.guard.intact && state.ui.guard.calls.length === 0),
        truthfulOutcome: after.ui.text.includes(outcomeText) && !after.ui.text.includes('Import complete:'),
        noReplayAfterFreshRead: (await manager.evaluate(() => window.observerReceipts.filter(item => item.message.type === 'PROMPTS_REPLACE_ALL').length)) === 1
      };
      if (arm.id === 'notification-after-commit') {
        record.checks.exactKnownAppliedMarker = writes[0]?.reply?.ok === false && writes[0]?.reply?.error === 'Prompts were imported, but local change notification failed. Reload the manager before another import.';
        record.checks.oneCommittedTransactionBeforeNotification = record.injection.triggered === 1 && record.injection.transactions.length === 1 &&
          record.injection.transactions[0].trusted === true && record.injection.transactions[0].completedAt <= record.injection.notificationAt && !record.injection.transactions[0].aborted;
      } else if (arm.id === 'lost-successful-reply') {
        record.checks.oneHiddenActualSuccess = record.injection.requests === 1 && record.injection.replies.length === 1 && record.injection.replies[0]?.ok === true;
        record.checks.uncertainNotKnownApplied = !after.ui.text.includes('Prompts were imported, but settings');
      } else {
        record.checks.exactStaleMarker = writes[0]?.reply?.ok === false && writes[0]?.reply?.error === 'The local prompt library changed. Review the refreshed import preview before applying.';
        record.checks.exactOneRealConcurrentSave = record.concurrentReceipts.filter(item => item.message.type === 'PROMPTS_SAVE' && item.reply?.ok === true).length === 1 &&
          record.concurrent.prompts.length === 2 && record.concurrent.prompts.some(p => p.command === '/late-concurrent' && p.versions.length === 1 && p.versions[0].content === 'CONCURRENT SAVE EXACT');
        record.checks.refreshedPreviewRetained = after.ui.dialog?.includes('Review the refreshed import preview') === true;
      }
      record.assessment = { pass: Object.values(record.checks).every(Boolean), checks: record.checks };
    } catch (error) {
      record.failure = String(error.stack ?? error);
      if (manager && peer && context) try { record.states.push(await snapshot(manager, peer, 'first-fault')); } catch (fault) { record.snapshotFailure = String(fault); }
    } finally {
      clearTimeout(timer);
      try { if (worker) await worker.evaluate(() => globalThis.lateOutcome?.restore()); } catch (error) { record.restoreFailure = String(error); }
      try { await closeOwned(); } catch (error) { record.cleanupError = String(error); }
      if (record.contextAssigned && record.closed && record.closeEvent && !context) {
        await fs.rm(directory, { recursive: true, force: true });
        record.profileRemoved = await fs.stat(directory).then(() => false, error => { if (error.code === 'ENOENT') return true; throw error; });
      } else record.profilePreservedForExternalPostPidQuiescence = true;
      record.cleanupCompletedAt = Date.now();
      record.elapsedMs = record.cleanupCompletedAt - record.startedAt;
      record.overallElapsedMs = record.cleanupCompletedAt - startedAt;
      record.caseExpired ||= record.cleanupCompletedAt >= caseDeadlineAt;
      record.overallExpired = overallExpired || record.cleanupCompletedAt >= deadlineAt;
      record.cleanupValid = record.contextAssigned === true && record.closed === true && record.closeEvent === true &&
        record.profileRemoved === true && !context && !record.cleanupError && !record.restoreFailure && !record.caseExpired && !record.overallExpired;
      if (record.checks) {
        record.checks.actualCleanupAndDeadlines = record.cleanupValid;
        record.assessment = { pass: Object.values(record.checks).every(Boolean), checks: record.checks };
      }
      await save();
    }
    if (!record.cleanupValid || record.failure || record.cleanupError || !record.profileRemoved) throw Error('First incomplete observation retained; no retry');
  }
  report.outcome = report.cases.every(record => record.assessment?.pass) ? 'pass' : 'complete-product-gate-failure';
  if (report.outcome !== 'pass') process.exitCode = 1;
} catch (error) { report.outcome = 'inconclusive-first-sequence-stopped'; report.failure = String(error.stack ?? error); process.exitCode = 1; }
finally {
  clearTimeout(watchdog);
  try { await closeOwned(); } catch (error) { report.cleanup.error = String(error); }
  const pending = report.cases.filter(record => record.profilePath && !record.profileRemoved).map(record => record.profilePath);
  if (!context && pending.length === 0) {
    await fs.rm(temporary, { recursive: true, force: true });
    report.cleanup.ownedProfilesRemoved = await fs.stat(temporary).then(() => false, error => { if (error.code === 'ENOENT') return true; throw error; });
  }
  else { report.cleanup.preservedRoot = temporary; report.cleanup.externalPostPidQuiescencePaths = pending; }
  report.cleanup.completedAt = Date.now(); report.cleanup.overallElapsedMs = report.cleanup.completedAt - startedAt;
  if (report.cleanup.error || !report.cleanup.ownedProfilesRemoved || report.cases.some(record => !record.cleanupValid)) { report.outcome = 'inconclusive-cleanup'; process.exitCode = 1; }
  if (overallExpired || report.cleanup.completedAt >= deadlineAt) { report.outcome = 'inconclusive-overall-cap'; process.exitCode = 1; }
  await save();
}
console.log(JSON.stringify({ outcome: report.outcome, cases: report.cases.map(record => ({ id: record.id, assessment: record.assessment })), cleanup: report.cleanup }));
