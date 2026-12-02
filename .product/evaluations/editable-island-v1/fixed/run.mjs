import { createServer } from 'node:http';
import { readFile, writeFile, mkdtemp, rm, access } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const [sourceArg, revision, output] = process.argv.slice(2);
if (!output) throw Error('Usage: run.mjs SOURCE REVISION OUTPUT');
const source = resolve(sourceArg);
const bundle = await readFile(resolve(source, 'dist/content/index.js'), 'utf8');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const profile = await mkdtemp(resolve(tmpdir(), 'pd-editable-island-fixed-'));
const server = createServer((request, response) => {
  response.setHeader('content-type', 'text/html');
  response.end('<!doctype html><title>Owned editable island fixture</title><style>#root{padding:20px;border:1px solid;width:500px;min-height:60px}#target{display:inline-block;min-width:120px;min-height:30px}</style><div id="root" contenteditable="true" tabindex="0"></div>');
});
await new Promise(resolveListen => server.listen(0, '127.0.0.1', resolveListen));
const here = dirname(fileURLToPath(import.meta.url));
const scenarioBytes = await readFile(resolve(here, 'scenarios.json'));
const suite = JSON.parse(scenarioBytes);
const scenarios = suite.cases.flatMap(scenario => scenario.expected === 'host'
  ? [{ ...scenario, id: scenario.id + '-host-only', pair: scenario.id, bundle: false }, scenario]
  : [scenario]);
const report = {
  source, revision, evidenceType: 'synthetic headless production content with owned editable islands and mocked runtime',
  node: process.version, contentSha256: hash(bundle),
  runnerSha256: hash(await readFile(fileURLToPath(import.meta.url))),
  scenarioSha256: hash(scenarioBytes),
  scenarios, results: []
};
let context;
try {
  context = await chromium.launchPersistentContext(profile, {
    headless: true, executablePath: chromium.executablePath()
  });
  report.browser = context.browser()?.version();
  for (const scenario of scenarios) {
    const page = await context.newPage();
    await page.goto('http://127.0.0.1:' + server.address().port + '/');
    await page.evaluate(scenario => {
      const root = document.getElementById('root');
      root.contentEditable = scenario.rootMode ?? 'true';
      root.innerHTML = scenario.html;
      const target = document.getElementById(scenario.target);
      const locked = scenario.locked ? document.getElementById(scenario.locked) : null;
      window.messages = [];
      window.keyEvents = [];
      window.hostKeys = [];
      window.inputEvents = [];
      window.beforeEvents = [];
      window.clipboardCalls = [];
      const blockClipboard = api => async (...args) => {
        window.clipboardCalls.push({ api, values: args.map(value => typeof value === 'string' ? value : typeof value) });
        throw Error('Owned fixture blocks OS clipboard');
      };
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          write: blockClipboard('navigator.write'), writeText: blockClipboard('navigator.writeText'),
          read: blockClipboard('navigator.read'), readText: blockClipboard('navigator.readText')
        }
      });
      const originalExec = document.execCommand.bind(document);
      document.execCommand = (command, ...args) => {
        if (/copy|cut|paste/i.test(command)) {
          window.clipboardCalls.push({ api: 'execCommand', command });
          return false;
        }
        return originalExec(command, ...args);
      };
      for (const eventName of ['copy', 'cut', 'paste']) {
        window.addEventListener(eventName, event => {
          window.clipboardCalls.push({ api: 'DOM clipboard event', event: eventName });
          event.preventDefault();
          event.stopImmediatePropagation();
        }, true);
      }
      window.clipboardGuard = true;
      const node = value => {
        if (!value) return null;
        if (value.nodeType === Node.TEXT_NODE) return { text: value.textContent, parent: value.parentElement?.id };
        return { tag: value.nodeName, id: value.id };
      };
      window.snapshot = () => {
        const selection = getSelection();
        const palette = document.getElementById('promptdeck-root')?.shadowRoot?.querySelector('.pd-root');
        return {
          rootText: root.textContent, rootHTML: root.innerHTML, targetText: target.textContent, targetHTML: target.innerHTML,
          targetEditable: target.isContentEditable, targetAttribute: target.contentEditable,
          locked: locked ? { connected: locked.isConnected, sameIdentity: document.getElementById(scenario.locked) === locked, text: locked.textContent, html: locked.outerHTML } : null,
          rootEditable: root.isContentEditable, targetConnected: target.isConnected, closestTrue: target.closest('[contenteditable="true"]')?.id,
          active: document.activeElement?.id,
          selection: { anchor: node(selection.anchorNode), anchorOffset: selection.anchorOffset, focus: node(selection.focusNode), focusOffset: selection.focusOffset },
          paletteOpen: Boolean(palette && !palette.hidden), paletteText: palette?.textContent,
          clipboardGuard: window.clipboardGuard, clipboardCalls: structuredClone(window.clipboardCalls),
          keys: structuredClone(window.keyEvents), hostKeys: structuredClone(window.hostKeys),
          inputs: structuredClone(window.inputEvents), beforeInputs: structuredClone(window.beforeEvents),
          usage: window.messages.filter(message => message.type === 'PROMPTS_RECORD_USAGE')
        };
      };
      window.prepareSelection = () => {
        target.focus();
        const range = document.createRange();
        range.selectNodeContents(target);
        range.collapse(false);
        const selection = getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
      };
      window.addEventListener('keydown', event => {
        const record = { key: event.key, trusted: event.isTrusted, target: event.target.id, active: document.activeElement.id };
        window.keyEvents.push(record);
        setTimeout(() => { record.defaultPrevented = event.defaultPrevented; }, 0);
      }, true);
      document.addEventListener('keydown', event => window.hostKeys.push({
        key: event.key, trusted: event.isTrusted, target: event.target.id, defaultPrevented: event.defaultPrevented
      }));
      document.addEventListener('input', event => window.inputEvents.push({
        target: event.target.id, data: event.data, inputType: event.inputType, trusted: event.isTrusted
      }), true);
      document.addEventListener('beforeinput', event => window.beforeEvents.push({
        target: event.target.id, data: event.data, inputType: event.inputType, trusted: event.isTrusted
      }), true);
      const prompt = {
        id: 'alpha', command: '/alpha', title: 'Island Alpha', aliases: [], tags: [], description: '',
        body: 'BODY_ALPHA', defaultVersionId: 'v1',
        versions: [{ id: 'v1', promptId: 'alpha', label: 'Original', content: 'BODY_ALPHA', createdAt: '2026-01-01T00:00:00.000Z', createdBy: 'local user', isDefault: true }],
        variables: {}, variants: [], createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z', usageCount: 0
      };
      window.chrome = {
        runtime: {
          onMessage: { addListener() {}, removeListener() {} }, lastError: undefined,
          sendMessage(message, callback) {
            window.messages.push(structuredClone(message));
            if (message.type === 'PROMPTS_LIST') callback({ ok: true, data: [prompt] });
            else if (message.type === 'SETTINGS_GET') callback({ ok: true, data: {
              schemaVersion: 1, theme: 'system', trigger: ';;', insertionMode: 'prefer-direct',
              disabledHosts: [], favoritePromptIdsByHost: {}, rememberVariableValues: true, telemetryEnabled: false
            } });
            else callback({ ok: true });
          }
        },
        storage: { onChanged: { addListener() {}, removeListener() {} } }
      };
    }, scenario);
    if (scenario.bundle !== false) {
      await page.addScriptTag({ content: bundle });
      await page.waitForFunction(() => window.messages.some(message => message.type === 'SETTINGS_GET'));
    }
    await page.evaluate(() => window.prepareSelection());
    const prepared = await page.evaluate(() => window.snapshot());
    if (scenario.action === 'trusted-type') await page.keyboard.type(';;alpha');
    if (scenario.action === 'synthetic-input') await page.evaluate(() => document.getElementById('target').dispatchEvent(
      new InputEvent('input', { bubbles: true, inputType: 'insertText', data: ';;alpha' })
    ));
    if (scenario.action === 'trusted-keyup') await page.keyboard.press('x');
    if (['trusted-click-keyup', 'trusted-click-arrow'].includes(scenario.action)) {
      const target = page.locator('#target');
      const box = await target.boundingBox();
      await target.click({ position: { x: box.width - 2, y: box.height / 2 } });
      await page.keyboard.press(scenario.action === 'trusted-click-arrow' ? 'ArrowRight' : 'x');
    }
    await page.waitForTimeout(100);
    const beforeEnter = await page.evaluate(() => window.snapshot());
    await page.keyboard.press('Enter');
    await page.waitForTimeout(200);
    const afterEnter = await page.evaluate(() => window.snapshot());
    const enterEvents = afterEnter.keys.filter(event => event.key === 'Enter');
    const extensionInputs = afterEnter.inputs.slice(beforeEnter.inputs.length)
      .filter(event => !event.trusted || event.data === 'BODY_ALPHA');
    const lockedExact = !beforeEnter.locked || (
      afterEnter.locked?.connected && afterEnter.locked.sameIdentity &&
      afterEnter.locked.html === beforeEnter.locked.html &&
      afterEnter.locked.text === beforeEnter.locked.text
    );
    const hostOnly = report.results.find(entry => entry.pair === scenario.id && entry.bundle === false);
    const checks = scenario.bundle === false ? undefined : scenario.expected === 'host' ? {
      lockedNodeExact: lockedExact,
      noExtensionInput: extensionInputs.length === 0,
      noUsage: afterEnter.usage.length === 0,
      noClipboard: afterEnter.clipboardCalls.length === 0,
      hostEnterDelivered: enterEvents.length === 1 && enterEvents[0].trusted &&
        !enterEvents[0].defaultPrevented && afterEnter.hostKeys.some(event => event.key === 'Enter'),
      hostOnlyBehavior: Boolean(hostOnly &&
        afterEnter.rootHTML === hostOnly.afterEnter.rootHTML &&
        afterEnter.active === hostOnly.afterEnter.active &&
        JSON.stringify(afterEnter.selection) === JSON.stringify(hostOnly.afterEnter.selection) &&
        JSON.stringify(afterEnter.inputs.slice(beforeEnter.inputs.length)) ===
          JSON.stringify(hostOnly.afterEnter.inputs.slice(hostOnly.beforeEnter.inputs.length)))
    } : {
      commandReady: beforeEnter.paletteOpen,
      exactInsertedText: afterEnter.rootText === scenario.expectedText,
      preservedLockedNeighbor: lockedExact,
      oneUsage: afterEnter.usage.length === 1 && afterEnter.usage[0].id === 'alpha',
      noClipboard: afterEnter.clipboardCalls.length === 0,
      trustedAcceptedEnter: enterEvents.length === 1 && enterEvents[0].trusted &&
        enterEvents[0].defaultPrevented && !afterEnter.hostKeys.some(event => event.key === 'Enter'),
      trustedTypedCommand: beforeEnter.inputs.some(event => event.trusted && event.data?.includes(';'))
    };
    const entry = {
      ...scenario, prepared, beforeEnter, afterEnter, extensionInputs, checks,
      ...(checks ? { pass: Object.values(checks).every(Boolean) } : {})
    };
    report.results.push(entry);
    await writeFile(output, JSON.stringify({ ...report, incomplete: true }, null, 2) + '\n');
    await page.close();
  }
} catch (error) {
  report.error = String(error.stack || error);
} finally {
  await context?.close();
  await new Promise(resolveClose => server.close(resolveClose));
  await rm(profile, { recursive: true, force: true });
  report.profileRemoved = await access(profile).then(() => false, () => true);
  report.serverClosed = !server.listening;
  report.browserClosed = true;
}
report.passed = report.results.filter(entry => entry.bundle !== false && entry.pass).length;
report.total = suite.cases.length;
report.assertionsPassed = report.results.flatMap(entry => Object.values(entry.checks ?? {})).filter(Boolean).length;
report.assertionsTotal = report.results.flatMap(entry => Object.values(entry.checks ?? {})).length;
await writeFile(output, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({
  error: report.error, results: report.results.map(({ id, pass, checks, beforeEnter, afterEnter }) => ({
    id, pass, checks, beforeText: beforeEnter.rootText, afterText: afterEnter.rootText,
    targetEditable: beforeEnter.targetEditable, active: beforeEnter.active
  })), profileRemoved: report.profileRemoved, serverClosed: report.serverClosed
}, null, 2));
