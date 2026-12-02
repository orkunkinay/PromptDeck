import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { mkdtemp, mkdir, rm, readFile, readdir, writeFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual as equal } from 'node:util';

const [distArg, revision, output, imageArg] = process.argv.slice(2);
if (!output) throw Error('Usage: run.mjs DIST REVISION OUTPUT_JSON [IMAGE_DIR]');
const dist = resolve(distArg), here = dirname(fileURLToPath(import.meta.url));
const runnerBytes = await readFile(fileURLToPath(import.meta.url));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const manifestBytes = await readFile(resolve(dist, 'manifest.json')), manifest = JSON.parse(manifestBytes);
const profile = await mkdtemp(resolve(tmpdir(), 'pd-popup-independent-'));
const images = imageArg ? resolve(imageArg) : null;
if (images) await mkdir(images, { recursive: true });
const pause = ms => new Promise(done => setTimeout(done, ms));
const results = [], preflight = [], trigger = '<>', key = 'promptdeck.settings';
const server = createServer((_request, response) => {
  response.setHeader('Content-Type', 'text/html');
  response.end('<!doctype html><title>Independent popup host</title><label>Ordinary<textarea aria-label="Ordinary"></textarea></label><label>Password<input type="password" aria-label="Password" autocomplete="current-password"></label><label>Revealed<input aria-label="Revealed" autocomplete="current-password"></label><label>Code<input aria-label="Code" autocomplete="one-time-code"></label>');
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
let context;
try {
  context = await chromium.launchPersistentContext(profile, { headless: true, executablePath: chromium.executablePath(), viewport: { width: 1280, height: 900 }, args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`] });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
  const root = `chrome-extension://${new URL(worker.url()).host}/`;
  let manager = await context.newPage(); manager.setDefaultTimeout(5000);
  await manager.goto(root + manifest.options_page); await manager.getByLabel('Prompt title', { exact: true }).waitFor();
  const send = message => manager.evaluate(async message => { const r = await chrome.runtime.sendMessage(message); if (!r.ok) throw Error(r.error); return r.data; }, message);
  const before = await send({ type: 'PROMPTS_LIST' }), known = before[0];
  const configure = async value => {
    await manager.getByLabel('PromptDeck trigger', { exact: true }).fill(value);
    await manager.waitForFunction(async value => { const r = await chrome.runtime.sendMessage({ type: 'SETTINGS_GET' }); return r.ok && r.data.trigger === value; }, value);
  };
  await configure(trigger);
  const savedSettings = await send({ type: 'SETTINGS_GET' });
  const snapshots = async () => ({ prompts: await send({ type: 'PROMPTS_LIST' }), settings: await send({ type: 'SETTINGS_GET' }) });
  const startSnapshot = await snapshots();
  async function popup(mode = null) {
    const page = await context.newPage(); page.setDefaultTimeout(5000); await page.setViewportSize({ width: 320, height: 600 });
    await page.addInitScript(({ mode, key }) => {
      const get = chrome.storage.local.get.bind(chrome.storage.local), set = chrome.storage.local.set.bind(chrome.storage.local), nativeMessage = chrome.runtime.sendMessage.bind(chrome.runtime);
      const p = window.popupReview = { mode, reads: [], writes: [], messages: [], forwarded: 0, delivered: 0, release: null, ready: false, get };
      chrome.storage.local.set = (value, ...args) => { p.writes.push(JSON.parse(JSON.stringify(value))); return set(value, ...args); };
      chrome.runtime.sendMessage = (message, ...args) => { p.messages.push(JSON.parse(JSON.stringify(message))); return nativeMessage(message, ...args); };
      chrome.storage.local.get = (keys, ...args) => {
        const matches = keys === key || (Array.isArray(keys) && keys.includes(key));
        if (matches) p.reads.push(JSON.parse(JSON.stringify(keys)));
        if (!matches || !p.mode) return get(keys, ...args);
        const selectedMode = p.mode; p.mode = null;
        const callback = typeof args.at(-1) === 'function' ? args.at(-1) : null;
        const held = (reply, deliver) => { p.reply = JSON.parse(JSON.stringify(reply)); p.ready = true; p.release = () => { p.release = null; p.delivered++; deliver(reply); }; };
        if (selectedMode === 'fail') return Promise.reject(Error('Independent popup settings read failed'));
        p.forwarded++;
        if (callback) return get(keys, reply => held(reply, callback));
        return new Promise((resolveReply, reject) => get(keys, ...args).then(reply => held(reply, resolveReply), reject));
      };
    }, { mode, key });
    await page.goto(root + manifest.action.default_popup);
    await page.getByRole('heading', { name: 'PromptDeck', exact: true }).waitFor();
    await page.getByText(known.title, { exact: true }).waitFor();
    return page;
  }
  const guidance = page => page.locator('h1 + p').innerText();
  const probe = page => page.evaluate(() => { const p = window.popupReview; return { reads: p.reads, writes: p.writes, messages: p.messages, forwarded: p.forwarded, delivered: p.delivered, ready: p.ready, held: Boolean(p.release), reply: p.reply }; });
  const noWrites = p => p.writes.length === 0 && p.messages.every(m => !['PROMPTS_SAVE', 'SETTINGS_SAVE', 'PROMPTS_DELETE', 'PROMPTS_REPLACE_ALL', 'PROMPTS_RECORD_USAGE'].includes(m.type));
  const record = async (id, checks, observed) => { results.push({ id, checks, observed, passed: Object.values(checks).every(Boolean) }); await writeFile(output, JSON.stringify({ revision, incomplete: true, preflight, results }, null, 2) + '\n'); };
  const preflightPage = await popup();
  for (const callback of [false, true]) {
    await preflightPage.evaluate(({ callback, key }) => {
      const p = window.popupReview; p.mode = 'hold'; p.ready = false; window.preflightReply = null;
      if (callback) chrome.storage.local.get(key, r => { window.preflightReply = r; });
      else chrome.storage.local.get(key).then(r => { window.preflightReply = r; });
    }, { callback, key });
    await preflightPage.waitForFunction(() => window.popupReview.ready && window.popupReview.release);
    const held = await probe(preflightPage); await preflightPage.evaluate(() => window.popupReview.release());
    await preflightPage.waitForFunction(() => window.preflightReply !== null);
    const reply = await preflightPage.evaluate(() => window.preflightReply);
    preflight.push({ callback, held, reply, passed: reply[key]?.trigger === trigger });
  }
  await preflightPage.close();
  let p = await popup(); await pause(100);
  const literal = await guidance(p), literalProbe = await probe(p);
  if (images) await p.screenshot({ path: resolve(images, 'literal-angle-popup.png') });
  await record('literal-angle-punctuation', { exactLiteral: literal.includes(trigger), editorScope: !/any textbox|every (text|input)/i.test(literal), noWrites: noWrites(literalProbe), savedExact: equal(startSnapshot, await snapshots()) }, { guidance: literal, probe: literalProbe });
  await p.close();
  const hosts = [];
  for (const label of ['Ordinary', 'Password', 'Revealed', 'Code']) {
    const host = await context.newPage(); host.setDefaultTimeout(5000); await host.goto(`http://127.0.0.1:${server.address().port}/`);
    await host.locator('#promptdeck-root').waitFor({ state: 'attached' }); await pause(150);
    const field = host.getByLabel(label, { exact: true }); await field.focus(); await host.keyboard.type(trigger + known.command.replace(/^\//, ''));
    if (label === 'Ordinary') await host.locator('.pd-title').filter({ hasText: known.title }).waitFor();
    await pause(150);
    const value = await field.inputValue(), visible = await host.locator('.pd-root').isVisible();
    hosts.push({ label, value, visible, expected: trigger + known.command.replace(/^\//, ''), passed: value === trigger + known.command.replace(/^\//, '') && visible === (label === 'Ordinary') });
    await host.close();
  }
  await record('normal-and-observable-protected-hosts', { allHosts: hosts.every(x => x.passed), savedExact: equal(startSnapshot, await snapshots()) }, { hosts });
  await manager.evaluate(key => chrome.storage.local.remove(key), key);
  p = await popup(); await pause(100); const missingGuidance = await guidance(p), missingProbe = await probe(p);
  const missingNative = await p.evaluate(key => window.popupReview.get(key), key);
  await p.close();
  await send({ type: 'SETTINGS_SAVE', settings: { ...savedSettings, trigger: '' } });
  p = await popup(); await pause(100);
  const emptyGuidance = await guidance(p), emptyProbe = await probe(p);
  const emptyNative = await p.evaluate(key => window.popupReview.get(key), key);
  await record('missing-settings-default', { actualKeyAbsent: !(key in missingNative), defaultLiteral: missingGuidance.includes(';;'), noWrites: noWrites(missingProbe) && noWrites(emptyProbe), emptyLegacyStored: emptyNative[key]?.trigger === '', emptyLegacyEffectiveDefault: emptyGuidance.includes(';;'), libraryExact: equal(before, await send({ type: 'PROMPTS_LIST' })) }, { guidance: missingGuidance, native: missingNative, probe: missingProbe, legacyEmpty: { guidance: emptyGuidance, native: emptyNative, probe: emptyProbe } });
  await p.close();
  await send({ type: 'SETTINGS_SAVE', settings: savedSettings });
  p = await popup('hold'); await pause(100); const pending = await guidance(p), pendingProbe = await probe(p);
  const received = pendingProbe.ready && pendingProbe.held;
  if (received) { await p.evaluate(() => window.popupReview.release()); await p.waitForFunction(trigger => document.querySelector('h1 + p').textContent.includes(trigger), trigger); }
  const released = await guidance(p), releasedProbe = await probe(p);
  await record('held-real-settings-read', { heldNativeRead: received && pendingProbe.reply[key]?.trigger === trigger, neutralPending: !pending.includes(trigger) && !pending.includes(';;'), exactAfterRelease: released.includes(trigger), oneForward: pendingProbe.forwarded === 1 && releasedProbe.delivered === 1, noWrites: noWrites(releasedProbe), savedExact: equal(startSnapshot, await snapshots()) }, { pending, released, pendingProbe, releasedProbe });
  await p.close();
  p = await popup('fail'); await pause(150); const failure = await guidance(p), failureProbe = await probe(p);
  await record('failed-settings-read', { settingsRead: failureProbe.reads.length === 1, managerRoute: /manager|workspace|settings/i.test(failure) && await p.getByRole('button', { name: 'Open manager', exact: true }).isVisible(), noAssumedCue: !failure.includes(';;') && !failure.includes(trigger), noWrites: noWrites(failureProbe), savedExact: equal(startSnapshot, await snapshots()) }, { guidance: failure, probe: failureProbe });
  await manager.close(); const opened = context.waitForEvent('page'); await p.getByRole('button', { name: 'Open manager', exact: true }).click(); manager = await opened; manager.setDefaultTimeout(5000);
  await manager.getByLabel('Prompt title', { exact: true }).waitFor();
  await record('actual-open-manager-action', { actualOptions: manager.url() === root + manifest.options_page, exactTrigger: await manager.getByLabel('PromptDeck trigger', { exact: true }).inputValue() === trigger, savedExact: equal(startSnapshot, await snapshots()) }, { openedUrl: manager.url() });
  await p.close();
  const files = ['manifest.json', 'background/index.js', 'content/index.js', ...(await readdir(resolve(dist, 'assets'))).filter(f => /\.(js|css)$/.test(f)).map(f => 'assets/' + f)];
  const artifacts = await Promise.all(files.map(async path => ({ path, sha256: hash(await readFile(resolve(dist, path))) })));
  const result = { revision, dist, browser: context.browser()?.version(), evidenceType: 'synthetic actual independent popup settings and host behavior', popupSurface: 'manifest default_popup rendered in extension tab at320px', runnerSha256: hash(runnerBytes), scenariosSha256: hash(await readFile(resolve(here, 'scenarios.json'))), savedSettings, artifacts, preflight, passed: results.filter(x => x.passed).length, total: results.length, results };
  await writeFile(output, JSON.stringify(result, null, 2) + '\n'); console.log(JSON.stringify({ passed: result.passed, total: result.total, cases: results.map(({ id, checks }) => ({ id, checks })) }, null, 2));
} finally { await context?.close(); await new Promise(done => server.close(done)); await rm(profile, { recursive: true, force: true }); }
