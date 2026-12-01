import { chromium } from 'playwright-core';
import { mkdtemp, rm, readFile, readdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual as equal } from 'node:util';
const [distArg, revision, output] = process.argv.slice(2);
if (!output) throw Error('Usage: node run.mjs DIST FULL_REVISION OUTPUT');
const dist = resolve(distArg), key = 'promptdeck:last-pre-import-backup';
const scenarios = JSON.parse(await readFile(new URL('./scenarios.json', import.meta.url)));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const profile = await mkdtemp(resolve(tmpdir(), 'pd036-ownership-'));
const results = [];
let context;
const pause = ms => new Promise(done => setTimeout(done, ms));
try {
  context = await chromium.launchPersistentContext(profile, { headless: true, executablePath: chromium.executablePath(),
    viewport: { width: 1280, height: 900 }, args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`] });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
  const url = `chrome-extension://${new URL(worker.url()).host}/src/options/index.html`;
  const observer = await context.newPage();
  observer.setDefaultTimeout(5000);
  await observer.goto(url); await observer.getByLabel('Prompt title', { exact: true }).waitFor();
  const send = message => observer.evaluate(async message => {
    const response = await chrome.runtime.sendMessage(message);
    if (!response.ok) throw Error(response.error);
    return response.data;
  }, message);
  const initial = (await send({ type: 'PROMPTS_LIST' }))[0];
  const stamp = '2026-01-01T00:00:00.000Z';
  const savedA = { ...initial, id: 'confirmed-library-a', title: 'Confirmed library A', command: '/confirmed-library-a',
    aliases: [], tags: ['synthetic'], variants: [], variables: {}, body: 'SAVED ORIGINAL A', usageCount: 0, useCount: 0,
    createdAt: stamp, updatedAt: stamp, defaultVersionId: 'v2', versions: [1, 2].map(index => ({ id: `v${index}`,
      promptId: 'confirmed-library-a', label: `Saved ${index}`, content: index === 2 ? 'SAVED ORIGINAL A' : 'PREVIOUS A',
      changelog: 'Fixture', createdAt: stamp, createdBy: 'local user', isDefault: index === 2 })) };
  const settings = { ...(await send({ type: 'SETTINGS_GET' })), theme: 'dark', trigger: ';;', rememberVariableValues: false };
  const copy = JSON.stringify({ kind: 'promptdeck.backup', schemaVersion: 1, appVersion: '0.1.0', exportedAt: stamp,
    data: { prompts: [savedA], settings } });
  const state = async () => ({ prompts: await send({ type: 'PROMPTS_LIST' }), settings: await send({ type: 'SETTINGS_GET' }),
    copy: await observer.evaluate(async key => (await chrome.storage.local.get(key))[key] ?? null, key) });
  async function manager() {
    const page = await context.newPage(); page.setDefaultTimeout(5000);
    page.testErrors = []; page.on('pageerror', error => page.testErrors.push(String(error)));
    await page.goto(url); await page.getByRole('button', { name: 'New prompt', exact: true }).first().waitFor();
    if ((await send({ type: 'PROMPTS_LIST' })).length) await page.getByLabel('Prompt title', { exact: true }).waitFor();
    return page;
  }
  async function reset() {
    await send({ type: 'PROMPTS_REPLACE_ALL', prompts: [savedA] });
    await send({ type: 'SETTINGS_SAVE', settings });
    await observer.evaluate(({ key, copy }) => chrome.storage.local.set({ [key]: copy }), { key, copy });
  }
  const editor = async page => {
    const title = page.getByLabel('Prompt title', { exact: true });
    if (!await title.count()) return null;
    return { title: await title.inputValue(), body: await page.getByLabel('Prompt content', { exact: true }).inputValue(),
      command: await page.getByLabel('Command', { exact: true }).inputValue(),
      note: await page.getByLabel('Changelog', { exact: true }).inputValue(),
      defaults: await page.locator('input[aria-label^="Default value for"]').evaluateAll(xs => xs.map(x => [x.getAttribute('aria-label'), x.value])),
      variants: await page.getByLabel('Variant name', { exact: true }).allInputValues?.() ??
        await page.getByLabel('Variant name', { exact: true }).evaluateAll(xs => xs.map(x => x.value)) };
  };
  async function draft(page, title, body, staged) {
    if (staged) {
      await page.getByRole('button', { name: 'New prompt', exact: true }).first().click();
      await page.waitForFunction(() => document.querySelector('[aria-label="Command"]')?.value?.replace(/^\//, '').startsWith('new-prompt'));
    }
    await page.getByLabel('Prompt title', { exact: true }).fill(title);
    await page.getByLabel('Prompt content', { exact: true }).fill(body);
    return editor(page);
  }
  async function confirm(page, accept) {
    let receipt;
    page.once('dialog', async dialog => { receipt = { type: dialog.type(), message: dialog.message() };
      await (accept ? dialog.accept() : dialog.dismiss()); });
    await page.getByRole('button', { name: scenarios.actionLabel, exact: true }).click();
    return receipt;
  }
  async function install(page, mode = 'before') {
    await page.evaluate(mode => {
      const native = chrome.runtime.sendMessage.bind(chrome.runtime);
      const lastError = Object.getOwnPropertyDescriptor(chrome.runtime, 'lastError');
      const probe = window.deleteOwnershipProbe = { requests: [], receipts: [], release: null, releaseResponse: null,
        holdRead: false, releaseRead: null, injected: false, transportError: false, mode };
      Object.defineProperty(chrome.runtime, 'lastError', { configurable: true,
        get: () => probe.transportError ? { message: 'The message port closed before a response was received.' } : lastError?.get?.call(chrome.runtime) });
      chrome.runtime.sendMessage = (message, ...args) => {
        const callback = typeof args.at(-1) === 'function' ? args.at(-1) : null;
        if (probe.holdRead && message.type === 'SETTINGS_GET') {
          probe.holdRead = false;
          if (callback) { probe.releaseRead = () => native(message, ...args); return; }
          return new Promise(resolve => { probe.releaseRead = () => resolve(native(message, ...args)); });
        }
        if (message.type !== 'PROMPTS_REPLACE_ALL' || message.prompts.length !== 0) return native(message, ...args);
        probe.requests.push(structuredClone(message));
        if (probe.injected) return native(message, ...args);
        probe.injected = true;
        if (mode === 'before') {
          if (callback) { probe.release = () => native(message, ...args); return; }
          return new Promise(resolve => { probe.release = () => resolve(native(message, ...args)); });
        }
        const finish = resolve => native(message, response => {
          probe.receipts.push(structuredClone(response));
          probe.releaseResponse = () => {
            probe.transportError = mode === 'unknown';
            try { resolve(mode === 'unknown' ? undefined : response); } finally { probe.transportError = false; }
          };
        });
        if (callback) { finish(callback); return; }
        return new Promise(finish);
      };
    }, mode);
    return page.evaluate(async () => {
      const p = deleteOwnershipProbe;
      p.holdRead = true;
      const cb = new Promise(resolve => chrome.runtime.sendMessage({ type: 'SETTINGS_GET' }, resolve));
      const callbackHeld = typeof p.releaseRead === 'function'; p.releaseRead(); const first = await cb;
      p.holdRead = true;
      const promise = chrome.runtime.sendMessage({ type: 'SETTINGS_GET' });
      const promiseHeld = typeof p.releaseRead === 'function'; p.releaseRead(); const second = await promise;
      return { callbackHeld, promiseHeld, sameResponse: JSON.stringify(first) === JSON.stringify(second) };
    });
  }
  const probe = page => page.evaluate(() => ({ requests: deleteOwnershipProbe.requests, receipts: deleteOwnershipProbe.receipts }));
  const waitHeld = page => page.waitForFunction(() => typeof deleteOwnershipProbe.release === 'function');
  const release = async page => { await page.evaluate(() => deleteOwnershipProbe.release()); await pause(350); };
  async function saveB() {
    const b = await manager();
    await draft(b, 'B saved after confirmation', 'B POST-CONFIRM SAVED BODY', true);
    await b.getByRole('button', { name: 'Save', exact: true }).click();
    await b.getByText('Saved locally', { exact: true }).first().waitFor();
    const saved = await state();
    if (!saved.prompts.some(x => x.title === 'B saved after confirmation' && x.versions.some(v => v.content === 'B POST-CONFIRM SAVED BODY')))
      throw Error('Observer: B Save not authoritatively verified');
    await b.close(); return saved;
  }
  for (const scenario of scenarios.scenarios) {
    let page; const result = { id: scenario.id, checks: {} };
    try {
      await reset(); page = await manager(); result.before = await state();
      const mode = scenario.id === 'unknown-delivery-no-replay' ? 'unknown' :
        scenario.id === 'known-committed-notification-failure' ? 'known' : 'before';
      result.storageControl = await install(page, mode);
      const intact = current => equal(current.settings, result.before.settings) && current.copy === result.before.copy;
      if (scenario.id === 'cancel-then-uncontended-authorized-draft') {
        const beforeDraft = await draft(page, 'Confirmed staged draft', 'DESIGNATED STAGED BODY', true);
        result.cancelDialog = await confirm(page, false); result.afterCancel = await state();
        result.checks.cancel = equal(result.afterCancel, result.before) && equal(await editor(page), beforeDraft) && (await probe(page)).requests.length === 0;
        result.dialog = await confirm(page, true); await waitHeld(page); result.whileHeld = await state(); await release(page);
        result.after = await state(); result.editorAfter = await editor(page);
        result.checks.normalDelete = equal(result.whileHeld, result.before) && result.after.prompts.length === 0 && result.editorAfter === null;
        result.probe = await probe(page);
        await page.reload(); await page.getByRole('button', { name: 'New prompt', exact: true }).first().waitFor();
        result.checks.noReseedAndRetention = (await state()).prompts.length === 0 && intact(await state());
        result.checks.exactDirtyCopy = result.dialog.message === scenarios.dirtyConfirm && result.cancelDialog.message === scenarios.dirtyConfirm;
      } else if (scenario.id === 'new-B-save-stale-rejection-and-explicit-retry') {
        result.dialog = await confirm(page, true); await waitHeld(page); result.afterB = await saveB(); await release(page);
        result.after = await state(); result.text = await page.locator('body').innerText();
        result.checks.staleRejectExact = equal(result.after, result.afterB) && /changed|stale/i.test(result.text) && /review|confirm|again/i.test(result.text);
        result.checks.noAutomaticReplay = (await probe(page)).requests.length === 1;
        result.retryCancel = await confirm(page, false); result.checks.retryCancel = equal(await state(), result.after);
        result.retryAccept = await confirm(page, true); await pause(350);
        result.checks.explicitRetryDeletes = (await state()).prompts.length === 0;
      } else if (['different-later-stage-survives', 'same-saved-draft-later-edits-survive', 'same-staged-draft-later-edits-survive'].includes(scenario.id)) {
        const laterStage = scenario.id === 'different-later-stage-survives';
        if (!laterStage) await draft(page, 'Confirmed draft', 'BEFORE CONFIRM DRAFT', scenario.id.includes('staged'));
        result.dialog = await confirm(page, true); await waitHeld(page);
        result.newerDraft = await draft(page, 'Later retained draft', 'NEWER POST-CONFIRM BODY', laterStage);
        result.beforeRelease = await state(); await release(page); result.after = await state(); result.editorAfter = await editor(page);
        result.text = await page.locator('body').innerText();
        result.checks.savedSetDeleted = result.after.prompts.length === 0;
        result.checks.newerDraftExact = equal(result.editorAfter, result.newerDraft);
        result.checks.noDraftLeakAndRetention = !result.beforeRelease.prompts.some(x => x.body === 'NEWER POST-CONFIRM BODY') && intact(result.after);
        if (laterStage && result.checks.newerDraftExact) {
          await page.getByRole('button', { name: 'Save', exact: true }).click(); await page.getByText('Saved locally', { exact: true }).first().waitFor();
          result.afterExplicitSave = await state(); result.checks.explicitNewSave = result.afterExplicitSave.prompts.length === 1 && result.afterExplicitSave.prompts[0].body === 'NEWER POST-CONFIRM BODY';
        } else if (laterStage) result.checks.explicitNewSave = false;
      } else {
        if (mode === 'known') await worker.evaluate(() => {
          const original = chrome.storage.local.set.bind(chrome.storage.local);
          globalThis.restoreDeleteNotification = () => { chrome.storage.local.set = original; };
          chrome.storage.local.set = async (...args) => {
            if (Object.hasOwn(args[0], 'promptdeck.state')) { chrome.storage.local.set = original; throw Error('Injected post-commit notification failure'); }
            return original(...args);
          };
        });
        result.dialog = await confirm(page, true);
        await page.waitForFunction(() => typeof deleteOwnershipProbe.releaseResponse === 'function');
        result.afterActualCommit = await state(); result.nativeReceipt = await probe(page);
        result.afterB = await saveB(); result.newerDraft = await draft(page, 'Later retained draft', 'NEWER POST-COMMIT BODY', true);
        await page.evaluate(() => deleteOwnershipProbe.releaseResponse()); await pause(450);
        result.after = await state(); result.editorAfter = await editor(page); result.text = await page.locator('body').innerText();
        result.checks.commitObserved = result.afterActualCommit.prompts.length === 0;
        result.checks.oneRequestNoReplay = (await probe(page)).requests.length === 1;
        result.checks.laterSavedAndDraftPreserved = equal(result.after, result.afterB) && equal(result.editorAfter, result.newerDraft);
        const feedbackLines = result.text.split(/\n+/).map(line => line.trim()).filter(Boolean);
        result.checks.visibleOutcome = feedbackLines.some(line => mode === 'unknown'
          ? /delet|remov/i.test(line) && /uncertain|unknown|not be confirmed|could not confirm|couldn't confirm/i.test(line) && /review|reload|check/i.test(line)
          : /delet|remov/i.test(line) && /notification|refresh/i.test(line) && /fail|could not|couldn't|unable/i.test(line));
        result.checks.retention = intact(result.after);
        if (mode === 'known') result.checks.committedFailureReceipt = result.nativeReceipt.receipts.some(x => x.ok === false && /notification failed/i.test(x.error));
      }
      result.probe ??= await probe(page); result.pageErrors = page.testErrors;
      result.checks.guardedRequests = result.probe.requests.length > 0 && result.probe.requests.every(x => Array.isArray(x.expectedPrompts));
      result.pass = Object.values(result.checks).every(Boolean);
    } catch (error) { result.observerError = String(error); result.pass = false; }
    finally { if (page) await page.close(); await worker.evaluate(() => globalThis.restoreDeleteNotification?.()); }
    results.push(result);
    await writeFile(output, JSON.stringify({ revision, incomplete: true, results }, null, 2));
  }
  const artifactPaths = ['manifest.json', 'background/index.js', 'content/index.js', ...(await readdir(resolve(dist, 'assets'))).filter(x => /^options-.*\.js$/.test(x)).map(x => 'assets/' + x)];
  const report = { revision, evidenceType: 'synthetic-actual-bulk-delete-ownership', browser: context.browser()?.version(), node: process.version,
    scenarioSha256: hash(await readFile(new URL('./scenarios.json', import.meta.url))), runnerSha256: hash(await readFile(new URL(import.meta.url))),
    artifacts: await Promise.all(artifactPaths.map(async path => ({ path, sha256: hash(await readFile(resolve(dist, path))) }))),
    passed: results.filter(x => x.pass).length, total: results.length, results };
  await writeFile(output, JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ passed: report.passed, total: report.total, results: results.map(({ id, checks, observerError }) => ({ id, checks, observerError })) }, null, 2));
} finally { await context?.close(); await rm(profile, { recursive: true, force: true }); }
