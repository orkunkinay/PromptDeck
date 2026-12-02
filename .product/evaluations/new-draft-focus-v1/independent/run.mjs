import { chromium } from 'playwright-core';
import { mkdtemp, rm, readFile, readdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual as equal } from 'node:util';

const [distArg, revision, output] = process.argv.slice(2);
if (!output) throw Error('Usage: run.mjs DIST REVISION OUTPUT_JSON');
const dist = resolve(distArg), here = dirname(fileURLToPath(import.meta.url));
const scenarios = JSON.parse(await readFile(resolve(here, 'scenarios.json')));
const runnerBytes = await readFile(fileURLToPath(import.meta.url));
const hash = value => createHash('sha256').update(value).digest('hex');
const profile = await mkdtemp(resolve(tmpdir(), 'pd-new-independent-'));
const results = [], preflight = [];
const pause = ms => new Promise(done => setTimeout(done, ms));
let context;
try {
  context = await chromium.launchPersistentContext(profile, { headless: true, executablePath: chromium.executablePath(), viewport: { width: 1280, height: 900 }, args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`] });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
  const page = await context.newPage(); page.setDefaultTimeout(5000);
  await page.addInitScript(() => {
    const native = chrome.runtime.sendMessage.bind(chrome.runtime);
    window.reviewNew = { native, mode: null, release: null, ready: false, writes: [], reads: 0, forwarded: 0, delivered: 0, handoffs: 0 };
    document.addEventListener('focusin', event => { if (event.target.getAttribute?.('aria-label') === 'Prompt title') window.reviewNew.handoffs++; }, true);
    chrome.runtime.sendMessage = (message, ...args) => {
      const p = window.reviewNew;
      if (['PROMPTS_SAVE', 'PROMPTS_REPLACE_ALL', 'PROMPTS_DELETE', 'SETTINGS_SAVE'].includes(message.type)) p.writes.push(JSON.parse(JSON.stringify(message)));
      if (message.type !== 'PROMPTS_LIST') return native(message, ...args);
      p.reads++;
      if (!p.mode) return native(message, ...args);
      const mode = p.mode; p.mode = null;
      const callback = typeof args.at(-1) === 'function' ? args.at(-1) : null;
      const hold = (response, deliver) => {
        p.ready = true;
        p.reply = JSON.parse(JSON.stringify(response));
        p.release = () => { p.release = null; p.delivered++; deliver(response); };
      };
      if (callback) {
        if (mode === 'fail') { hold({ ok: false, error: 'Independent held New read failed' }, callback); return; }
        p.forwarded++; return native(message, response => hold(response, callback));
      }
      return new Promise((resolveReply, reject) => {
        if (mode === 'fail') { hold({ ok: false, error: 'Independent held New read failed' }, resolveReply); return; }
        p.forwarded++; native(message, ...args).then(response => hold(response, resolveReply), reject);
      });
    };
  });
  const url = `chrome-extension://${new URL(worker.url()).host}/src/options/index.html`;
  await page.goto(url);
  const title = () => page.getByLabel('Prompt title', { exact: true });
  const body = () => page.getByLabel('Prompt content', { exact: true });
  const search = () => page.getByLabel('Search prompts', { exact: true });
  const aliases = () => page.getByLabel('Aliases', { exact: true });
  const note = () => page.getByLabel('Changelog', { exact: true });
  const newButton = () => page.locator('button[aria-label="New prompt"]');
  const save = () => page.getByRole('button', { name: 'Save', exact: true });
  const send = message => page.evaluate(async message => { const response = await window.reviewNew.native(message); if (!response.ok) throw Error(response.error); return response.data; }, message);
  const list = () => send({ type: 'PROMPTS_LIST' });
  await title().waitFor();
  const seed = (await list())[0];
  const fixture = (id, name) => ({ ...seed, id, title: name, command: '/' + id, aliases: [], tags: [], variants: [], variables: {}, body: 'Stored ' + id, defaultVersionId: 'v1', versions: [{ ...seed.versions[0], id: 'v1', promptId: id, content: 'Stored ' + id, isDefault: true }] });
  const first = fixture('independent-focus-alpha', 'Independent alpha'), second = fixture('independent-focus-beta', 'Independent beta');
  const fields = async () => ({ title: await title().inputValue(), body: await body().inputValue(), aliases: await aliases().inputValue(), note: await note().inputValue(), command: await page.getByLabel('Command', { exact: true }).inputValue() });
  const active = () => page.evaluate(() => {
    const e = document.activeElement, b = e.getBoundingClientRect(), hit = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
    return { tag: e.tagName, label: e.getAttribute('aria-label'), text: e.tagName === 'BODY' ? '' : e.textContent.trim(), value: 'value' in e ? e.value : null, selection: 'selectionStart' in e ? [e.selectionStart, e.selectionEnd, e.selectionDirection] : null, visible: b.width > 0 && b.height > 0 && b.x >= 0 && b.y >= 0 && b.right <= innerWidth && b.bottom <= innerHeight && (hit === e || e.contains(hit)) };
  });
  const probe = () => page.evaluate(() => { const p = window.reviewNew; return { reads: p.reads, forwarded: p.forwarded, delivered: p.delivered, writes: p.writes, handoffs: p.handoffs, ready: p.ready, held: Boolean(p.release) }; });
  const sameActive = (a, b) => a.tag === b.tag && a.text === b.text && a.label === b.label && a.value === b.value && equal(a.selection, b.selection);
  const selectRange = (locator, start, end, direction = 'backward') => locator.evaluate((e, r) => { e.focus(); e.setSelectionRange(...r); }, [start, end, direction]);
  async function reset(width = 1280) {
    await page.setViewportSize({ width, height: 900 });
    await send({ type: 'PROMPTS_REPLACE_ALL', prompts: [first, second] });
    await page.reload(); await title().waitFor();
    await page.getByRole('button', { name: first.title + ' ' + first.command, exact: true }).click();
    await page.waitForFunction(() => document.querySelector('[aria-label="Prompt title"]').value === 'Independent alpha');
    await pause(150);
    await page.evaluate(() => Object.assign(window.reviewNew, { mode: null, release: null, ready: false, writes: [], reads: 0, forwarded: 0, delivered: 0, handoffs: 0 }));
  }
  async function startHeld(mode = 'hold') {
    await page.evaluate(mode => { window.reviewNew.mode = mode; }, mode);
    await newButton().click();
    await page.waitForFunction(() => window.reviewNew.ready && window.reviewNew.release);
  }
  async function release() { await page.evaluate(() => window.reviewNew.release()); await page.waitForFunction(() => !document.querySelector('button[aria-label="New prompt"]').disabled); await pause(200); }
  async function freshRetry() {
    await newButton().click();
    await page.locator('[data-pd-editor-new]').waitFor();
    await page.waitForFunction(() => !document.querySelector('button[aria-label="New prompt"]').disabled);
    const a = await active();
    return a.label === 'Prompt title' && a.selection?.[0] === 0 && a.selection?.[1] === a.value.length;
  }
  await reset();
  for (const callback of [true, false]) {
    await page.evaluate(callback => {
      window.reviewNew.mode = 'hold'; window.independentReply = null;
      if (callback) chrome.runtime.sendMessage({ type: 'PROMPTS_LIST' }, response => { window.independentReply = response; });
      else chrome.runtime.sendMessage({ type: 'PROMPTS_LIST' }).then(response => { window.independentReply = response; });
    }, callback);
    await page.waitForFunction(() => window.reviewNew.ready && window.reviewNew.release);
    const before = await probe(); await page.evaluate(() => window.reviewNew.release());
    await page.waitForFunction(() => window.independentReply !== null);
    const response = await page.evaluate(() => window.independentReply);
    preflight.push({ callback, before, after: await probe(), passed: response.ok && response.data.length === 2 });
    await page.evaluate(() => { window.reviewNew.ready = false; });
  }
  for (const id of scenarios) {
    await reset(id.endsWith('375') ? 375 : 1280);
    const savedBefore = await list(), beforeFields = await fields();
    const result = { id, checks: {} };
    if (id.startsWith('normal-keyboard')) {
      await search().focus(); await page.keyboard.press('Tab'); await page.keyboard.press('Enter');
      await page.locator('[data-pd-editor-new]').waitFor(); await pause(150);
      result.focus = await active();
      result.checks.titleSelected = result.focus.label === 'Prompt title' && result.focus.selection?.[0] === 0 && result.focus.selection?.[1] === result.focus.value.length;
      result.checks.visible = result.focus.visible;
      await page.keyboard.type('Independent draft'); result.typed = await fields();
      result.checks.nextTyping = result.typed.title === 'Independent draft';
      result.checks.oneHandoff = (await probe()).handoffs === 1;
    } else if (id === 'held-idle-one-handoff') {
      await startHeld(); await release(); result.focus = await active();
      result.checks.titleSelected = result.focus.label === 'Prompt title' && result.focus.selection?.[0] === 0 && result.focus.selection?.[1] === result.focus.value.length;
      result.checks.oneHandoff = (await probe()).handoffs === 1;
    } else if (id === 'saved-body-caret-through-refresh') {
      await newButton().click(); await page.locator('[data-pd-editor-new]').waitFor();
      await title().fill('Independent created'); await body().fill('First authored body'); await save().click();
      await page.waitForFunction(() => !document.querySelector('[data-pd-editor-new]'));
      const created = (await list()).find(p => p.title === 'Independent created');
      await selectRange(body(), 2, 7); result.beforeFocus = await active(); const handoffs = (await probe()).handoffs;
      await send({ type: 'PROMPTS_RECORD_USAGE', id: created.id }); await pause(350);
      result.afterFocus = await active();
      result.checks.focusCaret = sameActive(result.beforeFocus, result.afterFocus);
      result.checks.noRepeatHandoff = (await probe()).handoffs === handoffs;
      result.checks.saved = (await list()).filter(p => p.id !== created.id).every(p => equal(p, savedBefore.find(x => x.id === p.id)));
      await page.keyboard.type('X'); result.checks.nextTyping = (await body().inputValue()) === 'FiXuthored body';
    } else {
      await startHeld(id === 'superseded-read-failure' ? 'fail' : 'hold');
      if (id === 'raw-alias-edit-backward-selection') {
        await aliases().fill('/later-invalid, '); await note().fill('Unsaved independent note'); await selectRange(aliases(), 2, 9);
      } else if (id === 'search-edited-then-reverted') {
        await search().fill('independent'); await search().fill(''); await selectRange(search(), 0, 0, 'none');
      } else if (id === 'later-focus-only') {
        await search().focus();
      } else if (id === 'navigation-roundtrip') {
        await page.getByRole('button', { name: second.title + ' ' + second.command, exact: true }).click();
        await page.getByRole('button', { name: first.title + ' ' + first.command, exact: true }).click();
        await page.waitForFunction(() => {
          const title = document.querySelector('[aria-label="Prompt title"]');
          const body = document.querySelector('[aria-label="Prompt content"]');
          return title?.value === 'Independent alpha' && body?.value === 'Stored independent-focus-alpha';
        });
      } else if (id === 'superseded-read-failure') {
        await body().fill('Text after the failing New request'); await selectRange(body(), 5, 11);
      }
      result.beforeReleaseFields = await fields(); result.beforeFocus = await active();
      const beforeSearch = await search().inputValue();
      await release(); result.afterFields = await fields(); result.afterFocus = await active();
      result.checks.exactFields = equal(result.beforeReleaseFields, result.afterFields);
      result.checks.noStage = await page.locator('[data-pd-editor-new]').count() === 0;
      result.checks.focusCaret = sameActive(result.beforeFocus, result.afterFocus);
      result.checks.exactSearch = beforeSearch === await search().inputValue();
      if (id === 'superseded-read-failure') result.checks.noStaleFailure = !(await page.locator('main header').innerText()).includes('Independent held New read failed');
      result.checks.freshNew = await freshRetry();
    }
    const savedAfter = await list(); result.probe = await probe();
    if (id !== 'saved-body-caret-through-refresh') {
      result.checks.savedUnchanged = equal(savedBefore, savedAfter);
      result.checks.zeroWrites = result.probe.writes.length === 0;
    }
    result.savedBefore = savedBefore; result.savedAfter = savedAfter; result.beforeFields = beforeFields;
    result.passed = Object.values(result.checks).every(Boolean); results.push(result);
    await writeFile(output, JSON.stringify({ revision, incomplete: true, preflight, results }, null, 2) + '\n');
  }
  const paths = ['manifest.json', 'background/index.js', ...(await readdir(resolve(dist, 'assets'))).filter(name => /\.(js|css)$/.test(name)).map(name => 'assets/' + name)];
  const artifacts = await Promise.all(paths.map(async path => ({ path, sha256: hash(await readFile(resolve(dist, path))) })));
  const result = { revision, dist, evidenceType: 'synthetic actual independent Chromium New challenges', browser: context.browser()?.version(), runnerSha256: hash(runnerBytes), scenariosSha256: hash(await readFile(resolve(here, 'scenarios.json'))), artifacts, preflight, passed: results.filter(r => r.passed).length, total: results.length, results };
  await writeFile(output, JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify({ passed: result.passed, total: result.total, cases: results.map(r => ({ id: r.id, checks: r.checks })) }, null, 2));
} finally { await context?.close(); await rm(profile, { recursive: true, force: true }); }
