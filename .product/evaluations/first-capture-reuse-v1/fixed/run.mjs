import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { mkdtemp, cp, readFile, writeFile, rm, readdir, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';

const [sourceArg, revision, output] = process.argv.slice(2);
if (!output) throw Error('Usage: run.mjs SOURCE FULL_REVISION OUTPUT');
const source = resolve(sourceArg);
const here = dirname(fileURLToPath(import.meta.url));
const suiteBytes = await readFile(resolve(here, 'scenarios.json'));
const suite = JSON.parse(suiteBytes);
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const temporary = await mkdtemp(resolve(tmpdir(), 'pd-o69-fixed-'));
const extension = resolve(temporary, 'extension');
const profile = resolve(temporary, 'profile');
const content = await readFile(resolve(source, 'dist/content/index.js'));
const prefix = await readFile(resolve(here, 'clipboard-prefix.js'));
await cp(resolve(source, 'dist'), extension, { recursive: true });
await writeFile(resolve(extension, 'content/index.js'), Buffer.concat([prefix, Buffer.from('\n'), content]));
const server = createServer((_request, response) => {
  response.setHeader('content-type', 'text/html');
  response.end('<!doctype html><title>Owned saved cue composer</title><textarea aria-label="Owned composer"></textarea>');
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const report = {
  source, revision, evidenceType: suite.evidenceType, node: process.version,
  runnerSha256: hash(await readFile(fileURLToPath(import.meta.url))),
  scenarioSha256: hash(suiteBytes), clipboardPrefixSha256: hash(prefix),
  sourceContentSha256: hash(content), instrumentedContentSha256: hash(await readFile(resolve(extension, 'content/index.js'))),
  results: []
};
const pause = milliseconds => new Promise(done => setTimeout(done, milliseconds));
let context;
try {
  context = await chromium.launchPersistentContext(profile, {
    headless: true, executablePath: chromium.executablePath(), viewport: { width: 1280, height: 900 },
    args: ['--disable-extensions-except=' + extension, '--load-extension=' + extension]
  });
  report.browser = context.browser()?.version();
  await context.addInitScript(() => {
    window.o69ClipboardAttempts = [];
    const denied = async name => {
      window.o69ClipboardAttempts.push(name);
      throw Error('Owned O69 main-world clipboard blocked');
    };
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true, value: {
        write: async () => denied('write'), writeText: async () => denied('writeText'),
        read: async () => denied('read'), readText: async () => denied('readText')
      }
    });
    const original = document.execCommand?.bind(document);
    document.execCommand = (name, ...args) => {
      if (/copy|cut|paste/i.test(String(name))) { window.o69ClipboardAttempts.push('execCommand:' + name); return false; }
      return original?.(name, ...args) ?? false;
    };
    for (const name of ['copy', 'cut', 'paste']) window.addEventListener(name, event => {
      window.o69ClipboardAttempts.push('DOM:' + name);
      event.preventDefault();
      event.stopImmediatePropagation();
    }, true);
  });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
  const manager = await context.newPage();
  manager.setDefaultTimeout(5000);
  await manager.goto('chrome-extension://' + new URL(worker.url()).host + '/src/options/index.html');
  const title = manager.getByLabel('Prompt title', { exact: true });
  const body = manager.getByLabel('Prompt content', { exact: true });
  const command = manager.getByLabel('Command', { exact: true });
  const commandField = command.locator('xpath=ancestor::label');
  await title.waitFor();
  const send = async message => {
    const reply = await manager.evaluate(message => chrome.runtime.sendMessage(message), message);
    if (!reply?.ok) throw Error('Actual runtime request failed: ' + JSON.stringify(reply));
    return reply.data;
  };
  const list = () => send({ type: 'PROMPTS_LIST' });
  const settings = () => send({ type: 'SETTINGS_GET' });
  const canonical = async () => '/' + (await command.inputValue()).replace(/^\//, '');
  const authored = prompts => prompts.map(({ usageCount, useCount, lastUsedAt, hostUseStats, ...fields }) => fields);
  const guard = page => page.evaluate(() => ({
    main: structuredClone(window.o69ClipboardAttempts ?? []),
    isolated: JSON.parse(document.documentElement.getAttribute('data-o69-isolated-clipboard') ?? '[]'),
    isolatedInstalled: document.documentElement.getAttribute('data-o69-isolated-guard')
  }));
  async function cueObservation(expected) {
    await commandField.scrollIntoViewIfNeeded();
    const data = await commandField.evaluate((label, expected) => {
      const pane = label.closest('main');
      const paneBox = pane.getBoundingClientRect();
      const elements = [label, ...label.querySelectorAll('*')];
      const matching = elements.filter(element => {
        const style = getComputedStyle(element);
        return !['none', 'hidden'].includes(style.display) && style.visibility !== 'hidden' &&
          element.innerText?.includes(expected);
      });
      const minimal = matching.filter(element => !matching.some(other => other !== element && element.contains(other)));
      const sources = minimal.map(element => {
        const value = element.innerText;
        const start = value.indexOf(expected);
        const box = element.getBoundingClientRect();
        return {
          tag: element.tagName, fullText: value, exactString: value.slice(start, start + expected.length),
          box: { x: box.x, y: box.y, width: box.width, height: box.height, right: box.right, bottom: box.bottom },
          visible: box.width > 0 && box.height > 0 && box.x >= Math.max(0, paneBox.x) - 0.5 &&
            box.right <= Math.min(innerWidth, paneBox.right) + 0.5 &&
            box.y >= Math.max(0, paneBox.y) - 0.5 && box.bottom <= Math.min(innerHeight, paneBox.bottom) + 0.5,
          overflow: element.scrollWidth - element.clientWidth
        };
      });
      return {
        expected, fieldText: label.innerText, sources,
        mainOverflow: pane.scrollWidth - pane.clientWidth,
        documentOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth
      };
    }, expected);
    data.accessibility = await commandField.ariaSnapshot();
    data.exactAccessible = data.accessibility.includes(expected);
    data.oneVisibleCue = data.sources.length === 1 && data.sources[0].visible && data.sources[0].overflow <= 1;
    return data;
  }
  async function configureTrigger(value) {
    await manager.setViewportSize({ width: 1280, height: 900 });
    const field = manager.getByLabel('PromptDeck trigger', { exact: true });
    await field.fill(value);
    await field.blur();
    const expected = value || ';;';
    await manager.waitForFunction(expected => document.querySelector('[aria-label="PromptDeck trigger"]')?.value === expected, expected);
    await manager.waitForFunction(async expected => {
      const reply = await chrome.runtime.sendMessage({ type: 'SETTINGS_GET' });
      return reply?.ok && reply.data.trigger === expected;
    }, expected);
    return { visibleValue: await field.inputValue(), actualSettings: await settings() };
  }
  async function reuse(saved, cue, trigger, visibleCue) {
    const host = await context.newPage();
    host.setDefaultTimeout(5000);
    await host.goto('http://127.0.0.1:' + server.address().port + '/');
    await host.waitForFunction(() => document.documentElement.getAttribute('data-o69-isolated-guard') === 'installed');
    const field = host.getByLabel('Owned composer', { exact: true });
    const before = await list();
    const prefixText = 'BEFORE\n';
    const suffixText = '\nAFTER';
    await field.fill(prefixText + suffixText);
    await field.evaluate((element, offset) => { element.focus(); element.setSelectionRange(offset, offset); }, prefixText.length);
    const usedString = visibleCue ? cue : trigger + saved.command.slice(1);
    await host.keyboard.type(usedString);
    await host.waitForFunction(title => document.getElementById('promptdeck-root')?.shadowRoot?.querySelector('.pd-title')?.textContent === title, saved.title);
    const paletteText = await host.locator('.pd-root').innerText();
    await host.keyboard.press('Enter');
    await pause(250);
    const after = await list();
    const fieldState = await field.evaluate(element => ({
      value: element.value, active: document.activeElement === element,
      selection: [element.selectionStart, element.selectionEnd]
    }));
    const selectedBefore = before.find(prompt => prompt.id === saved.id);
    const selectedAfter = after.find(prompt => prompt.id === saved.id);
    const expectedCaret = prefixText.length + suite.capture.body.length;
    const observation = {
      method: visibleCue ? 'exact contiguous visible manager string' : 'informed fallback combining observed configured trigger and canonical slash field',
      usedString, paletteText, field: fieldState, before, after, clipboard: await guard(host),
      checks: {
        exactBody: fieldState.value === prefixText + suite.capture.body + suffixText,
        focusedComposer: fieldState.active,
        exactCaret: isDeepStrictEqual(fieldState.selection, [expectedCaret, expectedCaret]),
        oneActualUse: selectedAfter.usageCount === selectedBefore.usageCount + 1 && selectedAfter.useCount === (selectedBefore.useCount || selectedBefore.usageCount || 0) + 1,
        canonicalSavedCommand: selectedAfter.command === saved.command && selectedAfter.command.startsWith('/'),
        savedAuthoringExact: isDeepStrictEqual(authored(before), authored(after))
      }
    };
    observation.checks.zeroClipboard = observation.clipboard.main.length === 0 &&
      observation.clipboard.isolated.length === 0 && observation.clipboard.isolatedInstalled === 'installed';
    await host.close();
    return observation;
  }
  let saved;
  for (const scenario of suite.cases) {
    const result = { id: scenario.id, scenario };
    report.results.push(result);
    if (scenario.capture) {
      const before = await list();
      await manager.getByRole('button', { name: 'New prompt', exact: true }).click();
      await manager.locator('[data-pd-editor-new]').waitFor();
      await pause(100);
      const draftToken = await canonical();
      result.blankDraft = { token: draftToken, cue: await cueObservation(';;' + draftToken.slice(1)), prompts: await list() };
      await title.fill(suite.capture.title);
      await body.fill(suite.capture.body);
      result.authoredDraft = { token: await canonical(), cue: await cueObservation(';;' + draftToken.slice(1)), prompts: await list() };
      await manager.getByRole('button', { name: 'Save', exact: true }).click();
      await manager.getByText('Saved locally', { exact: true }).first().waitFor();
      await pause(250);
      saved = (await list()).find(prompt => prompt.title === suite.capture.title);
      if (!saved) throw Error('Fresh actual Save did not create expected record');
      result.capture = { before, saved };
    }
    if (scenario.reuse) {
      if (scenario.triggerAction !== 'initial-default') result.configured = await configureTrigger(scenario.triggerAction);
      const actualSettings = await settings();
      const trigger = actualSettings.trigger || ';;';
      await manager.setViewportSize({ width: scenario.width, height: 900 });
      result.cue = await cueObservation(trigger + saved.command.slice(1));
      const visible = result.cue.oneVisibleCue && result.cue.exactAccessible;
      const cue = visible ? result.cue.sources[0].exactString : null;
      result.reuse = await reuse(saved, cue, trigger, visible);
      result.checks = {
        correctConfirmedTrigger: trigger === scenario.expectTrigger,
        oneVisibleSavedCue: result.cue.oneVisibleCue,
        accessibleSavedCue: result.cue.exactAccessible,
        narrowFieldFits: result.cue.mainOverflow <= 1 && result.cue.documentOverflow <= 1,
        liftedExactString: visible && result.reuse.usedString === cue,
        ...result.reuse.checks
      };
      if (scenario.capture) {
        result.checks.blankDraftHasNoCue = result.blankDraft.cue.sources.length === 0;
        result.checks.unsavedAuthoringHasNoCue = result.authoredDraft.cue.sources.length === 0;
        result.checks.draftNotSavedEarly = isDeepStrictEqual(result.capture.before, result.authoredDraft.prompts);
      }
    }
    if (scenario.draft) {
      const before = await list();
      await command.fill(suite.capture.draftCommand);
      result.speculative = await cueObservation(';;' + suite.capture.draftCommand);
      result.retainedSavedCue = await cueObservation(';;' + saved.command.slice(1));
      result.after = await list();
      result.checks = {
        noSpeculativeDraftCue: result.speculative.sources.length === 0,
        canonicalSavedCommandExact: result.after.find(prompt => prompt.id === saved.id).command === saved.command,
        noSavedMutation: isDeepStrictEqual(before, result.after)
      };
      await command.fill(saved.command.slice(1));
      await pause(100);
    }
    if (scenario.deleted) {
      await title.fill(suite.capture.retainedDraftTitle);
      await send({ type: 'PROMPTS_DELETE', id: saved.id });
      await manager.locator('[data-pd-editor-deleted]').waitFor();
      await manager.setViewportSize({ width: scenario.width, height: 900 });
      result.cue = await cueObservation(';;' + saved.command.slice(1));
      result.field = { title: await title.inputValue(), command: await canonical() };
      result.saved = await list();
      result.checks = {
        noMissingPromptCue: result.cue.sources.length === 0,
        retainedLocalDraft: result.field.title === suite.capture.retainedDraftTitle,
        deletedSavedRecordAbsent: !result.saved.some(prompt => prompt.id === saved.id)
      };
    }
    result.managerClipboard = await guard(manager);
    result.checks.managerZeroClipboard = result.managerClipboard.main.length === 0;
    result.pass = Object.values(result.checks).every(Boolean);
    await writeFile(output, JSON.stringify({ ...report, incomplete: true }, null, 2) + '\n');
  }
  report.artifacts = [];
  for (const path of ['manifest.json', 'background/index.js', 'content/index.js', ...(await readdir(resolve(source, 'dist/assets'))).filter(name => /^options-.*\.js$/.test(name)).map(name => 'assets/' + name)]) {
    report.artifacts.push({ path, sha256: hash(await readFile(resolve(source, 'dist', path))) });
  }
} catch (error) {
  report.error = String(error.stack || error);
} finally {
  await context?.close();
  await new Promise(done => server.close(done));
  await rm(temporary, { recursive: true, force: true });
  report.profileRemoved = await access(temporary).then(() => false, () => true);
  report.serverClosed = !server.listening;
  report.browserClosed = true;
}
report.passed = report.results.filter(result => result.pass).length;
report.total = suite.cases.length;
report.assertionsPassed = report.results.flatMap(result => Object.values(result.checks ?? {})).filter(Boolean).length;
report.assertionsTotal = report.results.flatMap(result => Object.values(result.checks ?? {})).length;
await writeFile(output, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({
  error: report.error, passed: report.passed, total: report.total,
  assertionsPassed: report.assertionsPassed, assertionsTotal: report.assertionsTotal,
  cases: report.results.map(({ id, pass, checks }) => ({ id, pass, checks })),
  profileRemoved: report.profileRemoved, serverClosed: report.serverClosed
}, null, 2));
