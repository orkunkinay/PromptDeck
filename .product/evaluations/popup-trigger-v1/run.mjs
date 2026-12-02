import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
const [distArg, revision, output, imageArg] = process.argv.slice(2);
if (!output) throw Error('Usage: run.mjs DIST REVISION OUTPUT_JSON [IMAGE_DIR]');
const dist = resolve(distArg), here = dirname(fileURLToPath(import.meta.url));
const scenarios = JSON.parse(await readFile(resolve(here, 'scenarios.json')));
const profile = await mkdtemp(resolve(tmpdir(), 'pd-popup-trigger-v1-'));
const images = imageArg ? resolve(imageArg) : null;
if (images) await mkdir(images, { recursive: true });
const manifest = JSON.parse(await readFile(resolve(dist, 'manifest.json')));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const pause = ms => new Promise(done => setTimeout(done, ms));
const results = [], preflight = [];
const server = createServer((_request, response) => {
  response.setHeader('Content-Type', 'text/html');
  response.end('<!doctype html><title>Fixed popup trigger host</title><label>Host draft<textarea aria-label="Host draft"></textarea></label>');
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
let context;
try {
  context = await chromium.launchPersistentContext(profile, {
    headless: true, executablePath: chromium.executablePath(), viewport: { width: 1280, height: 900 },
    args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`]
  });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
  const extensionRoot = `chrome-extension://${new URL(worker.url()).host}/`;
  let manager = await context.newPage(); manager.setDefaultTimeout(5000);
  await manager.goto(extensionRoot + manifest.options_page);
  await manager.getByLabel('Prompt title', { exact: true }).waitFor();
  const send = message => manager.evaluate(async message => {
    const response = await chrome.runtime.sendMessage(message);
    if (!response.ok) throw Error(response.error);
    return response.data;
  }, message);
  const beforePrompts = await send({ type: 'PROMPTS_LIST' });
  const known = beforePrompts[0];
  async function configure(trigger) {
    await manager.getByLabel('PromptDeck trigger', { exact: true }).fill(trigger);
    await manager.waitForFunction(async expected => {
      const response = await chrome.runtime.sendMessage({ type: 'SETTINGS_GET' });
      return response.ok && response.data.trigger === expected;
    }, trigger);
  }
  async function popupPage(mode = null) {
    const popup = await context.newPage(); popup.setDefaultTimeout(5000);
    await popup.setViewportSize({ width: 320, height: 600 });
    await popup.addInitScript(mode => {
      const local = chrome.storage.local;
      const nativeGet = local.get.bind(local);
      const nativeSend = chrome.runtime.sendMessage.bind(chrome.runtime);
      window.popupProbe = { mode, reads: [], writes: [], ready: false, reply: null, release: null, nativeGet, nativeSend };
      const matches = keys => keys === 'promptdeck.settings' || Array.isArray(keys) && keys.includes('promptdeck.settings') || keys && typeof keys === 'object' && Object.hasOwn(keys, 'promptdeck.settings');
      local.get = (keys, ...args) => {
        const p = window.popupProbe;
        if (!matches(keys)) return nativeGet(keys, ...args);
        const callback = typeof args.at(-1) === 'function' ? args.at(-1) : null;
        const selectedMode = p.mode; p.mode = null;
        p.reads.push({ keys, callback: Boolean(callback), mode: selectedMode });
        if (!selectedMode) return nativeGet(keys, ...args);
        if (selectedMode === 'failure') {
          p.ready = true;
          if (callback) throw Error('Failure observer requires service Promise storage API');
          return Promise.reject(Error('Synthetic popup settings read failed'));
        }
        const hold = (reply, deliver) => {
          p.reply = reply; p.ready = true;
          p.release = () => { p.release = null; deliver(reply); };
        };
        if (callback) return nativeGet(keys, reply => hold(reply, callback));
        return new Promise((resolve, reject) => nativeGet(keys, ...args).then(reply => hold(reply, resolve), reject));
      };
      for (const method of ['set', 'remove', 'clear']) {
        const native = local[method].bind(local);
        local[method] = (...args) => { window.popupProbe.writes.push({ surface: 'storage', method, arguments: args.filter(value => typeof value !== 'function') }); return native(...args); };
      }
      chrome.runtime.sendMessage = (message, ...args) => {
        if (['PROMPTS_SAVE', 'PROMPTS_DELETE', 'PROMPTS_REPLACE_ALL', 'SETTINGS_SAVE'].includes(message.type)) window.popupProbe.writes.push({ surface: 'runtime', message });
        return nativeSend(message, ...args);
      };
    }, mode);
    await popup.goto(extensionRoot + manifest.action.default_popup);
    await popup.getByRole('heading', { name: 'PromptDeck', exact: true }).waitFor();
    await popup.getByText(known.title, { exact: true }).waitFor();
    await popup.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    return popup;
  }
  const observe = async popup => ({
    guidance: await popup.locator('h1 + p').innerText(),
    text: await popup.locator('body').innerText(),
    managerAction: { count: await popup.getByRole('button', { name: 'Open manager', exact: true }).count(), enabled: await popup.getByRole('button', { name: 'Open manager', exact: true }).isEnabled() },
    probe: await popup.evaluate(() => ({ reads: window.popupProbe.reads, writes: window.popupProbe.writes, ready: window.popupProbe.ready, reply: window.popupProbe.reply, held: Boolean(window.popupProbe.release) }))
  });
  async function hostAttempt(trigger, shouldOpen) {
    const host = await context.newPage(); host.setDefaultTimeout(5000);
    await host.goto(`http://127.0.0.1:${server.address().port}/`);
    await host.locator('#promptdeck-root').waitFor({ state: 'attached' }); await pause(150);
    const field = host.getByLabel('Host draft', { exact: true });
    await field.fill('BEFORE\n');
    const typed = trigger + known.command.replace(/^\//, '');
    await host.keyboard.type(typed);
    if (shouldOpen) await host.locator('.pd-title').filter({ hasText: known.title }).waitFor();
    await pause(150);
    const visible = await host.locator('.pd-root').isVisible();
    const record = { trigger, expectedOpen: shouldOpen, visible, text: await field.inputValue(), expectedText: 'BEFORE\n' + typed, palette: visible ? await host.locator('.pd-root').innerText() : null, selection: await field.evaluate(e => [e.selectionStart, e.selectionEnd, e.selectionDirection]) };
    await host.close();
    return record;
  }
  // Explicitly preflight the injected boundary before any outcome claims.
  const observerPage = await popupPage();
  for (const callback of [false, true]) {
    await observerPage.evaluate(callback => {
      const p = window.popupProbe; p.mode = 'hold'; p.ready = false; window.preflightReply = null;
      if (callback) chrome.storage.local.get('promptdeck.settings', reply => { window.preflightReply = reply; });
      else chrome.storage.local.get('promptdeck.settings').then(reply => { window.preflightReply = reply; });
    }, callback);
    await observerPage.waitForFunction(() => window.popupProbe.ready && window.popupProbe.release);
    const held = await observe(observerPage);
    await observerPage.evaluate(() => window.popupProbe.release());
    await observerPage.waitForFunction(() => window.preflightReply !== null);
    preflight.push({ callback, held, delivered: await observerPage.evaluate(() => window.preflightReply) });
  }
  await observerPage.evaluate(async () => {
    window.popupProbe.mode = 'failure';
    try { await chrome.storage.local.get('promptdeck.settings'); window.failureReceipt = { rejected: false }; }
    catch (error) { window.failureReceipt = { rejected: true, message: error.message }; }
  });
  preflight.push({ mode: 'failure', receipt: await observerPage.evaluate(() => window.failureReceipt) });
  await observerPage.close();
  for (const scenario of scenarios) {
    await configure(scenario.trigger);
    const settingsBefore = await send({ type: 'SETTINGS_GET' });
    const promptsBefore = await send({ type: 'PROMPTS_LIST' });
    const mode = scenario.id === 'held-settings-reply' ? 'hold' : scenario.id === 'failed-settings-read' ? 'failure' : null;
    const popup = await popupPage(mode);
    const record = { id: scenario.id, configuredTrigger: scenario.trigger, settingsBefore, promptsBefore, initial: await observe(popup), checks: {} };
    if (scenario.other) {
      record.checks.guidanceExactCue = record.initial.guidance.includes(scenario.trigger);
      record.hosts = [await hostAttempt(scenario.trigger, true), await hostAttempt(scenario.other, false)];
      record.checks.actualConfiguredPalette = record.hosts[0].visible;
      record.checks.otherCueInactive = !record.hosts[1].visible;
      record.checks.hostTextExact = record.hosts.every(h => h.text === h.expectedText);
    } else if (scenario.id === 'held-settings-reply') {
      record.checks.realReadHeld = record.initial.probe.held && record.initial.probe.reply?.['promptdeck.settings']?.trigger === scenario.trigger;
      record.checks.pendingNeutral = Boolean(record.initial.guidance.trim()) && !record.initial.guidance.includes(';;') && !record.initial.guidance.includes('@@');
      if (record.initial.probe.held) {
        await popup.evaluate(() => window.popupProbe.release());
        await popup.waitForFunction(cue => document.querySelector('h1 + p').textContent.includes(cue), scenario.trigger);
      }
      record.released = await observe(popup);
      record.checks.releasedExactCue = record.released.guidance.includes(scenario.trigger);
    } else if (scenario.id === 'failed-settings-read') {
      record.checks.failureInjected = record.initial.probe.reads.some(r => r.mode === 'failure');
      record.checks.noAssumedCue = !record.initial.guidance.includes(';;') && !record.initial.guidance.includes('@@');
      record.checks.usefulManagerRoute = record.initial.managerAction.enabled && /manager|settings|unavailable|retry|could not|failed/i.test(record.initial.guidance);
    } else if (scenario.id === 'open-manager-action') {
      await manager.close();
      const opened = context.waitForEvent('page');
      await popup.getByRole('button', { name: 'Open manager', exact: true }).click();
      manager = await opened; manager.setDefaultTimeout(5000);
      await manager.waitForURL(extensionRoot + manifest.options_page);
      await manager.getByLabel('Prompt title', { exact: true }).waitFor();
      record.managerOpened = { url: manager.url(), title: await manager.getByLabel('Prompt title', { exact: true }).inputValue(), settings: await send({ type: 'SETTINGS_GET' }) };
      record.checks.actualManagerOpened = record.managerOpened.url === extensionRoot + manifest.options_page && record.managerOpened.settings.trigger === scenario.trigger;
    }
    record.after = await observe(popup);
    record.settingsAfter = await send({ type: 'SETTINGS_GET' });
    record.promptsAfter = await send({ type: 'PROMPTS_LIST' });
    record.checks.settingsExact = isDeepStrictEqual(record.settingsBefore, record.settingsAfter);
    record.checks.promptsExact = isDeepStrictEqual(record.promptsBefore, record.promptsAfter) && isDeepStrictEqual(beforePrompts, record.promptsAfter);
    record.checks.noWrites = record.after.probe.writes.length === 0;
    if (images) { record.screenshot = resolve(images, scenario.id + '.png'); await popup.screenshot({ path: record.screenshot }); }
    record.pass = Object.values(record.checks).every(Boolean);
    results.push(record); await popup.close();
    await writeFile(output, JSON.stringify({ revision, incomplete: true, preflight, results }, null, 2) + '\n');
  }
  const paths = ['manifest.json', 'background/index.js', 'content/index.js', ...(await readdir(resolve(dist, 'assets'))).filter(f => /^popup-.*\.js$/.test(f)).map(f => 'assets/' + f)];
  const artifacts = await Promise.all(paths.map(async path => ({ path, sha256: hash(await readFile(resolve(dist, path))) })));
  const report = { evidenceType: 'synthetic actual Chromium popup trigger contract', revision, dist, browser: context.browser()?.version(), popupSurface: 'manifest default_popup page rendered in an isolated extension tab320px; actual manager button clicked', runnerSha256: hash(await readFile(fileURLToPath(import.meta.url))), scenarioSha256: hash(await readFile(resolve(here, 'scenarios.json'))), artifacts, preflight, passed: results.filter(r => r.pass).length, total: results.length, results };
  await writeFile(output, JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({ passed: report.passed, total: report.total, results: results.map(r => ({ id: r.id, checks: r.checks })) }));
} finally { await context?.close(); await new Promise(done => server.close(done)); await rm(profile, { recursive: true, force: true }); }
