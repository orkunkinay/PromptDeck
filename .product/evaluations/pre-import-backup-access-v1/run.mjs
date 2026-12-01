import { chromium } from 'playwright-core';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';

const [distArg, revision, output] = process.argv.slice(2);
if (!output) throw Error('Usage: run.mjs DIST FULL_REVISION OUTPUT');
const dist = resolve(distArg), here = dirname(fileURLToPath(import.meta.url));
const runnerBytes = await readFile(fileURLToPath(import.meta.url));
const scenarioBytes = await readFile(resolve(here, 'scenarios.json'));
const scenarios = JSON.parse(scenarioBytes), results = [];
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const key = 'promptdeck:last-pre-import-backup';
const actionName = 'Download pre-import backup';
const temporary = await mkdtemp(resolve(tmpdir(), 'pd-pre-import-access-'));
const pause = milliseconds => new Promise(done => setTimeout(done, milliseconds));
let context;
try {
  context = await chromium.launchPersistentContext(temporary, { headless: true, executablePath: chromium.executablePath(), acceptDownloads: true,
    viewport: { width: 1280, height: 900 }, args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`] });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
  const url = `chrome-extension://${new URL(worker.url()).host}/src/options/index.html`;
  async function manager() {
    const page = await context.newPage(); page.setDefaultTimeout(5000);
    await page.addInitScript(() => {
      const key = 'promptdeck:last-pre-import-backup';
      const nativeGet = chrome.storage.local.get.bind(chrome.storage.local);
      const nativeBytes = chrome.storage.local.getBytesInUse.bind(chrome.storage.local);
      const nativeSet = chrome.storage.local.set.bind(chrome.storage.local);
      const nativeRemove = chrome.storage.local.remove.bind(chrome.storage.local);
      const nativeMessage = chrome.runtime.sendMessage.bind(chrome.runtime);
      const includesKey = query => query == null || query === key || Array.isArray(query) && query.includes(key) || typeof query === 'object' && Object.hasOwn(query, key);
      window.backupAccessProbe = { nativeGet, nativeSet, nativeRemove, nativeMessage, payloadReads: [], presenceReads: [], hold: false, held: 0, release: null, writes: [] };
      chrome.storage.local.getBytesInUse = (query, ...args) => {
        if (includesKey(query)) window.backupAccessProbe.presenceReads.push(query);
        return nativeBytes(query, ...args);
      };
      chrome.storage.local.get = (query, ...args) => {
        const probe = window.backupAccessProbe;
        if (includesKey(query)) {
          probe.payloadReads.push(query ?? null);
          if (probe.hold) {
            probe.hold = false; probe.held++;
            if (typeof args.at(-1) === 'function') { probe.release = () => nativeGet(query, ...args); return; }
            return new Promise(resolve => { probe.release = () => resolve(nativeGet(query, ...args)); });
          }
        }
        return nativeGet(query, ...args);
      };
      chrome.runtime.sendMessage = (message, ...args) => {
        if (['PROMPTS_SAVE', 'PROMPTS_DELETE', 'PROMPTS_REPLACE_ALL', 'SETTINGS_SAVE'].includes(message.type)) window.backupAccessProbe.writes.push(message.type);
        return nativeMessage(message, ...args);
      };
    });
    await page.goto(url); await page.getByLabel('Prompt title', { exact: true }).waitFor();
    return page;
  }
  const page = await manager();
  const send = async message => {
    const reply = await page.evaluate(message => window.backupAccessProbe.nativeMessage(message), message);
    if (!reply.ok) throw Error(JSON.stringify(reply));
    return reply.data;
  };
  const state = async () => ({ prompts: await send({ type: 'PROMPTS_LIST' }), settings: await send({ type: 'SETTINGS_GET' }) });
  const slot = p => p.evaluate(async key => (await window.backupAccessProbe.nativeGet(key))[key] ?? null, key);
  const setSlot = value => page.evaluate(({ key, value }) => window.backupAccessProbe.nativeSet({ [key]: value }), { key, value });
  const removeSlot = () => page.evaluate(key => window.backupAccessProbe.nativeRemove(key), key);
  const metrics = p => p.evaluate(() => ({ payloadReads: window.backupAccessProbe.payloadReads, presenceReads: window.backupAccessProbe.presenceReads, held: window.backupAccessProbe.held, writes: window.backupAccessProbe.writes }));
  const button = (p, name) => p.getByRole('button', { name, exact: true });
  const available = async p => await button(p, actionName).count() === 1 && await button(p, actionName).isVisible();
  const storageControl = await page.evaluate(async key => {
    const result = {};
    for (const callbackMode of [true, false]) {
      Object.assign(window.backupAccessProbe, { hold: true, held: 0, release: null });
      let callbackCount = 0;
      const pending = callbackMode
        ? new Promise(resolve => chrome.storage.local.get(key, response => { callbackCount++; resolve(response); }))
        : chrome.storage.local.get(key);
      window.backupAccessProbe.release();
      const response = await pending;
      result[callbackMode ? 'heldCallback' : 'heldPromise'] = window.backupAccessProbe.held === 1 && typeof response === 'object' && (callbackMode ? callbackCount === 1 : callbackCount === 0);
    }
    return result;
  }, key);
  if (!Object.values(storageControl).every(Boolean)) throw Error('Storage hold observer failed: ' + JSON.stringify(storageControl));
  const initial = await state(), seed = initial.prompts[0], timestamp = '2026-01-01T00:00:00.000Z';
  const fixture = (id, content) => ({ ...seed, id, title: 'Synthetic ' + id, command: '/' + id, aliases: [], tags: ['synthetic'], body: content,
    defaultVersionId: 'v2', versions: ['v1', 'v2'].map((version, index) => ({ ...seed.versions[0], id: version, promptId: id,
      label: 'Saved ' + version, content: index ? content : content + ' previous', changelog: 'History ' + index, isDefault: index === 1, createdAt: timestamp })),
    variables: { subject: { name: 'subject', required: true, inputKind: 'textarea', defaultValue: id } },
    variants: [{ id: id + '-variant', promptId: id, name: 'Short', suffix: 'short', content: 'Variant Ω ' + id, createdAt: timestamp, updatedAt: timestamp }],
    createdAt: timestamp, updatedAt: timestamp, useCount: 0, usageCount: 0, hostUseStats: {} });
  const a = fixture('before-import-a', 'A saved {{subject}} Ω\ntrailing \t\n'), b = fixture('after-import-b', 'B saved {{subject}} 🧪\n');
  const settingsA = { ...initial.settings, theme: 'dark', trigger: ';;', rememberVariableValues: false };
  const settingsB = { ...settingsA, theme: 'light', trigger: '!!' };
  const backupB = { kind: 'promptdeck.backup', schemaVersion: 1, appVersion: '0.1.0', exportedAt: timestamp, data: { prompts: [b], settings: settingsB } };
  async function preview(p, raw, name) {
    await p.locator('input[type="file"]').setInputFiles({ name, mimeType: 'application/json', buffer: Buffer.from(raw) });
    const dialog = p.getByRole('dialog'); await dialog.getByText(name, { exact: true }).waitFor();
    await dialog.getByRole('button', { name: /Replace all local data/ }).click();
    const disabledBeforeConfirmation = !await button(dialog, 'Apply import').isEnabled();
    await dialog.getByPlaceholder('REPLACE').fill('REPLACE');
    return { dialog, disabledBeforeConfirmation };
  }
  async function importReplace(raw, name = 'synthetic-b.json') {
    const pending = await preview(page, raw, name);
    await button(pending.dialog, 'Apply import').click();
    await page.getByText(/Import complete/).first().waitFor(); await pause(250);
    return { confirmationGuard: pending.disabledBeforeConfirmation, saved: await state() };
  }
  const downloads = [];
  page.on('download', download => downloads.push(download));
  async function collect(start) {
    const files = [];
    for (const download of downloads.slice(start)) {
      const bytes = await readFile(await download.path());
      files.push({ filename: download.suggestedFilename(), bytesBase64: bytes.toString('base64'), text: bytes.toString('utf8'), sha256: hash(bytes) });
    }
    return files;
  }
  async function downloadAction(name = actionName, keyboard = false) {
    if (!await button(page, name).count() || !await button(page, name).isVisible()) return [];
    const start = downloads.length;
    if (keyboard) { await button(page, name).focus(); await page.keyboard.press('Enter'); }
    else await button(page, name).click();
    await pause(350); return collect(start);
  }
  async function reset() {
    await page.setViewportSize({ width: 1280, height: 900 });
    await send({ type: 'PROMPTS_REPLACE_ALL', prompts: [a] }); await send({ type: 'SETTINGS_SAVE', settings: settingsA }); await removeSlot();
    await page.reload(); await page.getByLabel('Prompt title', { exact: true }).waitFor(); await pause(250);
  }
  const equalBytes = (files, raw) => files.length === 1 && files[0].bytesBase64 === Buffer.from(raw).toString('base64');
  const feedback = async () => {
    const alerts = page.getByRole('alert').filter({ hasText: /pre-import/i });
    for (const alert of await alerts.all()) {
      if (!await alert.isVisible()) continue;
      const bounds = await alert.boundingBox(), viewport = page.viewportSize();
      return { text: await alert.innerText(), visible: true, bounds, viewport,
        withinViewport: Boolean(bounds && viewport && bounds.x >= 0 && bounds.y >= 0 && bounds.x + bounds.width <= viewport.width + 0.5 && bounds.y + bounds.height <= viewport.height + 0.5) };
    }
    return { text: '', visible: false, bounds: null, viewport: page.viewportSize(), withinViewport: false };
  };
  for (const scenario of scenarios) {
    await reset(); const checks = {}, detail = { id: scenario.id, syntheticRace: scenario.kind === 'removed' };
    detail.startup = await metrics(page); checks.noStartupPayloadRead = detail.startup.payloadReads.length === 0;
    if (scenario.kind === 'absent') {
      checks.hiddenWhenAbsent = !await available(page);
      detail.current = await downloadAction('Export backup'); const saved = await state();
      checks.currentExportExact = detail.current.length === 1 && isDeepStrictEqual(JSON.parse(detail.current[0].text).data, saved);
      checks.exportDoesNotCreateCopy = await slot(page) === null;
    } else if (scenario.kind === 'replace' || scenario.kind === 'recover' || scenario.kind === 'keyboard') {
      detail.a = await state(); detail.import = await importReplace(JSON.stringify(backupB)); detail.raw = await slot(page);
      checks.replaceGuard = detail.import.confirmationGuard;
      checks.copyExactlyPreviousSavedState = typeof detail.raw === 'string' && isDeepStrictEqual(JSON.parse(detail.raw).data, detail.a);
      checks.actionAvailable = await available(page);
      if (scenario.kind === 'keyboard') {
        await page.setViewportSize({ width: 390, height: 900 });
        const disclosure = button(page, 'Workspace & backups'); await disclosure.focus(); await page.keyboard.press('Enter');
        checks.keyboardDisclosure = await disclosure.getAttribute('aria-expanded') === 'true';
      }
      detail.files = await downloadAction(actionName, scenario.kind === 'keyboard');
      checks.exactOriginalBytes = equalBytes(detail.files, detail.raw);
      checks.distinctFilename = detail.files.length === 1 && /pre.?import|before.?import/i.test(detail.files[0].filename) && /\.json$/i.test(detail.files[0].filename);
      checks.downloadReadOnly = isDeepStrictEqual(detail.import.saved, await state()) && await slot(page) === detail.raw;
      if (scenario.kind === 'replace') {
        detail.current = await downloadAction('Export backup'); checks.ordinaryExportStillB = detail.current.length === 1 && isDeepStrictEqual(JSON.parse(detail.current[0].text).data, detail.import.saved);
        const noncanonical = '\n \t' + ' '.repeat(256 * 1024) + detail.raw + '\r\n'; await setSlot(noncanonical);
        await page.reload(); await page.getByLabel('Prompt title', { exact: true }).waitFor(); await pause(250);
        detail.existingCopyStartup = await metrics(page); checks.noExistingPayloadStartupFetch = detail.existingCopyStartup.payloadReads.length === 0;
        detail.noncanonicalExpectedSha256 = hash(Buffer.from(noncanonical)); detail.noncanonicalByteLength = Buffer.byteLength(noncanonical);
        detail.noncanonicalFiles = await downloadAction(); checks.validWhitespaceBytesUnchanged = equalBytes(detail.noncanonicalFiles, noncanonical) && await slot(page) === noncanonical;
      } else if (scenario.kind === 'recover') {
        if (detail.files.length === 1) {
          const cancel = await preview(page, detail.files[0].text, 'downloaded-before-import.json'); await button(cancel.dialog, 'Cancel').last().click();
          checks.cancelReadOnly = isDeepStrictEqual(await state(), detail.import.saved);
          detail.recovery = await importReplace(detail.files[0].text, 'downloaded-before-import.json');
          checks.explicitRecoveryExactA = detail.recovery.confirmationGuard && isDeepStrictEqual(detail.recovery.saved, detail.a);
          detail.afterRecoverySlot = await slot(page); checks.oneSlotNowContainsB = isDeepStrictEqual(JSON.parse(detail.afterRecoverySlot).data, detail.import.saved);
        } else { checks.cancelReadOnly = false; checks.explicitRecoveryExactA = false; checks.oneSlotNowContainsB = false; }
      }
    } else if (scenario.kind === 'malformed') {
      const variants = ['not valid JSON', { unexpected: 'object rather than stored string' }, JSON.stringify({ kind: 'wrong-kind', schemaVersion: 999, data: {} })];
      detail.variants = [];
      for (const raw of variants) {
        await setSlot(raw); await pause(200); const before = await state(); const actionAvailable = await available(page);
        const files = await downloadAction(); const alert = await feedback(); const text = alert.text;
        detail.variants.push({ raw, actionAvailable, files, text, alert, pass: actionAvailable && alert.visible && alert.withinViewport && files.length === 0 && /invalid|corrupt|unsupported|cannot|could not|failed/i.test(text) && isDeepStrictEqual(await slot(page), raw) && isDeepStrictEqual(await state(), before) });
      }
      checks.malformedNeverDownloadedOrMutated = detail.variants.every(item => item.pass);
    } else if (scenario.kind === 'removed') {
      const raw = JSON.stringify({ ...backupB, data: { prompts: [a], settings: settingsA } }); await setSlot(raw); await pause(200);
      checks.availableBeforeRemoval = await available(page); const before = await state();
      if (checks.availableBeforeRemoval) {
        const start = downloads.length;
        await page.evaluate(() => Object.assign(window.backupAccessProbe, { hold: true, held: 0, release: null }));
        await button(page, actionName).click(); await pause(80); detail.held = (await metrics(page)).held;
        await removeSlot(); await page.evaluate(() => window.backupAccessProbe.release?.()); await pause(300);
        detail.files = await collect(start); detail.feedback = await feedback();
        checks.heldActivationObserved = detail.held === 1; checks.noMissingCopyDownload = detail.files.length === 0;
        checks.actionableMissing = detail.feedback.visible && detail.feedback.withinViewport && /missing|removed|no longer|not available|no.*backup|could not|failed|retry/i.test(detail.feedback.text);
      } else { checks.heldActivationObserved = false; checks.noMissingCopyDownload = false; checks.actionableMissing = false; }
      checks.missingReadNonmutating = await slot(page) === null && isDeepStrictEqual(before, await state());
    } else if (scenario.kind === 'cross-tab') {
      const peer = await manager(); await pause(200); checks.peerInitiallyAbsent = !await available(peer);
      detail.a = await state(); detail.import = await importReplace(JSON.stringify(backupB)); await pause(250);
      checks.peerSeesCreation = await available(peer); detail.peerMetrics = await metrics(peer); checks.peerNoPayloadFetch = detail.peerMetrics.payloadReads.length === 0;
      await removeSlot(); await pause(200); checks.peerSeesRemoval = !await available(peer);
      const pending = await preview(page, JSON.stringify({ ...backupB, data: detail.a }), 'stale-recovery-preview.json');
      await peer.reload(); await peer.getByLabel('Prompt title', { exact: true }).waitFor();
      await peer.getByLabel('Prompt content', { exact: true }).fill('New saved edit after import preview');
      await button(peer, 'Save').click(); await peer.getByText('Saved locally', { exact: true }).first().waitFor(); await pause(200);
      const changed = await state(); await button(pending.dialog, 'Apply import').click(); await pause(300);
      detail.staleSaved = await state(); detail.staleSlot = await slot(page); detail.preview = await pending.dialog.innerText();
      checks.staleRejectPreservesSaved = isDeepStrictEqual(detail.staleSaved, changed) && /changed|stale/i.test(detail.preview);
      checks.confirmationReset = !await button(pending.dialog, 'Apply import').isEnabled() && await pending.dialog.getByPlaceholder('REPLACE').inputValue() === '';
      checks.staleAttemptSingleSlot = typeof detail.staleSlot === 'string' && isDeepStrictEqual(JSON.parse(detail.staleSlot).data, changed);
      await button(pending.dialog, 'Cancel').last().click(); await peer.close();
    }
    detail.finalMetrics = await metrics(page);
    results.push({ ...detail, checks, pass: Object.values(checks).every(Boolean) });
    await writeFile(output, JSON.stringify({ revision, incomplete: true, results }, null, 2) + '\n');
  }
  const artifactPaths = ['manifest.json', 'background/index.js', 'content/index.js', ...(await readdir(resolve(dist, 'assets'))).filter(name => /^options-.*\.js$/.test(name)).map(name => 'assets/' + name)];
  const artifacts = await Promise.all(artifactPaths.map(async path => ({ path, sha256: hash(await readFile(resolve(dist, path))) })));
  const report = { revision, evidenceType: 'synthetic-actual-pre-import-download-journeys', browser: context.browser()?.version(), node: process.version,
    storageControl, runnerSha256: hash(runnerBytes), scenarioSha256: hash(scenarioBytes), artifacts, passed: results.filter(result => result.pass).length, total: results.length, results };
  await writeFile(output, JSON.stringify(report, null, 2) + '\n'); console.log(JSON.stringify({ passed: report.passed, total: report.total, checks: results.map(({ id, checks }) => ({ id, checks })) }, null, 2));
} finally { await context?.close(); await rm(temporary, { recursive: true, force: true }); }
