import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFile, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual as equal } from 'node:util';
import { installGuards, verifyGuards } from '../../manager-render-diagnosis-v1/observer.mjs';

const [sourceArg, revision, expectedContentSha, output] = process.argv.slice(2);
if (!output) throw Error('SOURCE REVISION EXPECTED_CONTENT_SHA OUTPUT required');
const source = resolve(sourceArg), dist = resolve(source, 'dist');
const hash = value => createHash('sha256').update(value).digest('hex');
const content = await readFile(resolve(dist, 'content/index.js'));
if (hash(content) !== expectedContentSha) throw Error('Approved content digest mismatch; no browser launched');
const scenarioBytes = await readFile(new URL('./scenarios.json', import.meta.url)), spec = JSON.parse(scenarioBytes);
const fixtureBytes = await readFile(new URL('./fixture.json', import.meta.url)), fixture = JSON.parse(fixtureBytes);
const temporary = await mkdtemp(resolve(tmpdir(), 'pd-island-structural-'));
const server = createServer((_request, response) => {
  response.setHeader('Content-Type', 'text/html; charset=utf-8');
  response.end('<!doctype html><title>Owned structural editable islands</title><style>body{background:#181b22;color:#eee;font:15px sans-serif}#root{margin:100px 16px 20px;padding:16px;min-height:90px;border:1px solid #999}#ready{width:200px}</style><div id="root" contenteditable="true" tabindex="0"></div><textarea id="ready" aria-label="Owned readiness calibration"></textarea>');
});
await new Promise((done, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', done); });
const origin = `http://127.0.0.1:${server.address().port}`;
const report = { revision, source, contentSha256: hash(content), runnerSha256: hash(await readFile(new URL(import.meta.url))), scenariosSha256: hash(scenarioBytes), fixtureSha256: hash(fixtureBytes), evidenceType: 'synthetic actual MV3 manager/background/content with real persisted usage, owned locked DOM fixtures', results: [] };
let context;
const save = () => writeFile(output, JSON.stringify(report, null, 2) + '\n');
const stripUsage = ({ usageCount, useCount, lastUsedAt, hostUseStats, ...authored }) => authored;

const watchdog = setTimeout(() => { report.watchdogExpired = true; void context?.close(); }, 120000);
try {
  context = await chromium.launchPersistentContext(resolve(temporary, 'profile'), { headless: true, timeout: 30000, executablePath: chromium.executablePath(), permissions: [], viewport: spec.environment.viewport, colorScheme: 'dark', args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`] });
  report.browser = context.browser()?.version();
  await installGuards(context);
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker', { timeout: 10000 });
  const extensionId = new URL(worker.url()).host, extensionOrigin = `chrome-extension://${extensionId}`;
  const manager = await context.newPage(); manager.setDefaultTimeout(5000);
  await manager.goto(extensionOrigin + '/src/options/index.html');
  await manager.getByLabel('Prompt title', { exact: true }).waitFor();
  report.managerGuard = await verifyGuards(manager);
  const send = message => manager.evaluate(async message => { const response = await chrome.runtime.sendMessage(message); if (!response?.ok) throw Error(response?.error); return response.data; }, message);
  const settings = await send({ type: 'SETTINGS_GET' });

  for (const scenario of spec.cases) {
    const result = { id: scenario.id, mode: scenario.mode, states: [], checks: {}, errors: [] };
    report.results.push(result);
    await send({ type: 'PROMPTS_REPLACE_ALL', prompts: [fixture] });
    await send({ type: 'SETTINGS_SAVE', settings: { ...settings, theme: 'dark', trigger: ';;', disabledHosts: [], insertionMode: scenario.mode, telemetryEnabled: false } });
    result.savedBefore = await send({ type: 'PROMPTS_LIST' });
    const page = await context.newPage(); page.setDefaultTimeout(5000);
    page.on('pageerror', error => result.errors.push(String(error)));
    const cdp = await context.newCDPSession(page); let isolated;
    cdp.on('Runtime.executionContextsCleared', () => { isolated = undefined; });
    cdp.on('Runtime.executionContextCreated', ({ context }) => { if (context.origin === extensionOrigin && context.auxData?.type === 'isolated') isolated = context.id; });
    await cdp.send('Runtime.enable');
    await page.goto(origin + '/');
    await page.locator('#promptdeck-root').waitFor({ state: 'attached' });
    result.mainGuard = await verifyGuards(page);
    if (isolated === undefined) throw Error('Actual isolated extension world unavailable');
    const guarded = await cdp.send('Runtime.evaluate', { contextId: isolated, awaitPromise: true, returnByValue: true, expression: `(async()=>{const calls=[];const clipboard=Object.freeze(Object.fromEntries(['read','readText','write','writeText'].map(method=>[method,async()=>{calls.push(method);throw Error('Owned island clipboard barrier')}])));Object.defineProperty(navigator,'clipboard',{configurable:false,value:clipboard});const native=document.execCommand.bind(document);const exec=(command,...args)=>{if(['copy','cut','paste'].includes(String(command).trim().toLowerCase())){calls.push('exec:'+command);return false}return native(command,...args)};document.execCommand=exec;globalThis.__islandGuard={calls,intact:()=>navigator.clipboard===clipboard&&document.execCommand===exec};let rejected=0;for(const method of ['read','readText','write','writeText'])try{await navigator.clipboard[method]('synthetic preflight')}catch{rejected++}const commands=['copy','cut','paste'].map(c=>document.execCommand(c)),observed=[...calls];calls.length=0;return{runtimeId:chrome.runtime.id,rejected,commands,observed,intact:__islandGuard.intact()}})()` });
    result.isolatedGuard = guarded.result?.value;
    if (guarded.exceptionDetails || result.isolatedGuard?.runtimeId !== extensionId || result.isolatedGuard.rejected !== 4 || result.isolatedGuard.commands.some(Boolean) || result.isolatedGuard.observed.length !== 7 || !result.isolatedGuard.intact) throw Error('Actual isolated-world clipboard preflight failed');
    // An actual visible query establishes controller readiness without mocking its reads.
    let ready = false;
    for (let attempt = 0; attempt < 8; attempt++) {
      await page.getByLabel('Owned readiness calibration').fill(';;orchid');
      await page.waitForTimeout(75);
      ready = await page.evaluate(title => document.getElementById('promptdeck-root').shadowRoot.querySelector('.pd-title').textContent === title, fixture.title);
      if (ready) break;
    }
    result.ready = ready;
    if (!ready) throw Error('Actual persisted prompt readiness was not established');
    await page.keyboard.press('Escape');
    await page.evaluate(({ id, body }) => {
      const root = document.getElementById('root');
      root.contentEditable = id === 'plaintext-adjacent-positive' ? 'plaintext-only' : 'true';
      if (id === 'covered-reenabled-only-false-wrapper') root.innerHTML = '<span id="left">PRE ;;or</span><span id="island" contenteditable="false"><span id="inner" contenteditable="true">ch</span></span><span id="right">id|POST</span>';
      else if (id === 'reenabled-child-inside-false-positive') root.innerHTML = '<span id="outer" contenteditable="false"><span id="marker">LOCKED-MARKER|</span><span id="command" contenteditable="true" tabindex="0">PRE ;;orchid|POST</span></span>';
      else if (id.includes('beforeinput')) root.innerHTML = '<span id="command">PRE ;;orchid</span><span id="tail">|TAIL</span>';
      else root.innerHTML = '<span id="command">PRE ;;orchid</span><span id="island" contenteditable="false">|LOCKED|</span><span id="tail">POST</span>';
      window.__refs = { root };
      for (const element of root.querySelectorAll('[id]')) { window.__refs[element.id] = element; if (element.firstChild?.nodeType === Node.TEXT_NODE) window.__refs[element.id + 'Text'] = element.firstChild; }
      window.__before = []; window.__inputs = []; window.__hostEnter = 0; window.__hookCount = 0; window.__postHost = null;
      window.__localSnapshot = () => {
        const selection = getSelection(), node = value => { if (!value) return null; return { ref: Object.entries(window.__refs).find(([, n]) => n === value)?.[0] ?? null, type: value.nodeType, parentId: value.parentElement?.id ?? null, text: value.textContent, connected: value.isConnected }; };
        const offset = (n, v) => { if (!n || !root.contains(n)) return null; const r = document.createRange(); r.selectNodeContents(root); r.setEnd(n, v); return r.toString().length; };
        return { html: root.innerHTML, text: root.textContent, rootEditable: root.isContentEditable, rootMode: root.contentEditable, focus: document.activeElement?.id, selection: { anchor: node(selection.anchorNode), anchorOffset: selection.anchorOffset, focus: node(selection.focusNode), focusOffset: selection.focusOffset, offsets: [offset(selection.anchorNode, selection.anchorOffset), offset(selection.focusNode, selection.focusOffset)] }, refs: Object.fromEntries(Object.entries(window.__refs).map(([name, n]) => [name, { connected: n.isConnected, sameId: n.nodeType !== Node.ELEMENT_NODE || !n.id || document.getElementById(n.id) === n, text: n.textContent, html: n.nodeType === Node.ELEMENT_NODE ? n.outerHTML : undefined, editable: n.nodeType === Node.ELEMENT_NODE ? n.isContentEditable : n.parentElement?.isContentEditable }])) };
      };
      root.addEventListener('keydown', event => { if (event.key === 'Enter') { window.__hostEnter++; event.preventDefault(); } });
      root.addEventListener('beforeinput', event => {
        window.__before.push({ data: event.data, inputType: event.inputType, trusted: event.isTrusted, target: event.target.id });
        if (event.data !== body || !id.includes('beforeinput') || window.__hookCount) return;
        window.__hookCount++;
        if (id === 'ask-beforeinput-locks-descendant-new-selection') {
          document.getElementById('command').contentEditable = 'false';
          const tail = document.getElementById('tail').firstChild;
          getSelection().setBaseAndExtent(tail, 4, tail, 1);
        }
        window.__postHost = window.__localSnapshot();
      }, true);
      root.addEventListener('input', event => window.__inputs.push({ data: event.data, inputType: event.inputType, trusted: event.isTrusted, target: event.target.id }));
      const target = id === 'reenabled-child-inside-false-positive' ? document.getElementById('command') : root;
      target.focus({ preventScroll: true });
      const range = document.createRange();
      if (id === 'covered-reenabled-only-false-wrapper') range.setStart(document.getElementById('right').firstChild, 2);
      else range.setStart(document.getElementById('command').firstChild, 'PRE ;;orchid'.length);
      range.collapse(true); getSelection().removeAllRanges(); getSelection().addRange(range);
      target.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: ';;orchid' }));
    }, { id: scenario.id, body: fixture.body });

    async function snapshot(label) {
      await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
      const observed = await page.evaluate(() => { const root = document.getElementById('promptdeck-root').shadowRoot.querySelector('.pd-root'); return { host: window.__localSnapshot(), paletteHidden: root.hidden, paletteText: root.hidden ? '' : root.innerText, before: window.__before, inputs: window.__inputs, hostEnter: window.__hostEnter, hookCount: window.__hookCount, postHost: window.__postHost, mainGuard: { intact: window.__pd062Guard.intact(), calls: [...window.__pd062Guard.calls] } }; });
      const guard = await cdp.send('Runtime.evaluate', { contextId: isolated, returnByValue: true, expression: '({intact:__islandGuard.intact(),calls:[...__islandGuard.calls]})' });
      if (guard.exceptionDetails || !guard.result?.value?.intact || !observed.mainGuard.intact) throw Error('Owned clipboard guard identity changed');
      const state = { label, ...observed, isolatedGuard: guard.result.value };
      result.states.push(state); await save(); return state;
    }
    const before = await snapshot('prepared-command');
    await page.keyboard.press('Enter');
    if (scenario.mode === 'ask') {
      await page.locator('#promptdeck-root').getByRole('button', { name: 'Insert selected prompt', exact: true }).waitFor();
      await snapshot('actual-ask-choice');
      await page.locator('#promptdeck-root').getByRole('button', { name: 'Insert selected prompt', exact: true }).click();
    }
    await page.waitForTimeout(200);
    const after = await snapshot('after-action');
    result.savedAfter = await send({ type: 'PROMPTS_LIST' });
    const beforePrompt = result.savedBefore[0], afterPrompt = result.savedAfter[0];
    const insertInputs = after.inputs.filter(event => event.data === fixture.body);
    const insertBefore = after.before.filter(event => event.data === fixture.body);
    if (scenario.id === 'covered-reenabled-only-false-wrapper') {
      result.checks = { preparedStructure: before.host.rootEditable && before.host.refs.left.editable && before.host.refs.right.editable && !before.host.refs.island.editable && before.host.refs.inner.editable, exactLockedWrapper: equal(before.host.refs.island, after.host.refs.island), exactInnerChild: equal(before.host.refs.inner, after.host.refs.inner), hostKeyDelivered: after.hostEnter === 1, exactHostRetained: equal(before.host, after.host), noInsertionEvents: insertInputs.length === 0 && insertBefore.length === 0, exactPersistedRecord: equal(result.savedBefore, result.savedAfter) };
    } else if (scenario.id === 'ask-beforeinput-locks-descendant-new-selection') {
      result.checks = { hookReached: after.hookCount === 1 && insertBefore.length >= 1, descendantOnlyLoss: after.postHost?.rootEditable === true && after.postHost?.refs.command.editable === false, newerBackwardSelection: after.postHost?.selection.anchor?.ref === 'tailText' && after.postHost?.selection.focus?.ref === 'tailText' && after.postHost?.selection.anchorOffset === 4 && after.postHost?.selection.focusOffset === 1, exactHostOwned: equal(after.postHost, after.host), noInsertionInput: insertInputs.length === 0, exactPersistedRecord: equal(result.savedBefore, result.savedAfter) };
    } else {
      const expectedText = scenario.id === 'reenabled-child-inside-false-positive' ? 'LOCKED-MARKER|PRE ' + fixture.body + '|POST' : scenario.id.includes('beforeinput') ? 'PRE ' + fixture.body + '|TAIL' : 'PRE ' + fixture.body + '|LOCKED|POST';
      const expectedCaret = scenario.id === 'reenabled-child-inside-false-positive' ? 'LOCKED-MARKER|PRE '.length + fixture.body.length : 'PRE '.length + fixture.body.length;
      result.checks = { exactInsertion: after.host.text === expectedText && equal(after.host.selection.offsets, [expectedCaret, expectedCaret]), focusRetained: after.host.focus === before.host.focus, oneNativeInput: insertInputs.filter(event => event.trusted).length === 1, oneExtensionNotification: insertInputs.filter(event => !event.trusted).length === 1, onePersistedUsage: afterPrompt.usageCount === beforePrompt.usageCount + 1 && afterPrompt.useCount === beforePrompt.useCount + 1 && afterPrompt.hostUseStats?.['127.0.0.1']?.useCount === 1, authoredExact: equal(stripUsage(beforePrompt), stripUsage(afterPrompt)) };
      if (before.host.refs.island) result.checks.lockedNeighborExact = equal(before.host.refs.island, after.host.refs.island);
      if (scenario.id === 'reenabled-child-inside-false-positive') result.checks.reenabledNotBlanketRejected = before.host.refs.command.editable && !before.host.refs.outer.editable && after.host.refs.outer.connected && after.host.refs.outer.sameId && equal(before.host.refs.marker, after.host.refs.marker);
      if (scenario.id.includes('beforeinput')) result.checks.sameHookPositive = after.hookCount === 1 && insertBefore.length >= 1;
    }
    result.checks.zeroClipboard = result.states.every(state => state.mainGuard.calls.length === 0 && state.isolatedGuard.calls.length === 0);
    result.checks.noPageErrors = result.errors.length === 0;
    result.passed = Object.values(result.checks).every(Boolean);
    await cdp.detach(); await page.close(); await save();
  }
} catch (error) { report.observerFailure = String(error.stack ?? error); }
finally {
  clearTimeout(watchdog);
  await context?.close(); await new Promise(done => server.close(done)); await rm(temporary, { recursive: true, force: true });
  report.cleanup = { browserClosed: true, serverClosed: true, ownedProfileRemoved: true };
  report.passed = report.results.filter(result => result.passed).length; report.total = report.results.length; await save();
}
console.log(JSON.stringify({ passed: report.passed, total: report.total, observerFailure: report.observerFailure, results: report.results.map(({ id, checks }) => ({ id, checks })), cleanup: report.cleanup }, null, 2));
