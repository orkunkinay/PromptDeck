import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual as equal } from 'node:util';

const [distArg, revision, output, imageArg] = process.argv.slice(2);
if (!output) throw Error('Usage: run.mjs DIST REVISION OUTPUT_JSON [IMAGE_DIR]');
const dist = resolve(distArg);
await readFile(resolve(dist, 'manifest.json'));
const directory = await mkdtemp(resolve(tmpdir(), 'pd-palette-independent-'));
const images = imageArg ? resolve(imageArg) : null;
if (images) await mkdir(images, { recursive: true });
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const pause = ms => new Promise(done => setTimeout(done, ms));
const results = [], snapshots = [];
const html = '<!doctype html><title>Independent dark editable host</title><style>body{background:#181b22;color:#eee;margin:16px;font:14px monospace}#host{margin-top:190px;border:1px solid #777;min-height:70px;padding:12px}#host-canary-root{position:static;width:180px;color:rgb(30,190,110)}[hidden]{display:block!important}.pd-option{padding:3px;color:rgb(210,10,80)}#host-canary{width:160px;height:23px}</style><div class="pd-root" id="host-canary-root"><button hidden class="pd-option" id="host-canary">Host canary</button></div><div contenteditable="true" role="textbox" aria-label="Independent editor" id="host"></div><button id="next">Host next</button>';
const server = createServer((_request, response) => { response.setHeader('Content-Type', 'text/html'); response.end(html); });
await new Promise(done => server.listen(0, '127.0.0.1', done));
let context;
try {
  context = await chromium.launchPersistentContext(resolve(directory, 'profile'), { headless: true, executablePath: chromium.executablePath(), viewport: { width: 440, height: 720 }, colorScheme: 'dark', permissions: [], args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`] });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
  const origin = `chrome-extension://${new URL(worker.url()).host}`, manager = await context.newPage(); manager.setDefaultTimeout(5000);
  await manager.goto(origin + '/src/options/index.html'); await manager.getByLabel('Prompt title', { exact: true }).waitFor();
  const send = message => manager.evaluate(async message => { const r = await chrome.runtime.sendMessage(message); if (!r.ok) throw Error(r.error); return r.data; }, message);
  const seed = (await send({ type: 'PROMPTS_LIST' }))[0], stamp = '2026-03-01T00:00:00.000Z';
  const fixture = suffix => ({ ...seed, id: 'independent-' + suffix, command: '/indigo-' + suffix, title: 'Indigo ' + suffix, description: 'Independent menu fixture', aliases: [], tags: ['alpha', 'beta'].includes(suffix) ? ['duo'] : [], variables: {}, variants: [], body: 'EXACT-' + suffix + '-Ω', defaultVersionId: 'v1', versions: [{ ...seed.versions[0], id: 'v1', promptId: 'independent-' + suffix, content: 'EXACT-' + suffix + '-Ω', createdAt: stamp, isDefault: true }], usageCount: 0, useCount: 0, hostUseStats: {}, createdAt: stamp, updatedAt: stamp });
  const fixtures = ['alpha', 'beta', 'gamma', 'delta'].map(fixture);
  await send({ type: 'PROMPTS_REPLACE_ALL', prompts: fixtures });
  const settings = await send({ type: 'SETTINGS_GET' }); await send({ type: 'SETTINGS_SAVE', settings: { ...settings, insertionMode: 'prefer-direct', theme: 'dark' } });
  async function host() {
    const page = await context.newPage(); page.setDefaultTimeout(5000);
    const cdp = await context.newCDPSession(page); let isolated;
    cdp.on('Runtime.executionContextsCleared', () => { isolated = undefined; });
    cdp.on('Runtime.executionContextCreated', ({ context }) => { if (context.origin === origin && context.auxData?.type === 'isolated') isolated = context.id; });
    await cdp.send('Runtime.enable'); await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.locator('#promptdeck-root').waitFor({ state: 'attached' });
    if (isolated === undefined) throw Error('Missing isolated content-script context');
    const instrument = await cdp.send('Runtime.evaluate', { contextId: isolated, awaitPromise: true, returnByValue: true, expression: '(async()=>{document.documentElement.dataset.independentCopies="0";const rejectCopy=()=>{document.documentElement.dataset.independentCopies=String(+document.documentElement.dataset.independentCopies+1);throw Error("Clipboard disabled by independent fixture")};Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:async()=>rejectCopy()}});document.execCommand=command=>{if(command==="copy")return rejectCopy();return false;};let rejected=0;try{await navigator.clipboard.writeText("SYNTHETIC GUARD PREFLIGHT")}catch{rejected++}try{document.execCommand("copy")}catch{rejected++}const calls=+document.documentElement.dataset.independentCopies;document.documentElement.dataset.independentCopies="0";return{rejected,calls,runtimeId:chrome.runtime.id}})()' });
    if (instrument.exceptionDetails || instrument.result?.value?.rejected !== 2 || instrument.result?.value?.calls !== 2 || instrument.result?.value?.runtimeId !== new URL(worker.url()).host) throw Error('Clipboard guard preflight failed');
    await pause(150); return { guardPreflight: instrument.result.value, page, cdp, field: page.getByRole('textbox', { name: 'Independent editor', exact: true }), palette: page.locator('#promptdeck-root') };
  }
  async function query(h, text) {
    await h.field.fill(text); await h.field.focus();
    await h.page.waitForFunction(() => { const s = document.querySelector('#promptdeck-root').shadowRoot; return !s.querySelector('.pd-root').hidden; });
    await pause(50);
  }
  async function snapshot(h, label) {
    const dom = await h.page.evaluate(() => {
      const host = document.querySelector('#host'), shadow = document.querySelector('#promptdeck-root').shadowRoot;
      const rect = element => { const b = element.getBoundingClientRect(); const hit = b.width > 0 && b.height > 0 ? shadow.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2) : null; return { x: b.x, y: b.y, width: b.width, height: b.height, rectangles: element.getClientRects().length, hit: Boolean(hit && (hit === element || element.contains(hit))) }; };
      const item = element => ({ id: element.id, text: element.textContent.trim(), name: element.getAttribute('aria-label'), hidden: element.hidden, display: getComputedStyle(element).display, selected: element.getAttribute('aria-selected'), ...rect(element) });
      const selection = getSelection();
      const offset = (node, value) => { if (!node || !host.contains(node)) return null; const r = document.createRange(); r.selectNodeContents(host); r.setEnd(node, value); return r.toString().length; };
      const canary = document.querySelector('#host-canary'), root = document.querySelector('#host-canary-root'), style = getComputedStyle(canary);
      return { host: { text: host.textContent, focused: document.activeElement === host, selection: [offset(selection.anchorNode, selection.anchorOffset), offset(selection.focusNode, selection.focusOffset)] }, root: item(shadow.querySelector('.pd-root')), menu: item(shadow.querySelector('[role="listbox"]')), options: [...shadow.querySelectorAll('[role="option"]')].map(item), ask: item(shadow.querySelector('.pd-ask')), actions: [...shadow.querySelectorAll('.pd-ask button')].map(item), canary: { hidden: canary.hidden, display: style.display, padding: style.padding, color: style.color, width: style.width, height: style.height, rootPosition: getComputedStyle(root).position, rootColor: getComputedStyle(root).color }, copies: +document.documentElement.dataset.independentCopies };
    });
    const ax = await h.cdp.send('Accessibility.getFullAXTree');
    const exposed = ax.nodes.filter(n => !n.ignored).map(n => ({ role: n.role?.value, name: n.name?.value, properties: n.properties }));
    const result = { label, guardPreflight: h.guardPreflight, dom, exposed, axOptions: exposed.filter(n => n.role === 'option'), axActions: exposed.filter(n => n.role === 'button' && ['Insert selected prompt', 'Copy selected prompt'].includes(n.name)) };
    if (images) { result.screenshot = resolve(images, label + '.png'); await h.page.screenshot({ path: result.screenshot }); }
    snapshots.push(result);
    await writeFile(output + ".snapshots.json", JSON.stringify({ revision, snapshots }, null, 2) + "\n");
    return result;
  }
  const hiddenRows = s => s.dom.options.filter(o => o.hidden).every(o => o.width === 0 && o.height === 0 && o.rectangles === 0 && !o.hit);
  const canaryExact = s => s.dom.canary.hidden && s.dom.canary.display === 'block' && s.dom.canary.padding === '3px' && s.dom.canary.color === 'rgb(210, 10, 80)' && s.dom.canary.rootPosition === 'static' && s.dom.canary.rootColor === 'rgb(30, 190, 110)';
  const noActions = s => s.dom.ask.width === 0 && s.dom.ask.height === 0 && s.dom.actions.every(a => a.width === 0 && a.height === 0 && !a.hit) && s.axActions.length === 0;
  const realNames = s => s.dom.options.filter(o => !o.hidden).map(o => o.text);
  const expectedRows = (s, names) => s.axOptions.length === names.length && s.axOptions.every(n => names.some(name => n.name.startsWith('Indigo ' + name + ', /indigo-' + name + ','))) && s.dom.options.filter(o => o.width > 0 && o.height > 0).length === names.length && hiddenRows(s);
  const bodyFor = title => fixtures.find(p => p.title === title)?.body;
  const cleanAuthored = prompts => prompts.map(({ usageCount, useCount, lastUsedAt, hostUseStats, ...p }) => p);
  const usageOne = (before, after, id) => after.every(p => { const old = before.find(x => x.id === p.id); return p.usageCount === old.usageCount + (p.id === id ? 1 : 0); });
  const record = async (id, observed, checks) => { results.push({ id, observed, checks, passed: Object.values(checks).every(Boolean) }); await writeFile(output, JSON.stringify({ revision, incomplete: true, results }, null, 2) + '\n'); };
  let h = await host(); const before = await send({ type: 'PROMPTS_LIST' });
  await h.field.fill('LEFT  RIGHT'); await h.field.evaluate(e => { const r = document.createRange(); r.setStart(e.firstChild, 5); r.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(r); });
  await h.page.keyboard.type(';;duo'); await h.palette.locator('.pd-title').filter({ hasText: 'Indigo' }).waitFor();
  const collapsed = await snapshot(h, 'dark-two-collapsed'); await h.page.keyboard.press('Control+ArrowDown');
  const expanded = await snapshot(h, 'dark-two-expanded');
  const named = expanded.dom.options.filter(o => !o.hidden), expectedSelectedTitle = named[1]?.text.split('\n')[0];
  const secondTitle = fixtures.find(p => named[1]?.name?.startsWith(p.title + ','))?.title;
  await h.page.keyboard.press('ArrowDown'); const selected = await snapshot(h, 'dark-two-selected');
  const expectedBody = bodyFor(secondTitle), expectedText = selected.dom.host.text.replace(';;duo', expectedBody), expectedCaret = selected.dom.host.text.indexOf(';;duo') + expectedBody.length;
  await h.page.keyboard.press('Enter');
  await h.page.waitForFunction(expected => document.querySelector('#host').textContent === expected, expectedText);
  await h.page.waitForFunction(() => document.querySelector('#promptdeck-root').shadowRoot.querySelector('.pd-root').hidden);
  const inserted = await snapshot(h, 'dark-two-inserted'), after = await send({ type: 'PROMPTS_LIST' }), selectedId = fixtures.find(p => p.title === secondTitle)?.id;
  await record('narrow-dark-two-result-selection-insert', { collapsed, expanded, selected, inserted, before, after, secondTitle, expectedSelectedTitle }, { collapsedOptionsAbsent: collapsed.axOptions.length === 0 && collapsed.dom.options.every(o => o.rectangles === 0), exactTwoOptions: expectedRows(expanded, ['alpha', 'beta']), hostFocusAndCaret: expanded.dom.host.focused && selected.dom.host.focused && equal(expanded.dom.host, selected.dom.host), selectedSecond: selected.dom.options.filter(o => o.selected === 'true').length === 1 && selected.dom.options.find(o => o.selected === 'true')?.name?.startsWith(secondTitle + ','), exactInsert: inserted.dom.host.text === expectedText && inserted.dom.host.focused && inserted.dom.host.selection[0] === expectedCaret && inserted.dom.host.selection[1] === expectedCaret, exactAuthored: equal(cleanAuthored(before), cleanAuthored(after)), oneUse: usageOne(before, after, selectedId), hostCssExact: [collapsed, expanded, selected, inserted].every(canaryExact), zeroClipboard: inserted.dom.copies === 0 });
  await h.cdp.detach(); await h.page.close();
  h = await host(); const filterBefore = await send({ type: 'PROMPTS_LIST' });
  await query(h, ';;indigo'); await h.page.keyboard.press('Control+ArrowDown'); const four = await snapshot(h, 'dark-four-expanded');
  await query(h, ';;duo'); await h.page.keyboard.press('Control+ArrowDown'); const two = await snapshot(h, 'dark-filtered-two');
  await h.palette.getByRole('button', { name: 'Toggle PromptDeck results', exact: true }).click(); const recollapsed = await snapshot(h, 'dark-filtered-collapsed');
  await query(h, ';;unknown-unmatched'); await h.palette.locator('.pd-title').filter({ hasText: 'No matching prompt' }).waitFor(); const miss = await snapshot(h, 'dark-miss');
  const missText = miss.dom.host.text; await h.page.keyboard.press('Enter'); const afterMissEnter = await h.field.textContent();
  await h.page.keyboard.press('Escape'); const escaped = await snapshot(h, 'dark-escaped');
  await query(h, ';;duo'); await h.page.keyboard.press('Control+ArrowDown'); const recovered = await snapshot(h, 'dark-recovered');
  const filterAfter = await send({ type: 'PROMPTS_LIST' });
  await record('four-results-filter-miss-recover', { four, two, recollapsed, miss, afterMissEnter, escaped, recovered }, { fullFour: expectedRows(four, ['alpha', 'beta', 'gamma', 'delta']), filteredTwo: expectedRows(two, ['alpha', 'beta']), collapsedNoOptions: recollapsed.axOptions.length === 0 && recollapsed.dom.options.every(o => o.rectangles === 0), noMatchNoOptions: miss.axOptions.length === 0 && hiddenRows(miss) && miss.dom.host.focused && afterMissEnter === missText, escapeClosed: escaped.dom.root.rectangles === 0 && escaped.axOptions.length === 0, recoveredTwo: expectedRows(recovered, ['alpha', 'beta']), exactSaved: equal(filterBefore, filterAfter), hostCssExact: [four, two, recollapsed, miss, escaped, recovered].every(canaryExact), zeroClipboard: recovered.dom.copies === 0 });
  await h.cdp.detach(); await h.page.close();
  await send({ type: 'SETTINGS_SAVE', settings: { ...settings, insertionMode: 'ask', theme: 'dark' } });
  h = await host(); const askBefore = await send({ type: 'PROMPTS_LIST' });
  await query(h, ';;indigo-alpha'); const beforeChoice = await snapshot(h, 'dark-before-ask');
  await h.page.keyboard.press('Enter'); const pending = await snapshot(h, 'dark-ask-pending');
  await h.page.keyboard.press('Escape'); const cancelled = await snapshot(h, 'dark-ask-cancelled'), afterCancel = await send({ type: 'PROMPTS_LIST' });
  await query(h, 'LEFT ;;indigo-alpha'); await h.page.keyboard.press('Enter'); const pendingAgain = await snapshot(h, 'dark-ask-pending-again');
  await h.palette.getByRole('button', { name: 'Insert selected prompt', exact: true }).click();
  await h.page.waitForFunction(() => document.querySelector('#host').textContent === 'LEFT EXACT-alpha-Ω');
  await h.page.waitForFunction(() => document.querySelector('#promptdeck-root').shadowRoot.querySelector('.pd-root').hidden);
  const askInserted = await snapshot(h, 'dark-ask-inserted'), askAfter = await send({ type: 'PROMPTS_LIST' });
  await record('ask-actions-appear-only-on-choice', { beforeChoice, pending, cancelled, afterCancel, pendingAgain, askInserted, askBefore, askAfter }, { beforeAbsent: noActions(beforeChoice), pendingPresent: !pending.dom.ask.hidden && pending.dom.ask.width > 0 && pending.dom.ask.height > 0 && pending.axActions.length === 2 && pending.dom.actions.every(a => a.width > 0 && a.height > 0 && a.hit), pendingRetainsHost: equal(beforeChoice.dom.host, pending.dom.host), cancellationClosed: cancelled.dom.root.rectangles === 0 && cancelled.axActions.length === 0 && equal(askBefore, afterCancel), insertedExact: askInserted.dom.host.text === 'LEFT EXACT-alpha-Ω' && askInserted.dom.host.focused && askInserted.dom.host.selection[0] === 'LEFT EXACT-alpha-Ω'.length && askInserted.dom.host.selection[1] === 'LEFT EXACT-alpha-Ω'.length, oneUse: usageOne(askBefore, askAfter, 'independent-alpha'), actionsCleaned: noActions(askInserted), hostCssExact: [beforeChoice, pending, cancelled, pendingAgain, askInserted].every(canaryExact), zeroClipboard: askInserted.dom.copies === 0 });
  await h.cdp.detach(); await h.page.close();
  const artifacts = await Promise.all(['manifest.json', 'content/index.js', 'background/index.js'].map(async path => ({ path, sha256: hash(await readFile(resolve(dist, path))) })));
  const report = { revision, dist, browser: context.browser()?.version(), evidenceType: 'synthetic isolated headless dark narrow contenteditable palette DOM and AX', headless: true, viewport: { width: 440, height: 720 }, colorScheme: 'dark', permissions: [], runnerSha256: hash(await readFile(new URL(import.meta.url))), scenariosSha256: hash(await readFile(new URL('./scenarios.json', import.meta.url))), artifacts, fixtures, passed: results.filter(r => r.passed).length, total: results.length, results };
  await writeFile(output, JSON.stringify(report, null, 2) + '\n'); console.log(JSON.stringify({ passed: report.passed, total: report.total, results: results.map(({ id, checks }) => ({ id, checks })) }, null, 2));
} finally { await context?.close(); await new Promise(done => server.close(done)); await rm(directory, { recursive: true, force: true }); }
