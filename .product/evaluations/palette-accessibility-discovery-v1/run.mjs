import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { mkdtemp, readFile, readdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
const [distArg, revision, output] = process.argv.slice(2);
if (!output) throw Error('Usage: run.mjs DIST REVISION OUTPUT_JSON');
const dist = resolve(distArg), directory = await mkdtemp(resolve(tmpdir(), 'pd-palette-ax-'));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const pause = ms => new Promise(done => setTimeout(done, ms));
const server = createServer((_request, response) => {
  response.setHeader('Content-Type', 'text/html');
  response.end('<!doctype html><title>Synthetic local palette AX target</title><label>Host prompt<textarea aria-label="Host prompt"></textarea></label>');
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
let context;
try {
  context = await chromium.launchPersistentContext(resolve(directory, 'profile'), {
    headless: true, executablePath: chromium.executablePath(), viewport: { width: 1280, height: 800 }, permissions: [],
    args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`]
  });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
  const manager = await context.newPage(); manager.setDefaultTimeout(5000);
  await manager.goto(`chrome-extension://${new URL(worker.url()).host}/src/options/index.html`);
  await manager.getByLabel('Prompt title', { exact: true }).waitFor();
  const send = message => manager.evaluate(async message => { const r = await chrome.runtime.sendMessage(message); if (!r.ok) throw Error(r.error); return r.data; }, message);
  const seed = (await send({ type: 'PROMPTS_LIST' }))[0];
  const date = '2026-01-01T00:00:00.000Z';
  const fixture = (suffix, body) => ({ ...seed, id: 'ax-' + suffix, command: '/common-' + suffix, title: 'Common ' + suffix + ' note', aliases: [], tags: [], description: 'Shared retrieval cue', variables: {}, variants: [], body, defaultVersionId: 'v1', versions: [{ ...seed.versions[0], id: 'v1', promptId: 'ax-' + suffix, content: body, createdAt: date, isDefault: true }], usageCount: 0, useCount: 0, createdAt: date, updatedAt: date, hostUseStats: {} });
  const fixtures = [fixture('alpha', 'ALPHA-EXACT'), fixture('beta', 'BETA-EXACT')];
  await send({ type: 'PROMPTS_REPLACE_ALL', prompts: fixtures });
  const storedBefore = await send({ type: 'PROMPTS_LIST' });
  async function host() {
    const page = await context.newPage(); page.setDefaultTimeout(5000);
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.locator('#promptdeck-root').waitFor({ state: 'attached' }); await pause(150);
    return page;
  }
  async function snapshot(page, label) {
    const session = await context.newCDPSession(page);
    await session.send('Accessibility.enable');
    const ax = await session.send('Accessibility.getFullAXTree');
    await session.detach();
    const dom = await page.evaluate(() => {
      const editable = document.querySelector('textarea');
      const shadow = document.querySelector('#promptdeck-root').shadowRoot;
      const palette = shadow.querySelector('.pd-root');
      const main = shadow.querySelector('.pd-pill-main');
      const menu = shadow.querySelector('[role="listbox"]');
      const active = document.activeElement;
      const attributes = element => Object.fromEntries(element.getAttributeNames().map(name => [name, element.getAttribute(name)]));
      return {
        active: { tag: active.tagName, name: active.getAttribute('aria-label'), hostRetainsFocus: active === editable, attributes: attributes(active), value: active.value, selection: [active.selectionStart, active.selectionEnd, active.selectionDirection] },
        palette: { visible: !palette.hidden, text: palette.textContent, attributes: attributes(palette) },
        main: { text: main.textContent, attributes: attributes(main) },
        menu: { hidden: menu.hidden, attributes: attributes(menu), focused: shadow.activeElement === menu },
        options: [...shadow.querySelectorAll('[role="option"]')].filter(e => !e.hidden).map(e => ({ text: e.textContent, attributes: attributes(e), focused: shadow.activeElement === e })),
        liveOrStatus: [...document.querySelectorAll('[aria-live],[role="status"],[role="alert"]'), ...shadow.querySelectorAll('[aria-live],[role="status"],[role="alert"]')].map(e => ({ tag: e.tagName, text: e.textContent, attributes: attributes(e) }))
      };
    });
    const exposed = ax.nodes.filter(node => !node.ignored).map(node => ({ nodeId: node.nodeId, backendDOMNodeId: node.backendDOMNodeId, role: node.role?.value, name: node.name?.value, value: node.value?.value, properties: node.properties }));
    return { label, dom, ax, exposed, focusedAX: exposed.filter(node => node.properties?.some(p => p.name === 'focused' && p.value?.value === true)), activeDescendantAX: exposed.filter(node => node.properties?.some(p => p.name === 'activedescendant')), liveStatusAX: exposed.filter(node => ['status', 'alert'].includes(node.role) || node.properties?.some(p => ['live', 'atomic', 'relevant'].includes(p.name))) };
  }
  const first = await host();
  const field = first.getByLabel('Host prompt', { exact: true });
  await field.fill('BEFORE\n\nAFTER'); await field.evaluate(e => e.setSelectionRange(7, 7));
  await first.keyboard.type(';;common'); await first.locator('.pd-title').filter({ hasText: 'Common alpha note' }).waitFor();
  const collapsed = await snapshot(first, 'two-results-collapsed');
  await first.keyboard.press('Control+ArrowDown'); await first.locator('[role="listbox"]').waitFor({ state: 'visible' });
  const expanded = await snapshot(first, 'expanded-before-arrow');
  await first.keyboard.press('ArrowDown'); await first.locator('.pd-title').filter({ hasText: 'Common beta note' }).waitFor();
  const changed = await snapshot(first, 'expanded-after-arrow');
  await first.keyboard.press('Enter');
  await first.waitForFunction(() => document.querySelector('textarea').value === 'BEFORE\nBETA-EXACT\nAFTER');
  const inserted = { value: await field.inputValue(), active: await field.evaluate(e => ({ focused: document.activeElement === e, selection: [e.selectionStart, e.selectionEnd, e.selectionDirection] })), storedAfter: await send({ type: 'PROMPTS_LIST' }) };
  await first.close();
  const second = await host();
  const missField = second.getByLabel('Host prompt', { exact: true });
  await missField.fill('BEFORE\n\nAFTER'); await missField.evaluate(e => e.setSelectionRange(7, 7));
  await second.keyboard.type(';;not-a-known-command');
  await second.locator('.pd-title').filter({ hasText: 'No matching prompt' }).waitFor();
  const miss = await snapshot(second, 'query-with-no-matching-prompt');
  const beforeEnter = await missField.inputValue(); await second.keyboard.press('Enter'); await pause(100);
  const missAfterEnter = { value: await missField.inputValue(), expectedUnchanged: beforeEnter, storedAfter: await send({ type: 'PROMPTS_LIST' }) };
  await second.close();
  const paths = ['manifest.json','background/index.js','content/index.js',...(await readdir(resolve(dist,'assets'))).filter(f=>/^options-.*\.js$/.test(f)).map(f=>'assets/'+f)];
  const artifacts = await Promise.all(paths.map(async path => ({ path, sha256: hash(await readFile(resolve(dist,path))) })));
  const report = { evidenceType: 'synthetic actual headless Chromium AX and DOM discovery', revision, dist, browser: context.browser()?.version(), browserBoundary: 'headless:true explicit local profile and loopback target; empty granted permissions; no native windows, OS input or clipboard', runnerSha256: hash(await readFile(new URL(import.meta.url))), artifacts, fixtures, storedBefore, trials: [{ id: 'selection-and-direct-insert', snapshots: [collapsed,expanded,changed], inserted }, { id: 'no-match', snapshot: miss, afterEnter: missAfterEnter }] };
  await writeFile(output,JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify({ selection: { collapsedName: collapsed.exposed.find(n=>n.role==='button'&&n.name==='Toggle PromptDeck results')?.name, hostFocusBefore: expanded.dom.active.hostRetainsFocus, hostFocusAfter: changed.dom.active.hostRetainsFocus, selectedBefore: expanded.dom.options.filter(o=>o.attributes['aria-selected']==='true').map(o=>o.text), selectedAfter: changed.dom.options.filter(o=>o.attributes['aria-selected']==='true').map(o=>o.text), liveStatusBefore: expanded.dom.liveOrStatus, liveStatusAfter: changed.dom.liveOrStatus, inserted: inserted.value }, miss: { hostFocus: miss.dom.active.hostRetainsFocus, mainName: miss.dom.main.attributes['aria-label'], visibleTitle: miss.dom.main.text, liveStatus: miss.dom.liveOrStatus, unchangedOnEnter: missAfterEnter.value===beforeEnter } }));
} finally { await context?.close(); await new Promise(done => server.close(done)); await rm(directory,{recursive:true,force:true}); }
