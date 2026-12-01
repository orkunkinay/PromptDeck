import { chromium } from 'playwright-core';
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';

const [distArg, revision, output, screenshotArg] = process.argv.slice(2);
if (!output) throw Error('Usage: run.mjs DIST FULL_REVISION OUTPUT_JSON [SCREENSHOT_DIR]');
const dist = resolve(distArg), here = dirname(fileURLToPath(import.meta.url));
const runnerBytes = await readFile(fileURLToPath(import.meta.url)), scenarioBytes = await readFile(resolve(here, 'scenarios.json'));
const scenarios = JSON.parse(scenarioBytes), results = [];
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const temporary = await mkdtemp(resolve(tmpdir(), 'pd-editor-header-v1-'));
const screenshots = screenshotArg ? resolve(screenshotArg) : await mkdtemp(resolve(tmpdir(), 'pd-editor-header-images-'));
await mkdir(screenshots, { recursive: true });
const pause = milliseconds => new Promise(done => setTimeout(done, milliseconds));
const fixtureWord = 'Research notes', typedTitle = 'Research notes 123456789012345';
let context;
try {
  context = await chromium.launchPersistentContext(temporary, { headless: true, executablePath: chromium.executablePath(), viewport: { width: 1280, height: 900 },
    args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`] });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
  const page = await context.newPage(); page.setDefaultTimeout(5000);
  await page.addInitScript(() => {
    const native = chrome.runtime.sendMessage.bind(chrome.runtime);
    window.headerProbe = { native, writes: [] };
    chrome.runtime.sendMessage = (message, ...args) => {
      if (message.type === 'PROMPTS_SAVE') window.headerProbe.writes.push(JSON.parse(JSON.stringify(message)));
      return native(message, ...args);
    };
  });
  const url = `chrome-extension://${new URL(worker.url()).host}/src/options/index.html`;
  await page.goto(url); await page.getByLabel('Prompt title', { exact: true }).waitFor();
  const title = () => page.getByLabel('Prompt title', { exact: true });
  const body = () => page.getByLabel('Prompt content', { exact: true });
  const button = name => page.getByRole('button', { name, exact: true });
  const send = async message => {
    const response = await page.evaluate(message => window.headerProbe.native(message), message);
    if (!response.ok) throw Error(JSON.stringify(response));
    return response.data;
  };
  const list = () => send({ type: 'PROMPTS_LIST' });
  const seed = (await list())[0], timestamp = '2026-01-01T00:00:00.000Z';
  const fixture = (id, text) => ({ ...seed, id, title: text, command: '/' + id, aliases: [], tags: [], description: 'Header geometry fixture',
    body: 'Saved {{subject}}', defaultVersionId: 'v1', versions: [{ ...seed.versions[0], id: 'v1', promptId: id, content: 'Saved {{subject}}', isDefault: true, createdAt: timestamp }],
    variables: { subject: { name: 'subject', required: true, defaultValue: 'Saved default', inputKind: 'textarea' } },
    variants: [{ id: id + '-variant', promptId: id, name: 'Short', suffix: 'short', content: 'Saved variant', createdAt: timestamp, updatedAt: timestamp }],
    createdAt: timestamp, updatedAt: timestamp, usageCount: 0, useCount: 0, hostUseStats: {} });
  const main = fixture('header-main', fixtureWord), owner = fixture('header-owner', 'Review detailed customer resea');
  const collisionText = `Command collision with "${owner.title}". Choose a different command or alias.`;
  async function reset(width) {
    await page.setViewportSize({ width, height: 900 }); await send({ type: 'PROMPTS_REPLACE_ALL', prompts: [main, owner] });
    await page.reload(); await title().waitFor(); await button(main.title + ' ' + main.command).click(); await pause(250);
    await page.evaluate(() => { window.headerProbe.writes = []; });
    return list();
  }
  async function revealVertical(selector) {
    return page.evaluate(selector => {
      const target = document.querySelector(selector); if (!target) throw Error('Missing reveal target ' + selector);
      const changes = [];
      for (let ancestor = target.parentElement; ancestor; ancestor = ancestor.parentElement) {
        const style = getComputedStyle(ancestor);
        if (!/auto|scroll/.test(style.overflowY) || ancestor.scrollHeight <= ancestor.clientHeight + 1) continue;
        const before = { top: ancestor.scrollTop, left: ancestor.scrollLeft }, offset = target.getBoundingClientRect().top - ancestor.getBoundingClientRect().top;
        ancestor.scrollTop += offset;
        changes.push({ tag: ancestor.tagName, className: ancestor.className, before, after: { top: ancestor.scrollTop, left: ancestor.scrollLeft } });
      }
      return changes;
    }, selector);
  }
  const fields = async () => ({ title: await title().inputValue(), body: await body().inputValue(), command: await page.getByLabel('Command', { exact: true }).inputValue(),
    defaults: await page.locator('input[aria-label^="Default value for"]').evaluateAll(inputs => inputs.map(input => [input.getAttribute('aria-label'), input.value])),
    variants: await page.getByLabel('Variant name', { exact: true }).evaluateAll(inputs => inputs.map(input => input.value)),
    note: await page.getByLabel('Changelog', { exact: true }).inputValue(), minor: await page.getByLabel('Minor edit without version', { exact: true }).count() ? await page.getByLabel('Minor edit without version', { exact: true }).isChecked() : null });
  async function staged() { await button('New prompt').click(); await pause(120); await title().waitFor({ state: 'attached' }); }
  async function dirty() {
    await title().fill('Dirty research notes'); await body().fill('Dirty {{subject}}');
    await page.getByLabel('Default value for subject', { exact: true }).fill('Dirty default'); await page.getByLabel('Variant name', { exact: true }).fill('Dirty variant');
    await page.getByLabel('Changelog', { exact: true }).fill('Dirty note'); await page.getByLabel('Minor edit without version', { exact: true }).check();
  }
  async function settleNativeScroll() {
    return page.evaluate(() => new Promise((resolve, reject) => {
      const started = performance.now(); let changedAt = started, previous = '';
      const sample = () => {
        const elements = [document.documentElement, document.body, document.querySelector('.pd-manager'), document.querySelector('main')];
        const current = JSON.stringify([scrollX, scrollY, ...elements.map(element => [element.scrollLeft, element.scrollTop])]);
        const now = performance.now(); if (current !== previous) { previous = current; changedAt = now; }
        if (now - started >= 150 && now - changedAt >= 100) return resolve({ elapsed: now - started, quietFor: now - changedAt, offsets: JSON.parse(current) });
        if (now - started > 1500) return reject(Error('Native scroll did not settle within1500ms'));
        requestAnimationFrame(sample);
      }; sample();
    }));
  }
  async function geometry(label, expectedStatus) {
    const verticalReveal = await revealVertical('main header'); await pause(50);
    const measured = await page.evaluate(({ fixtureWord, expectedStatus }) => {
      const input = document.querySelector('[aria-label="Prompt title"]'), header = input.closest('header'), pane = input.closest('main'), manager = document.querySelector('.pd-manager');
      const rect = element => { const b = element.getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height, right: b.right, bottom: b.bottom }; };
      const clip = rect(pane), viewport = { width: innerWidth, height: innerHeight };
      const inside = b => b.width > 0 && b.height > 0 && b.x >= Math.max(0, clip.x) - 0.5 && b.right <= Math.min(innerWidth, clip.right) + 0.5 && b.y >= Math.max(0, clip.y) - 0.5 && b.bottom <= Math.min(innerHeight, clip.bottom) + 0.5;
      const item = element => {
        const b = rect(element), style = getComputedStyle(element), hit = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
        return { text: element.textContent.trim(), rect: b, fitsPaneViewport: inside(b), centerHit: hit === element || element.contains(hit), disabled: element.disabled ?? null,
          scrollWidth: element.scrollWidth, clientWidth: element.clientWidth, scrollLeft: element.scrollLeft, textOverflow: style.textOverflow, overflowX: style.overflowX };
      };
      const style = getComputedStyle(input), mirror = document.createElement('span');
      Object.assign(mirror.style, { position: 'fixed', left: '-10000px', top: '0', visibility: 'hidden', pointerEvents: 'none', whiteSpace: 'pre', display: 'inline-block',
        fontFamily: style.fontFamily, fontSize: style.fontSize, fontWeight: style.fontWeight, fontStyle: style.fontStyle, fontStretch: style.fontStretch, letterSpacing: style.letterSpacing });
      mirror.textContent = fixtureWord; document.body.appendChild(mirror); const fixtureTextWidth = mirror.getBoundingClientRect().width; mirror.remove();
      const padding = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight), borders = parseFloat(style.borderLeftWidth) + parseFloat(style.borderRightWidth);
      const title = { ...item(input), value: input.value, contentWidth: Math.max(0, input.clientWidth - padding), padding, borders, fixtureTextWidth, requiredContentWidth: Math.max(120, fixtureTextWidth + 4),
        requiredOuterWidth: Math.max(120, fixtureTextWidth + 4) + padding + borders, fontSize: style.fontSize, fontWeight: style.fontWeight,
        selection: [input.selectionStart, input.selectionEnd, input.selectionDirection], focused: document.activeElement === input };
      const status = [...header.querySelectorAll('span')].find(span => span.textContent.trim() === expectedStatus);
      const buttons = [...header.querySelectorAll('button')].map(item);
      const horizontal = element => ({ clientWidth: element.clientWidth, scrollWidth: element.scrollWidth, scrollLeft: element.scrollLeft });
      return { viewport, title, header: rect(header), pane: rect(pane), status: status ? item(status) : null, buttons,
        horizontal: { pane: horizontal(pane), manager: horizontal(manager), document: horizontal(document.documentElement) } };
    }, { fixtureWord, expectedStatus });
    const screenshot = resolve(screenshots, label + '.png'); await page.screenshot({ path: screenshot });
    const checks = {
      usableTitle: measured.title.fitsPaneViewport && measured.title.centerHit && measured.title.contentWidth + 0.5 >= measured.title.requiredContentWidth,
      unchangedTypography: measured.title.fontSize === '30px' && measured.title.fontWeight === '600',
      noHorizontalOverflow: Object.values(measured.horizontal).every(value => value.scrollWidth - value.clientWidth <= 1 && Math.abs(value.scrollLeft) <= 0.5),
      visibleActions: measured.buttons.length === 2 && measured.buttons.every(value => value.fitsPaneViewport && value.centerHit && value.disabled === false && value.scrollWidth <= value.clientWidth + 1),
      completeFeedback: Boolean(measured.status && measured.status.fitsPaneViewport && measured.status.centerHit && measured.status.scrollWidth <= measured.status.clientWidth + 1 && measured.status.textOverflow !== 'ellipsis')
    };
    return { label, expectedStatus, verticalReveal, screenshot, measured, checks, pass: Object.values(checks).every(Boolean) };
  }
  const canEditTitle = async () => await title().isVisible() && await title().isEditable();
  async function collision(width, allowSupplement) {
    let savedBefore = await reset(width); await staged(); await revealVertical('main header');
    const directTitleEntry = await canEditTitle(); let supplement = false;
    if (!directTitleEntry && allowSupplement) { savedBefore = await reset(1280); await staged(); supplement = true; }
    if (!directTitleEntry && !allowSupplement) return { directTitleEntry, savedBefore, supplement, ready: false };
    await title().fill(fixtureWord); await page.getByLabel('Command', { exact: true }).fill('/header-owner'); await body().fill('Collision draft must remain');
    await button('Save').click(); await page.locator('main header').getByText(collisionText, { exact: true }).waitFor();
    if (supplement) { await page.setViewportSize({ width, height: 900 }); await pause(50); }
    return { directTitleEntry, savedBefore, supplement, ready: true, actualSaveRequests: await page.evaluate(() => window.headerProbe.writes) };
  }
  async function focusedSnapshot() {
    return title().evaluate(element => ({ value: element.value, selection: [element.selectionStart, element.selectionEnd, element.selectionDirection], focused: document.activeElement === element }));
  }
  async function focusedControl() {
    return page.evaluate(() => {
      const element = document.activeElement, b = element.getBoundingClientRect(), pane = element.closest('main') ?? element.closest('aside'), p = pane.getBoundingClientRect();
      const hit = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
      return { tag: element.tagName, text: element.textContent.trim(), label: element.getAttribute('aria-label'), rect: { x: b.x, y: b.y, width: b.width, height: b.height, right: b.right, bottom: b.bottom },
        visible: b.width > 0 && b.height > 0 && b.x >= Math.max(0, p.x) - 0.5 && b.right <= Math.min(innerWidth, p.right) + 0.5 && b.y >= Math.max(0, p.y) - 0.5 && b.bottom <= Math.min(innerHeight, p.bottom) + 0.5 && (hit === element || element.contains(hit)),
        paneScrollLeft: pane.scrollLeft, managerScrollLeft: document.querySelector('.pd-manager').scrollLeft };
    });
  }
  for (const scenario of scenarios) {
    const observations = [], checks = {};
    if (scenario.id === 'focused-collision-width-transitions') {
      const setup = await collision(1280, false); await title().focus(); await page.keyboard.press('Home');
      await page.keyboard.down('Shift'); for (let count = 0; count < 5; count++) await page.keyboard.press('ArrowRight'); await page.keyboard.up('Shift');
      const before = await focusedSnapshot(), beforeFields = await fields();
      for (const [index, width] of scenario.widths.entries()) {
        await page.setViewportSize({ width, height: 900 }); const observation = await geometry(`${scenario.id}-${index}-${width}`, collisionText);
        observation.focus = await focusedSnapshot(); observation.fields = await fields();
        observation.focusRetained = isDeepStrictEqual(before, observation.focus) && isDeepStrictEqual(beforeFields, observation.fields);
        observations.push(observation);
      }
      checks.geometryAtEveryTransition = observations.every(value => value.pass);
      checks.exactFocusCaretFields = observations.every(value => value.focusRetained);
      checks.noSavedEdits = isDeepStrictEqual(setup.savedBefore, await list());
    } else if (scenario.id === 'fresh-sidebar-and-header-tab') {
      for (const width of scenario.widths) for (const state of scenario.states) {
        await reset(width); if (state === 'staged') await staged();
        const sidebarReveal = await revealVertical('.pd-sidebar'); await page.getByLabel('Search prompts', { exact: true }).focus(); await page.keyboard.press('Tab'); const sidebar = await focusedControl();
        // New reset ensures previous sidebar navigation or horizontal correction cannot prepare the header traversal.
        const savedBefore = await reset(width); if (state === 'staged') await staged();
        const verticalReveal = await revealVertical('main header'); const before = await page.evaluate(() => ({ pane: document.querySelector('main').scrollLeft, manager: document.querySelector('.pd-manager').scrollLeft }));
        await title().focus(); const steps = [];
        for (let count = 0; count < 2; count++) { await page.keyboard.press('Tab'); steps.push(await focusedControl()); }
        observations.push({ width, state, sidebarReveal, sidebar, verticalReveal, horizontalBefore: before, steps,
          pass: sidebar.label === 'New prompt' && sidebar.visible && before.pane === 0 && before.manager === 0 && steps[0].text === (state === 'staged' ? 'Discard unsaved draft' : 'Delete') && steps[1].text === 'Save' && steps.every(value => value.visible && value.paneScrollLeft === 0 && value.managerScrollLeft === 0),
          savedUnchanged: isDeepStrictEqual(savedBefore, await list()) });
      }
      checks.freshKeyboardTraversal = observations.every(value => value.pass);
      checks.noSavedEdits = observations.every(value => value.savedUnchanged);
    } else {
      for (const width of scenario.widths) {
        let savedBefore, setup, expected = 'Saved';
        if (scenario.id === 'direct-real-collision') { setup = await collision(width, true); savedBefore = setup.savedBefore; expected = collisionText; }
        else { savedBefore = await reset(width); if (scenario.id === 'saved-dirty') { await dirty(); expected = 'Unsaved changes'; } if (scenario.id === 'staged-initial-and-title-edit') { await staged(); expected = 'Unsaved changes'; } }
        const beforeFields = await fields(), observation = await geometry(`${scenario.id}-${width}`, expected);
        observation.setup = setup ?? { direct: true }; observation.beforeFields = beforeFields;
        observation.afterMeasurementFields = await fields();
        observation.fieldsRetainedByMeasurement = isDeepStrictEqual(beforeFields, observation.afterMeasurementFields);
        if (scenario.id === 'staged-initial-and-title-edit') {
          observation.directTitleEntry = await canEditTitle();
          if (observation.directTitleEntry) {
            await title().fill(fixtureWord); await page.keyboard.press('End'); await page.keyboard.type(' 123456789012345');
            observation.afterType = await focusedSnapshot(); observation.nativeTypedExactly = observation.afterType.value === typedTitle && observation.afterType.focused && observation.afterType.selection[0] === 30 && observation.afterType.selection[1] === 30;
            observation.nativeScrollSettled = await settleNativeScroll();
            observation.afterTypeGeometry = await geometry(`${scenario.id}-${width}-typed`, expected);
            observation.pass = observation.pass && observation.afterTypeGeometry.pass;
          } else observation.nativeTypedExactly = false;
        }
        observation.savedUnchanged = isDeepStrictEqual(savedBefore, await list()); observations.push(observation);
      }
      checks.geometryEveryWidth = observations.every(value => value.pass);
      checks.noSavedEdits = observations.every(value => value.savedUnchanged);
      checks.fieldsRetained = observations.every(value => value.fieldsRetainedByMeasurement);
      if (scenario.id === 'staged-initial-and-title-edit') checks.nativeTitleEntry = observations.every(value => value.nativeTypedExactly);
      if (scenario.id === 'direct-real-collision') checks.directCollisionEveryWidth = observations.every(value => value.setup.directTitleEntry && !value.setup.supplement && value.setup.ready);
    }
    results.push({ id: scenario.id, checks, observations, pass: Object.values(checks).every(Boolean) });
    await writeFile(output, JSON.stringify({ revision, incomplete: true, results }, null, 2) + '\n');
  }
  const paths = ['manifest.json', 'background/index.js', 'content/index.js', ...(await readdir(resolve(dist, 'assets'))).filter(name => /^options-.*\.js$/.test(name)).map(name => 'assets/' + name)];
  const artifacts = await Promise.all(paths.map(async path => ({ path, sha256: hash(await readFile(resolve(dist, path))) })));
  const report = { revision, dist, evidenceType: 'synthetic-actual-editor-header-contract', browser: context.browser()?.version(), node: process.version,
    runnerSha256: hash(runnerBytes), scenarioSha256: hash(scenarioBytes), artifacts, passed: results.filter(value => value.pass).length, total: results.length, results };
  await writeFile(output, JSON.stringify(report, null, 2) + '\n'); console.log(JSON.stringify({ passed: report.passed, total: report.total, checks: results.map(({ id, checks }) => ({ id, checks })) }, null, 2));
} finally { await context?.close(); await rm(temporary, { recursive: true, force: true }); }
