import { chromium } from 'playwright-core';
import { mkdtemp, mkdir, readFile, writeFile, rm, access } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';

const [sourceArg, revision, output, expectedOptionsSha256] = process.argv.slice(2);
if (!expectedOptionsSha256) throw Error('Usage: run.mjs SOURCE FULL_REVISION OUTPUT EXPECTED_OPTIONS_SHA256');
const source = resolve(sourceArg);
const artifactDirectory = resolve(output + '.artifacts');
await mkdir(artifactDirectory, { recursive: true });
const temporary = await mkdtemp(resolve(tmpdir(), 'pd-manager-readiness-'));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const html = await readFile(resolve(source, 'dist/src/options/index.html'), 'utf8');
const asset = html.match(/src="([^"]+\.js)"/)?.[1].replace(/^\//, '');
const optionsSha256 = hash(await readFile(resolve(source, 'dist', asset)));
const report = {
  source, revision, evidenceType: 'synthetic actual isolated headless MV3 manager readiness with one held and one rejected read',
  node: process.version, expectedOptionsSha256, optionsSha256, optionsPath: asset,
  runnerSha256: hash(await readFile(fileURLToPath(import.meta.url))), results: []
};
let context;
try {
  if (expectedOptionsSha256 !== optionsSha256) throw Error('Expected accepted options bytes mismatch before browser launch');
  context = await chromium.launchPersistentContext(resolve(temporary, 'profile'), {
    headless: true, executablePath: chromium.executablePath(), viewport: { width: 1280, height: 900 },
    args: ['--disable-extensions-except=' + resolve(source, 'dist'), '--load-extension=' + resolve(source, 'dist')]
  });
  report.chromium = context.browser()?.version();
  await context.addInitScript(() => {
    window.readinessClipboard = [];
    const deny = async name => { window.readinessClipboard.push(name); throw Error('Owned readiness observation blocks clipboard'); };
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true, value: {
        read: async () => deny('read'), readText: async () => deny('readText'),
        write: async () => deny('write'), writeText: async () => deny('writeText')
      }
    });
    const original = document.execCommand?.bind(document);
    document.execCommand = (name, ...args) => {
      if (/copy|cut|paste/i.test(String(name))) { window.readinessClipboard.push('execCommand:' + name); return false; }
      return original?.(name, ...args) ?? false;
    };
    for (const name of ['copy', 'cut', 'paste']) window.addEventListener(name, event => {
      window.readinessClipboard.push('DOM:' + name);
      event.preventDefault();
      event.stopImmediatePropagation();
    }, true);
    window.readinessClipboardGuard = true;
    window.readinessUnhandled = [];
    window.addEventListener('unhandledrejection', event => window.readinessUnhandled.push(String(event.reason?.stack || event.reason)));
  });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
  const url = 'chrome-extension://' + new URL(worker.url()).host + '/src/options/index.html';
  const setup = await context.newPage();
  setup.setDefaultTimeout(5000);
  await setup.goto(url);
  await setup.getByLabel('Prompt title', { exact: true }).waitFor();
  const send = async (page, message) => {
    const response = await page.evaluate(message => {
      const native = window.readinessProbe?.native ?? chrome.runtime.sendMessage.bind(chrome.runtime);
      return native(message);
    }, message);
    if (!response?.ok) throw Error('Actual runtime request failed: ' + JSON.stringify(response));
    return response.data;
  };
  const seed = (await send(setup, { type: 'PROMPTS_LIST' }))[0];
  const stamp = '2026-01-01T00:00:00.000Z';
  const fixture = id => ({
    ...seed, id, command: '/' + id, title: id === 'readiness-one' ? 'Readiness one' : 'Readiness two',
    aliases: [], tags: [], description: 'Owned manager readiness fixture',
    body: 'LOCAL_' + id, defaultVersionId: 'v1',
    versions: [{
      ...seed.versions[0], id: 'v1', promptId: id, label: 'Original',
      content: 'LOCAL_' + id, createdAt: stamp, isDefault: true
    }],
    variables: {}, variants: [], usageCount: 0, useCount: 0, hostUseStats: {}, createdAt: stamp, updatedAt: stamp
  });
  const prompts = [fixture('readiness-one'), fixture('readiness-two')];
  await send(setup, { type: 'PROMPTS_REPLACE_ALL', prompts });
  const defaultSettings = await send(setup, { type: 'SETTINGS_GET' });
  await send(setup, { type: 'SETTINGS_SAVE', settings: { ...defaultSettings, trigger: ';;' } });
  report.prepared = { prompts: await send(setup, { type: 'PROMPTS_LIST' }), settings: await send(setup, { type: 'SETTINGS_GET' }) };
  await setup.close();

  async function pageFor(mode) {
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on('pageerror', error => errors.push(String(error)));
    await page.addInitScript(mode => {
      const native = chrome.runtime.sendMessage.bind(chrome.runtime);
      window.readinessProbe = { native, mode, calls: [], held: null, failed: 0 };
      chrome.runtime.sendMessage = (message, ...args) => {
        const probe = window.readinessProbe;
        probe.calls.push({ phase: 'request', message: structuredClone(message) });
        const callback = typeof args.at(-1) === 'function' ? args.at(-1) : null;
        if (message.type === 'PROMPTS_LIST' && mode === 'reject' && !sessionStorage.getItem('readiness-rejected-once')) {
          sessionStorage.setItem('readiness-rejected-once', 'true');
          probe.failed++;
          const response = { ok: false, error: 'Owned readiness initial library read rejected.' };
          probe.calls.push({ phase: 'injected-rejection', type: message.type, response });
          if (callback) { queueMicrotask(() => callback(response)); return; }
          return Promise.resolve(response);
        }
        const deliver = response => {
          probe.calls.push({ phase: 'real-reply', type: message.type, response: structuredClone(response) });
          if (message.type === 'PROMPTS_LIST' && mode === 'hold' && !probe.held && !probe.released) {
            return new Promise(resolve => {
              probe.held = { response: structuredClone(response) };
              probe.release = () => {
                probe.released = true;
                probe.calls.push({ phase: 'released-real-reply', type: message.type });
                if (callback) callback(response);
                resolve(response);
              };
            });
          }
          if (callback) callback(response);
          return response;
        };
        if (callback) return native(message, response => { void deliver(response); });
        return native(message, ...args).then(deliver);
      };
    }, mode);
    await page.goto(url);
    await page.waitForFunction(() => Boolean(window.readinessProbe));
    return { page, errors };
  }
  async function snapshot(page) {
    const visibleText = await page.locator('body').innerText();
    return {
      visibleText, accessibility: await page.locator('body').ariaSnapshot(),
      headings: await page.getByRole('heading').allTextContents(),
      searchValue: await page.getByLabel('Search prompts', { exact: true }).inputValue(),
      rows: await page.locator('.pd-sidebar-prompts button').allTextContents(),
      firstPromptLabel: visibleText.includes('Create your first prompt'),
      searchMissLabel: visibleText.includes('No prompts match your search.'),
      mainCodes: await page.locator('main code').allTextContents(),
      newButtons: await page.getByRole('button', { name: 'New prompt', exact: true }).count(),
      triggerField: await page.getByLabel('PromptDeck trigger', { exact: true }).inputValue(),
      feedback: await page.locator('[role="alert"],[role="status"]').allTextContents(),
      actionLabels: await page.getByRole('button').allTextContents(),
      clipboard: await page.evaluate(() => ({
        installed: window.readinessClipboardGuard, attempts: structuredClone(window.readinessClipboard),
        unhandled: structuredClone(window.readinessUnhandled),
        calls: structuredClone(window.readinessProbe.calls)
      }))
    };
  }
  async function rendered(page) {
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
  }
  const held = await pageFor('hold');
  await held.page.waitForFunction(() => window.readinessProbe.held?.response?.ok);
  await rendered(held.page);
  const heldBefore = await snapshot(held.page);
  const heldReal = await held.page.evaluate(() => window.readinessProbe.held);
  await held.page.screenshot({ path: resolve(artifactDirectory, 'held-populated-read.png') });
  await held.page.evaluate(() => window.readinessProbe.release());
  await held.page.getByLabel('Prompt title', { exact: true }).waitFor();
  const released = await snapshot(held.page);
  await held.page.getByLabel('Search prompts', { exact: true }).fill('missing-readiness-query');
  await held.page.getByText('No prompts match your search.', { exact: true }).waitFor();
  const trueMiss = await snapshot(held.page);
  report.results.push({
    id: 'populated-list-real-reply-held', before: heldBefore, heldReal, released, trueMiss,
    actualPrompts: await send(held.page, { type: 'PROMPTS_LIST' }),
    actualSettings: await send(held.page, { type: 'SETTINGS_GET' }), pageErrors: held.errors
  });
  await held.page.close();
  await writeFile(output, JSON.stringify({ ...report, incomplete: true }, null, 2) + '\n');

  const rejected = await pageFor('reject');
  await rejected.page.waitForFunction(() => window.readinessProbe.failed === 1);
  await rendered(rejected.page);
  const failure = await snapshot(rejected.page);
  await rejected.page.screenshot({ path: resolve(artifactDirectory, 'rejected-initial-read.png') });
  const failurePrompts = await send(rejected.page, { type: 'PROMPTS_LIST' });
  const failureSettings = await send(rejected.page, { type: 'SETTINGS_GET' });
  const errorsBeforeReload = [...rejected.errors];
  await rejected.page.reload();
  await rejected.page.getByLabel('Prompt title', { exact: true }).waitFor();
  const reloaded = await snapshot(rejected.page);
  report.results.push({
    id: 'initial-read-rejection', rejection: failure, failurePrompts, failureSettings,
    errorsBeforeReload, reloaded, pageErrors: rejected.errors,
    recoveryMethod: 'One browser page reload after consuming the one-shot injected read rejection; no product retry control clicked'
  });
  await rejected.page.close();
  await writeFile(output, JSON.stringify({ ...report, incomplete: true }, null, 2) + '\n');

  const preparation = await context.newPage();
  await preparation.goto(url);
  await preparation.getByLabel('Prompt title', { exact: true }).waitFor();
  await send(preparation, { type: 'PROMPTS_REPLACE_ALL', prompts: [] });
  const currentSettings = await send(preparation, { type: 'SETTINGS_GET' });
  await send(preparation, { type: 'SETTINGS_SAVE', settings: { ...currentSettings, trigger: '::' } });
  const trueEmptySettings = await send(preparation, { type: 'SETTINGS_GET' });
  const trueEmptyPrompts = await send(preparation, { type: 'PROMPTS_LIST' });
  await preparation.close();
  const empty = await pageFor('normal');
  await empty.page.waitForFunction(() => {
    const replies = window.readinessProbe.calls.filter(call => call.phase === 'real-reply');
    return replies.some(call => call.type === 'PROMPTS_LIST' && call.response.ok && call.response.data.length === 0) &&
      replies.some(call => call.type === 'SETTINGS_GET' && call.response.ok && call.response.data.trigger === '::');
  });
  await rendered(empty.page);
  const emptyState = await snapshot(empty.page);
  await empty.page.screenshot({ path: resolve(artifactDirectory, 'confirmed-empty-custom-trigger.png') });
  report.results.push({
    id: 'confirmed-empty-custom-trigger', state: emptyState, trueEmptySettings, trueEmptyPrompts,
    actualSettings: await send(empty.page, { type: 'SETTINGS_GET' }), actualPrompts: await send(empty.page, { type: 'PROMPTS_LIST' }),
    pageErrors: empty.errors
  });
  await empty.page.close();
  report.observations = {
    heldRealReplyHasTwoRecords: heldReal.response.ok && heldReal.response.data.length === 2,
    heldSpeculativeEmptyLabels: heldBefore.firstPromptLabel && heldBefore.searchMissLabel && heldBefore.searchValue === '',
    releasedActualRows: released.rows.length === 2 && !released.firstPromptLabel && !released.searchMissLabel,
    trueSearchMissAfterRead: trueMiss.searchMissLabel && trueMiss.searchValue === 'missing-readiness-query' && trueMiss.rows.length === 0,
    rejectionRetainsAuthoritativeData: isDeepStrictEqual(failurePrompts, report.prepared.prompts),
    rejectionShowsEmptyLabels: failure.firstPromptLabel && failure.searchMissLabel,
    rejectionVisibleAlerts: failure.feedback,
    rejectionUnhandled: failure.clipboard.unhandled,
    reloadRecoversTwoRows: reloaded.rows.length === 2 && !reloaded.firstPromptLabel,
    trulyEmptyConfirmed: trueEmptyPrompts.length === 0 && trueEmptySettings.trigger === '::',
    confirmedEmptyHeroCodes: emptyState.mainCodes,
    confirmedEmptyField: emptyState.triggerField,
    zeroClipboard: [heldBefore, released, trueMiss, failure, reloaded, emptyState].every(state =>
      state.clipboard.installed && state.clipboard.attempts.length === 0)
  };
} catch (error) {
  report.error = String(error.stack || error);
} finally {
  await context?.close();
  await rm(temporary, { recursive: true, force: true });
  report.profileRemoved = await access(temporary).then(() => false, () => true);
  report.browserClosed = true;
}
await writeFile(output, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ error: report.error, observations: report.observations, results: report.results.length, profileRemoved: report.profileRemoved, browserClosed: report.browserClosed }, null, 2));
