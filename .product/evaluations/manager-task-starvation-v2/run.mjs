// Synthetic timing observer; original metric implementation imported unchanged. No launch until separately committed freeze and explicit release.
import fs from 'node:fs/promises';
import path from 'node:path';
import { isDeepStrictEqual as equal } from 'node:util';
import { chromium } from 'playwright-core';
import { released } from './release.mjs';
import { compactProbe, editorProbe } from '../large-library-selection-preflight-v1/probe.mjs';
import { setupChecks } from '../large-library-selection-preflight-v1/gates.mjs';
import { collectTiming, timingChecks } from './timing.mjs';
import { decision } from '../manager-task-starvation-v1/observer.mjs';
import { installObservers } from '../large-library-selection-preflight-v1/observers.mjs';
import { makeLibrary } from '../sidebar-rendering-v1/fixtures.mjs';
import { expectedStoredPrompts } from '../popup-library-readiness-discovery-v1/fixture-identity.mjs';
import { remainingLaunchBudget, registerAndCheckLaunch } from '../popup-library-readiness-discovery-v1/launch-budget.mjs';
import { guardPreflight, settle, selectCommand } from '../dirty-saved-new-discovery-v1/helpers.mjs';
const [releasePath, output, parent] = process.argv.slice(2);
if (!releasePath || !output || !parent) throw Error('RELEASE_JSON NEW_JSON OWNED_PROFILE_PARENT required');
const release = await released(releasePath);
const protocol = JSON.parse(await fs.readFile(new URL('./protocol.json', import.meta.url)));
const ownedParent = await fs.realpath(parent);
if (path.dirname(ownedParent) !== await fs.realpath('/tmp') || !path.basename(ownedParent).startsWith('promptdeck-owned-') ||
    (await fs.readdir(ownedParent)).length) throw Error('Empty externally owned canonical temporary parent required');
const reserved = await fs.open(output, 'wx', 0o600); await reserved.close();
const report = { kind: protocol.kind, release, cases: [], outcome: 'incomplete', timingSamples: true };
report.launch = { headless: true, permissions: [], viewport: protocol.viewport, colorScheme: 'light',
  args: ['--disable-extensions-except=${SOURCE}/dist', '--load-extension=${SOURCE}/dist'], nominalIntervalMs: protocol.intervalMs };
const deadline = Date.now() + protocol.limits.overallMs;
let context, current, overallExpired = false;
async function save() {
  const bytes = JSON.stringify(report, null, 2) + '\n';
  if (Buffer.byteLength(bytes) > protocol.limits.rawBytes) throw Error('Raw receipt exceeds 1 MiB');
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
const watchdog = setTimeout(() => { overallExpired = true; void context?.close().catch(() => {}); }, protocol.limits.overallMs);
try {
  for (const [index, size] of protocol.runOrder.entries()) {
    if (overallExpired || Date.now() >= deadline) throw Error('Overall cap');
    const record = current = { id: `${index + 1}-${size}`, size, errors: [], blockedRequests: [], dialogs: [], phase: 'reserved' };
    report.cases.push(record);
    Object.defineProperty(record, 'profilePath', { value: path.join(ownedParent, `pd100-${index + 1}-${size}`), enumerable: true });
    await fs.mkdir(record.profilePath); await save(); // Immutable external ownership published BEFORE launch.
    const caseDeadline = Date.now() + protocol.limits.caseMs;
    const timer = setTimeout(() => { record.caseExpired = true; void context?.close().catch(() => {}); }, protocol.limits.caseMs);
    let page, expected, target;
    try {
      const library = makeLibrary(size, protocol.minimumCharacters);
      record.expectedCommands = [...library].sort((a, b) => a.title.localeCompare(b.title)).map(prompt => prompt.command);
      target = library.find(prompt => prompt.id === protocol.targetId);
      expected = await compactProbe({ expected: { prompts: library,
        native: { prompts: expectedStoredPrompts(library), meta: [{ key: 'seeded', value: true }], version: 1, stores: ['meta', 'prompts'] },
        settings: {}, storage: {} }, targetId: protocol.targetId });
      delete expected.target; record.expected = expected;
      const budget = remainingLaunchBudget({ now: Date.now(), caseDeadlineAt: caseDeadline, overallDeadlineAt: deadline });
      if (!budget) throw Error('No launch budget');
      context = await chromium.launchPersistentContext(record.profilePath, { headless: true, executablePath: release.executable,
        timeout: budget, permissions: [], viewport: protocol.viewport, colorScheme: 'light',
        args: [`--disable-extensions-except=${release.dist}`, `--load-extension=${release.dist}`] });
      record.contextAssigned = true;
      record.browserVersion = context.browser()?.version() ?? null;
      await registerAndCheckLaunch(context, record, { now: Date.now, caseDeadlineAt: caseDeadline, overallDeadlineAt: deadline,
        caseExpired: () => Boolean(record.caseExpired), overallExpired: () => overallExpired }, closeOwned);
      await installObservers(context);
      const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker', { timeout: 5000 });
      const origin = 'chrome-extension://' + new URL(worker.url()).host;
      await context.route('**/*', route => {
        if (route.request().url().startsWith(origin + '/')) return route.continue();
        record.blockedRequests.push(route.request().url()); return route.abort();
      });
      page = await context.newPage(); page.setDefaultTimeout(protocol.limits.operationMs);
      page.on('pageerror', error => record.errors.push(String(error)));
      page.on('dialog', async dialog => { record.dialogs.push({ type: dialog.type(), message: dialog.message() }); await dialog.dismiss(); });
      await page.goto(origin + '/' + release.optionsPage);
      await page.getByLabel('Prompt title', { exact: true }).waitFor();
      record.initialGuard = await guardPreflight(page);
      record.phase = 'seed'; await save();
      let seedTimer;
      try {
        record.seed = await Promise.race([page.evaluate(async prompts => {
          window.observerReceipts.length = 0;
          const reply = await chrome.runtime.sendMessage({ type: 'PROMPTS_REPLACE_ALL', prompts });
          const receipts = window.observerReceipts.filter(entry => entry.type === 'PROMPTS_REPLACE_ALL');
          return { ok: reply?.ok, error: reply?.error, requestCount: receipts.length,
            receiptCount: receipts.filter(entry => entry.received && entry.ok === true).length, count: receipts[0]?.count };
        }, library), new Promise((_, reject) => { seedTimer = setTimeout(() => reject(Error('Seed cap')), Math.min(protocol.limits.seedMs, caseDeadline - Date.now(), deadline - Date.now())); })]);
      } finally { clearTimeout(seedTimer); }
      if (!record.seed.ok) throw Error('Actual guarded seed refused: ' + record.seed.error);
      record.settings = await page.evaluate(async overrides => {
        const current = await chrome.runtime.sendMessage({ type: 'SETTINGS_GET' });
        if (!current?.ok) throw Error('Synthetic settings read failed');
        const settings = { ...current.data, ...overrides };
        const saved = await chrome.runtime.sendMessage({ type: 'SETTINGS_SAVE', settings });
        if (!saved?.ok) throw Error('Synthetic settings write failed');
        return settings;
      }, protocol.syntheticSettings);
      await page.reload(); await page.getByLabel('Prompt title', { exact: true }).waitFor(); await settle(page);
      // Capture raw automatic editor BEFORE any equality predicate or expected-value wait.
      record.automatic = await page.evaluate(editorProbe); await save();
      record.reloadedGuard = await guardPreflight(page);
      const achieved = await page.evaluate(() => chrome.runtime.sendMessage({ type: 'SETTINGS_GET' }));
      record.achievedSettings = achieved?.data;
      record.settingsReadAcknowledged = achieved?.ok === true;
      record.syntheticSettingsVerified = record.settingsReadAcknowledged && equal(record.achievedSettings, record.settings) &&
        Object.entries(protocol.syntheticSettings).every(([key, value]) => equal(record.achievedSettings?.[key], value));
      if (!record.syntheticSettingsVerified) throw Error('Actual post-reload synthetic settings mismatch');
      if (typeof record.browserVersion !== 'string' || !record.browserVersion.length) throw Error('Actual browser version unavailable');
      const before = await page.evaluate(compactProbe, { targetId: protocol.targetId });
      record.completeSelectedRecord = before.target; delete before.target; record.before = before;
      if (before.publicOwnShapeSha256 !== expected.publicOwnShapeSha256 || before.nativeOwnShapeSha256 !== expected.nativeOwnShapeSha256 ||
          before.commandTokensSha256 !== expected.commandTokensSha256) throw Error('Actual seeded record/index integrity prediction failed');
      record.phase = 'select'; await selectCommand(page, target.command); await settle(page);
      record.selected = await page.evaluate(editorProbe); await save();
      // Capture first; an actual truncation remains a failing observation, never a setup retry.
      if (record.selected.title !== target.title || record.selected.command !== target.command.slice(1) || record.selected.body !== target.versions[0].content) throw Error('Actual editor delivery prediction failed');
      record.phase = 'zero-query'; await page.getByLabel('Search prompts', { exact: true }).fill(protocol.missingQuery); await settle(page);
      record.zeroQuery = await page.evaluate(editorProbe); await save();
      const after = await page.evaluate(compactProbe, { targetId: protocol.targetId }); delete after.target; record.after = after;
      record.receipts = await page.evaluate(() => structuredClone(window.observerReceipts));
      // All full-data setup gates are checked before installing any timing interval.
      const setup = setupChecks(record, expected, target, protocol.missingQuery);
      delete setup.closedOwnedContext;
      setup.syntheticSettingsVerified = record.syntheticSettingsVerified === true;
      setup.actualBrowserVersion = typeof record.browserVersion === 'string' && record.browserVersion.length > 0;
      if (!Object.values(setup).every(Boolean)) throw Error('Exact setup gates failed before timing');
      record.phase = 'timing'; await save();
      await collectTiming(page, protocol, record, save);
      record.selectedAfter = await page.evaluate(editorProbe);
      const final = await page.evaluate(compactProbe, { targetId: protocol.targetId });
      record.completeFinalRecord = final.target; delete final.target; record.final = final;
      record.receipts = await page.evaluate(() => structuredClone(window.observerReceipts));
      record.phase = 'observed';
    } catch (error) {
      record.failure = String(error);
      if (page && !page.isClosed()) {
        try { record.faultEditor = await page.evaluate(editorProbe);
          record.faultTiming = await page.evaluate(() => {
            const state = window.__taskGap;
            if (!state) return null;
            clearInterval(state.interval);
            return { ticks: state.ticks, input: state.input, rowsReady: state.rowsReady, twoRaf: state.twoRaf, error: state.error, visibilityChanges: state.visibilityChanges };
          }); } catch (fault) { record.faultCaptureError = String(fault); }
      }
    } finally {
      try { await closeOwned(); } catch (error) { record.cleanupError = String(error); }
      clearTimeout(timer);
      // An undefined launch result NEVER proves profile cleanup or permits local deletion.
      if (record.contextAssigned && record.closed && record.closeEvent) {
        await fs.rm(record.profilePath, { recursive: true }); record.profileRemoved = true;
      }
      record.caseExpired ||= Date.now() >= caseDeadline;
      overallExpired ||= Date.now() >= deadline;
      record.overallExpired = overallExpired;
      record.checks = expected && target ? setupChecks(record, expected, target, protocol.missingQuery) : {};
      record.checks.syntheticSettingsVerified = record.syntheticSettingsVerified === true;
      record.checks.actualBrowserVersion = typeof record.browserVersion === 'string' && record.browserVersion.length > 0;
      if (expected && target) Object.assign(record.checks, timingChecks(record, protocol, target));
      record.complete = !record.failure && !record.cleanupError && Object.values(record.checks).length > 0 && Object.values(record.checks).every(Boolean);
      await save();
    }
    if (!record.complete) throw Error('First incomplete setup stops; preserve raw outcome and owned path');
  }
  overallExpired ||= Date.now() >= deadline;
  if (overallExpired) throw Error('Overall cap after final cleanup');
  report.decision = decision(report.cases.map(record => ({ ...record, valid: record.complete })), protocol.decision);
  report.outcome = 'observed-awaiting-external-containment';
} catch (error) { report.failure = String(error); process.exitCode = 1; }
finally { clearTimeout(watchdog); report.overallExpired = overallExpired; await save(); }
