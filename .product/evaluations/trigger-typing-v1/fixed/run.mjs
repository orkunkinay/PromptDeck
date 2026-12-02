import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { mkdtemp, cp, readFile, writeFile, rm, access } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';

const [sourceArg, revision, output] = process.argv.slice(2);
if (!output) throw Error('Usage: run.mjs SOURCE FULL_REVISION OUTPUT');
const source = resolve(sourceArg);
const here = dirname(fileURLToPath(import.meta.url));
const scenarioBytes = await readFile(resolve(here, 'scenarios.json'));
const suite = JSON.parse(scenarioBytes);
const digest = value => createHash('sha256').update(value).digest('hex');
const temporary = await mkdtemp(resolve(tmpdir(), 'pd-o71-fixed-'));
const extension = resolve(temporary, 'extension');
const content = await readFile(resolve(source, 'dist/content/index.js'));
const clipboardPrefix = await readFile(resolve(here, 'clipboard-prefix.js'));
await cp(resolve(source, 'dist'), extension, { recursive: true });
await writeFile(resolve(extension, 'content/index.js'), Buffer.concat([clipboardPrefix, Buffer.from('\n'), content]));
const managerHtml = await readFile(resolve(source, 'dist/src/options/index.html'), 'utf8');
const optionsPath = managerHtml.match(/src="([^"]+\.js)"/)?.[1].replace(/^\//, '');
if (!optionsPath) throw Error('Production manager options asset missing');
const server = createServer((_request, response) => {
  response.setHeader('content-type', 'text/html');
  response.end('<!doctype html><title>Owned trigger cue composer</title><textarea aria-label="Owned trigger composer"></textarea>');
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const report = {
  source, revision, evidenceType: suite.evidenceType, node: process.version,
  runnerSha256: digest(await readFile(fileURLToPath(import.meta.url))),
  scenarioSha256: digest(scenarioBytes), clipboardPrefixSha256: digest(clipboardPrefix),
  sourceContentSha256: digest(content), optionsPath,
  optionsSha256: digest(await readFile(resolve(source, 'dist', optionsPath))),
  runtimeMode: 'unmodified sendMessage and real background replies; read-only settings checks and storage change observer',
  results: [], pageErrors: []
};
const pause = milliseconds => new Promise(done => setTimeout(done, milliseconds));
let context;
try {
  context = await chromium.launchPersistentContext(resolve(temporary, 'profile'), {
    headless: true, executablePath: chromium.executablePath(), viewport: { width: 1280, height: 900 },
    args: ['--disable-extensions-except=' + extension, '--load-extension=' + extension]
  });
  report.browser = context.browser()?.version();
  await context.addInitScript(() => {
    window.o71ClipboardAttempts = [];
    const blocked = async name => {
      window.o71ClipboardAttempts.push(name);
      throw Error('O71 owned main-world clipboard blocked');
    };
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true, value: {
        read: async () => blocked('read'), readText: async () => blocked('readText'),
        write: async () => blocked('write'), writeText: async () => blocked('writeText')
      }
    });
    const original = document.execCommand?.bind(document);
    document.execCommand = (name, ...args) => {
      if (/copy|cut|paste/i.test(String(name))) { window.o71ClipboardAttempts.push('execCommand:' + name); return false; }
      return original?.(name, ...args) ?? false;
    };
    for (const name of ['copy', 'cut', 'paste']) window.addEventListener(name, event => {
      window.o71ClipboardAttempts.push('DOM:' + name);
      event.preventDefault();
      event.stopImmediatePropagation();
    }, true);
    window.o71ClipboardGuardInstalled = true;
    window.o71Trace = [];
    window.o71Phase = 'boot';
    window.o71DurableTrigger = undefined;
    const field = () => document.querySelector('[aria-label="PromptDeck trigger"]');
    const sample = (kind, details = {}) => {
      const input = field();
      window.o71Trace.push({
        kind, phase: window.o71Phase, at: Date.now(), value: input?.value,
        caret: input ? [input.selectionStart, input.selectionEnd] : null,
        active: document.activeElement === input,
        latestStorageObservedTrigger: window.o71DurableTrigger,
        ...details
      });
    };
    document.addEventListener('input', event => {
      if (event.target !== field()) return;
      sample('native-input', { data: event.data, inputType: event.inputType, trusted: event.isTrusted });
      setTimeout(() => sample('post-input-timer'), 0);
      requestAnimationFrame(() => sample('post-input-frame'));
    }, true);
    document.addEventListener('keydown', event => {
      if (event.target === field()) sample('keydown', { key: event.key, trusted: event.isTrusted });
    }, true);
    if (globalThis.chrome?.storage?.onChanged) chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local' || !changes['promptdeck.settings']) return;
      const change = changes['promptdeck.settings'];
      window.o71DurableTrigger = change.newValue?.trigger;
      sample('real-storage-change', { change });
    });
  });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
  const manager = await context.newPage();
  manager.setDefaultTimeout(5000);
  manager.on('pageerror', error => report.pageErrors.push(String(error)));
  await manager.goto('chrome-extension://' + new URL(worker.url()).host + '/src/options/index.html');
  const triggerField = manager.getByLabel('PromptDeck trigger', { exact: true });
  const commandField = manager.getByLabel('Command', { exact: true });
  await triggerField.waitFor();
  await commandField.waitFor();
  const send = async message => {
    const reply = await manager.evaluate(message => chrome.runtime.sendMessage(message), message);
    if (!reply?.ok) throw Error('Actual runtime error: ' + JSON.stringify(reply));
    return reply.data;
  };
  const settings = () => send({ type: 'SETTINGS_GET' });
  const list = () => send({ type: 'PROMPTS_LIST' });
  const canonical = '/' + (await commandField.inputValue()).replace(/^\//, '');
  const selected = (await list()).find(prompt => prompt.command === canonical);
  if (!selected) throw Error('Actual selected saved record missing');
  report.selected = selected;
  const savedBody = selected.versions.find(version => version.id === selected.defaultVersionId)?.content;
  if (typeof savedBody !== 'string') throw Error('Actual selected default body missing');
  const otherPreferences = value => {
    const { trigger, ...other } = value;
    return other;
  };
  const authored = prompts => prompts.map(({ usageCount, useCount, lastUsedAt, hostUseStats, ...fields }) => fields);
  const clipboard = page => page.evaluate(() => ({
    main: structuredClone(window.o71ClipboardAttempts ?? []), mainInstalled: window.o71ClipboardGuardInstalled === true,
    isolated: JSON.parse(document.documentElement.getAttribute('data-o71-isolated-clipboard') ?? '[]'),
    isolatedGuard: document.documentElement.getAttribute('data-o71-isolated-guard')
  }));
  const snapshot = async () => ({
    ui: await manager.evaluate(() => {
      const input = document.querySelector('[aria-label="PromptDeck trigger"]');
      return {
        value: input.value, caret: [input.selectionStart, input.selectionEnd],
        focused: document.activeElement === input, trace: structuredClone(window.o71Trace),
        codes: [...document.querySelectorAll('main code')].filter(element => element.getClientRects().length).map(element => element.textContent),
        clipboard: structuredClone(window.o71ClipboardAttempts)
      };
    }),
    saved: await settings()
  });
  const selectAll = (await manager.evaluate(() => navigator.platform)).includes('Mac') ? 'Meta+A' : 'Control+A';

  async function reuseVisibleCue(stable) {
    const expectedCue = (stable.saved.trigger || ';;') + selected.command.slice(1);
    const code = manager.locator('main code').filter({ hasText: expectedCue });
    const exact = [];
    for (const element of await code.all()) if (await element.innerText() === expectedCue) exact.push(element);
    if (exact.length !== 1) return { expectedCue, error: 'One exact saved cue not present', checks: { visibleFinalCue: false } };
    await exact[0].scrollIntoViewIfNeeded();
    const usedString = await exact[0].innerText();
    const cueBox = await exact[0].boundingBox();
    const visible = await exact[0].isVisible();
    const host = await context.newPage();
    host.setDefaultTimeout(5000);
    await host.goto('http://127.0.0.1:' + server.address().port + '/');
    await host.waitForFunction(() => document.documentElement.getAttribute('data-o71-isolated-guard') === 'installed');
    const composer = host.getByLabel('Owned trigger composer', { exact: true });
    const before = await list();
    const prefix = 'BEFORE\n', suffix = '\nAFTER';
    await composer.fill(prefix + suffix);
    await composer.evaluate((element, offset) => { element.focus(); element.setSelectionRange(offset, offset); }, prefix.length);
    await host.keyboard.type(usedString);
    await host.waitForFunction(title => document.getElementById('promptdeck-root')?.shadowRoot?.querySelector('.pd-title')?.textContent === title, selected.title);
    const offer = await host.locator('.pd-root').innerText();
    await host.keyboard.press('Enter');
    await pause(250);
    const after = await list();
    const state = await composer.evaluate(element => ({
      value: element.value, focused: document.activeElement === element,
      caret: [element.selectionStart, element.selectionEnd]
    }));
    const beforePrompt = before.find(prompt => prompt.id === selected.id);
    const afterPrompt = after.find(prompt => prompt.id === selected.id);
    const guards = await clipboard(host);
    const expectedCaret = prefix.length + savedBody.length;
    const checks = {
      visibleFinalCue: visible && Boolean(cueBox?.width && cueBox?.height),
      exactLiftedCue: usedString === expectedCue,
      exactBody: state.value === prefix + savedBody + suffix,
      focusedComposer: state.focused,
      exactCaret: isDeepStrictEqual(state.caret, [expectedCaret, expectedCaret]),
      oneSavedUse: afterPrompt.usageCount === beforePrompt.usageCount + 1 &&
        afterPrompt.useCount === (beforePrompt.useCount || beforePrompt.usageCount || 0) + 1,
      canonicalCommandExact: afterPrompt.command === selected.command,
      savedAuthoringExact: isDeepStrictEqual(authored(before), authored(after)),
      zeroClipboard: guards.mainInstalled && guards.main.length === 0 && guards.isolated.length === 0 && guards.isolatedGuard === 'installed'
    };
    await host.close();
    return { expectedCue, usedString, cueBox, offer, state, before, after, clipboard: guards, checks };
  }

  for (const scenario of suite.cases) {
    await manager.evaluate(() => { window.o71Phase = 'reset'; });
    await triggerField.fill(';;');
    await pause(350);
    const reset = await snapshot();
    await pause(150);
    const before = await snapshot();
    if (before.ui.value !== ';;' || before.saved.trigger !== ';;') throw Error('Starting trigger was not confirmed');
    await manager.evaluate(id => {
      window.o71Phase = id;
      window.o71ClipboardGuardInstalled = true;
    window.o71Trace = [];
      window.o71DurableTrigger = ';;';
    }, scenario.id);
    if (scenario.kind === 'type') {
      await triggerField.click();
      await manager.keyboard.press(selectAll);
      await manager.keyboard.type(scenario.text);
    } else {
      await triggerField.fill(scenario.text);
    }
    await pause(350);
    const settled = await snapshot();
    await pause(150);
    const stable = await snapshot();
    const native = stable.ui.trace.filter(event => event.kind === 'native-input');
    const result = { id: scenario.id, scenario, reset, before, settled, stable };
    result.reuse = await reuseVisibleCue(stable);
    result.managerClipboard = await clipboard(manager);
    result.checks = {
      nativeValuesExact: isDeepStrictEqual(native.map(event => event.value), scenario.nativeValues),
      trustedNativeInputs: native.length === scenario.nativeValues.length && native.every(event => event.trusted),
      finalVisibleIntent: stable.ui.value === scenario.expected,
      finalSavedIntent: stable.saved.trigger === scenario.expected,
      stableConfirmedIntent: settled.saved.trigger === scenario.expected && settled.ui.value === scenario.expected,
      finalCaret: scenario.caret === null
        ? stable.ui.caret[0] === stable.ui.caret[1] && stable.ui.caret[0] >= 0 && stable.ui.caret[0] <= stable.ui.value.length
        : isDeepStrictEqual(stable.ui.caret, [scenario.caret, scenario.caret]),
      otherPreferencesExact: isDeepStrictEqual(otherPreferences(before.saved), otherPreferences(stable.saved)),
      managerZeroClipboard: result.managerClipboard.mainInstalled && result.managerClipboard.main.length === 0,
      ...result.reuse.checks
    };
    result.pass = Object.values(result.checks).every(Boolean);
    report.results.push(result);
    await writeFile(output, JSON.stringify({ ...report, incomplete: true }, null, 2) + '\n');
  }
} catch (error) {
  report.error = String(error.stack || error);
} finally {
  await context?.close();
  await new Promise(done => server.close(done));
  await rm(temporary, { recursive: true, force: true });
  report.profileRemoved = await access(temporary).then(() => false, () => true);
  report.browserClosed = true;
  report.serverClosed = !server.listening;
}
report.passed = report.results.filter(result => result.pass).length;
report.total = suite.cases.length;
report.assertionsPassed = report.results.flatMap(result => Object.values(result.checks ?? {})).filter(Boolean).length;
report.assertionsTotal = report.results.flatMap(result => Object.values(result.checks ?? {})).length;
await writeFile(output, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({
  error: report.error, passed: report.passed, total: report.total,
  assertionsPassed: report.assertionsPassed, assertionsTotal: report.assertionsTotal,
  results: report.results.map(result => ({
    id: result.id, native: result.stable.ui.trace.filter(event => event.kind === 'native-input').map(event => ({ value: event.value, caret: event.caret, trusted: event.trusted })),
    visible: result.stable.ui.value, saved: result.stable.saved.trigger, pass: result.pass, checks: result.checks
  })),
  profileRemoved: report.profileRemoved, serverClosed: report.serverClosed
}, null, 2));
