import { chromium } from 'playwright-core';
import { mkdtemp, rm, readFile, readdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
const [distArg, revision, output] = process.argv.slice(2);
const dist = resolve(distArg), profile = await mkdtemp(resolve(tmpdir(), 'pd-delayed-new-'));
const results = [], preflight = [];
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
let context;
try {
  context = await chromium.launchPersistentContext(profile, { headless: true, executablePath: chromium.executablePath(), viewport: { width: 1280, height: 900 }, args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`] });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
  const url = `chrome-extension://${new URL(worker.url()).host}/src/options/index.html`;
  const page = await context.newPage(); page.setDefaultTimeout(5000);
  await page.addInitScript(() => {
    const native = chrome.runtime.sendMessage.bind(chrome.runtime);
    window.newProbe = { native, armed: false, seen: [], release: null, forwarded: 0, writes: [] };
    chrome.runtime.sendMessage = (message, ...args) => {
      const p = window.newProbe;
      if (['PROMPTS_SAVE', 'PROMPTS_DELETE', 'PROMPTS_REPLACE_ALL', 'SETTINGS_SAVE'].includes(message.type)) p.writes.push(JSON.parse(JSON.stringify(message)));
      if (!p.armed || message.type !== 'PROMPTS_LIST') return native(message, ...args);
      p.armed = false;
      const callback = typeof args.at(-1) === 'function';
      p.seen.push({ message: JSON.parse(JSON.stringify(message)), callback });
      if (callback) { p.release = () => { p.forwarded++; p.release = null; native(message, ...args); }; return; }
      return new Promise((resolve, reject) => { p.release = () => { p.forwarded++; p.release = null; native(message, ...args).then(resolve, reject); }; });
    };
  });
  await page.goto(url);
  const title = () => page.getByLabel('Prompt title', { exact: true });
  const body = () => page.getByLabel('Prompt content', { exact: true });
  const search = () => page.getByLabel('Search prompts', { exact: true });
  const newButton = () => page.locator('button[aria-label="New prompt"]');
  await title().waitFor();
  const send = async message => page.evaluate(async message => { const r = await window.newProbe.native(message); if (!r.ok) throw Error(r.error); return r.data; }, message);
  const saved = () => send({ type: 'PROMPTS_LIST' });
  const seed = (await saved())[0];
  const fixture = { ...seed, id: 'delayed-new-base', title: 'Saved research', command: '/delayed-new-base', aliases: [], tags: [], description: 'Synthetic discovery', variants: [], variables: {}, body: 'Saved exact body', defaultVersionId: 'v1', versions: [{ ...seed.versions[0], id: 'v1', promptId: 'delayed-new-base', content: 'Saved exact body', isDefault: true }] };
  const focus = () => page.evaluate(() => { const e = document.activeElement; return { tag: e.tagName, label: e.getAttribute('aria-label'), value: 'value' in e ? e.value : null, selection: 'selectionStart' in e ? [e.selectionStart, e.selectionEnd, e.selectionDirection] : null }; });
  const fields = async () => ({ title: await title().inputValue(), body: await body().inputValue(), command: await page.getByLabel('Command', { exact: true }).inputValue(), aliases: await page.getByLabel('Aliases', { exact: true }).inputValue(), note: await page.getByLabel('Changelog', { exact: true }).inputValue() });
  const probe = () => page.evaluate(() => ({ seen: window.newProbe.seen, forwarded: window.newProbe.forwarded, held: Boolean(window.newProbe.release), writes: window.newProbe.writes }));
  async function reset() {
    await send({ type: 'PROMPTS_REPLACE_ALL', prompts: [fixture] });
    await page.reload(); await title().waitFor();
    await page.waitForFunction(() => document.querySelector('[aria-label="Prompt title"]').value === 'Saved research');
    await page.evaluate(() => { window.newProbe.writes = []; });
  }
  await reset();
  for (const callback of [false, true]) {
    await page.evaluate(callback => { const p = window.newProbe; p.armed = true; window.preflightReply = null; if (callback) chrome.runtime.sendMessage({ type: 'PROMPTS_LIST' }, reply => { window.preflightReply = reply; }); else chrome.runtime.sendMessage({ type: 'PROMPTS_LIST' }).then(reply => { window.preflightReply = reply; }); }, callback);
    const held = await probe(); await page.evaluate(() => window.newProbe.release());
    await page.waitForFunction(() => window.preflightReply !== null);
    preflight.push({ callback, held, response: await page.evaluate(() => window.preflightReply), after: await probe() });
  }
  for (const mode of ['normal', 'search-during-hold', 'old-editor-during-hold', 'cancel-dirty-stage']) {
    await reset(); const before = await saved(); const originalFields = await fields();
    if (mode === 'cancel-dirty-stage') {
      await newButton().click(); await page.locator('[data-pd-editor-new]').waitFor();
      await title().fill('Dirty staged title'); await body().fill('Dirty staged body');
      const draftBefore = await fields(); await page.evaluate(() => { window.newProbe.armed = true; });
      page.once('dialog', dialog => dialog.dismiss()); await newButton().click();
      results.push({ mode, originalFields, draftBefore, afterFields: await fields(), afterFocus: await focus(), probe: await probe(), savedBefore: before, savedAfter: await saved() });
      continue;
    }
    if (mode !== 'normal') await page.evaluate(() => { window.newProbe.armed = true; });
    await search().focus(); await page.keyboard.press('Tab'); const activation = await focus(); await page.keyboard.press('Enter');
    let held, enteredFields, enteredFocus;
    if (mode !== 'normal') {
      await page.waitForFunction(() => window.newProbe.release !== null);
      held = await probe();
      if (mode === 'search-during-hold') { await search().fill('Later search'); await page.keyboard.press('End'); }
      else { await title().fill('Later authored title'); await body().fill('Later authored body'); await page.getByLabel('Aliases', { exact: true }).fill('/later-alias'); await page.getByLabel('Changelog', { exact: true }).fill('Later version note'); }
      enteredFields = await fields(); enteredFocus = await focus();
      await page.evaluate(() => window.newProbe.release());
    }
    await page.locator('[data-pd-editor-new]').waitFor(); await page.waitForFunction(() => !document.querySelector('button[aria-label="New prompt"]').disabled);
    const afterFocus = await focus(), afterFields = await fields(), afterSearch = await search().inputValue();
    await page.keyboard.type('First');
    const afterTyping = { focus: await focus(), fields: await fields(), search: await search().inputValue() };
    const record = { mode, originalFields, activation, held, enteredFields, enteredFocus, afterFocus, afterFields, afterSearch, afterTyping, probe: await probe(), savedBefore: before, savedAfter: await saved() };
    record.savedUnchanged = isDeepStrictEqual(record.savedBefore, record.savedAfter);
    if (mode === 'old-editor-during-hold') {
      await page.once('dialog', dialog => dialog.accept());
      await page.getByRole('button', { name: 'Saved research /delayed-new-base', exact: true }).click();
      record.afterExplicitReturn = await fields();
    }
    results.push(record);
  }
  const paths = ['manifest.json', 'background/index.js', ...(await readdir(resolve(dist, 'assets'))).filter(f => f.startsWith('options-') && f.endsWith('.js')).map(f => 'assets/' + f)];
  const artifacts = await Promise.all(paths.map(async path => ({ path, sha256: hash(await readFile(resolve(dist, path))) })));
  await writeFile(output, JSON.stringify({ evidenceType: 'synthetic actual Chromium delayed New discovery', revision, dist, browser: context.browser()?.version(), runnerSha256: hash(await readFile(new URL(import.meta.url))), artifacts, preflight, results }, null, 2) + '\n');
  console.log(JSON.stringify(results.map(r => ({ mode: r.mode, afterFocus: r.afterFocus, afterFields: r.afterFields, afterSearch: r.afterSearch, savedUnchanged: r.savedUnchanged, probe: r.probe }))));
} finally { await context?.close(); await rm(profile, { recursive: true, force: true }); }
