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
  async function staged() { await button('New prompt').click(); await pause(120); await title().waitFor({ state: 'attached' }); }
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
  const timeline = [];
  async function snap(flow, phase) {
    const value = await page.evaluate(() => {
      const item = element => { const b=element.getBoundingClientRect();return {scrollTop:element.scrollTop,scrollLeft:element.scrollLeft,scrollHeight:element.scrollHeight,clientHeight:element.clientHeight,rect:{x:b.x,y:b.y,width:b.width,height:b.height}};};
      const input=document.querySelector('[aria-label="Prompt title"]');
      return {time:performance.now(),window:{x:scrollX,y:scrollY},document:item(document.documentElement),body:item(document.body),manager:item(document.querySelector('.pd-manager')),pane:item(document.querySelector('main')),header:item(input.closest('header')),title:{...item(input),value:input.value,focused:document.activeElement===input,selection:[input.selectionStart,input.selectionEnd,input.selectionDirection]}};
    });
    timeline.push({flow,phase,wall:Date.now(),value});
  }
  for (const flow of ['explicit-End','natural-end-caret']) {
    await reset(375);await staged();await geometry(flow+'-initial','Unsaved changes');await snap(flow,'initial');
    await title().fill(fixtureWord);await snap(flow,'after-fill');
    if(flow==='explicit-End'){await page.keyboard.press('End');await snap(flow,'immediate-after-End');await pause(20);await snap(flow,'20ms-after-End');}
    await page.keyboard.type(' 123456789012345');await snap(flow,'after-type');
    const first=await geometry(flow+'-after-type','Unsaved changes');await snap(flow,'after-first-reveal-plus50ms');
    await pause(50);await snap(flow,'50ms-after-first-geometry');await pause(200);await snap(flow,'250ms-after-first-geometry');
    const settled=await geometry(flow+'-settled-reveal','Unsaved changes');await snap(flow,'after-settled-reveal-plus50ms');
    results.push({flow,first,settled});
  }
  await writeFile(output,JSON.stringify({revision,evidenceType:'synthetic-native-End-vs-natural-caret-calibration',timeline,results},null,2)+'\n');
  console.log(JSON.stringify(timeline.map(x=>({flow:x.flow,phase:x.phase,windowY:x.value.window.y,managerTop:x.value.manager.scrollTop,paneTop:x.value.pane.scrollTop,headerY:x.value.header.rect.y,titleY:x.value.title.rect.y,selection:x.value.title.selection})),null,2));
} finally { await context?.close(); await rm(temporary, { recursive: true, force: true }); }
