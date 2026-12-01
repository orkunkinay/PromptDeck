import { chromium } from 'playwright-core';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';

const [distArg, revision, output] = process.argv.slice(2);
const dist = resolve(distArg);
const profile = await mkdtemp(resolve(tmpdir(), 'pd-new-focus-'));
const results = [];
let context;
try {
  context = await chromium.launchPersistentContext(profile, {
    headless: true, executablePath: chromium.executablePath(),
    args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`]
  });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
  const page = await context.newPage();
  const url = `chrome-extension://${new URL(worker.url()).host}/src/options/index.html`;
  const title = page.getByLabel('Prompt title', { exact: true });
  const manager = page.locator('.pd-manager');
  const focus = () => page.evaluate(() => {
    const element = document.activeElement;
    return {
      tag: element.tagName, label: element.getAttribute('aria-label'),
      role: element.getAttribute('role'), text: element.tagName === 'BODY' ? '' : element.textContent.trim(),
      value: element instanceof HTMLInputElement ? element.value : null,
      area: element.closest('main') ? 'editor' : element.closest('aside') ? 'sidebar' : null,
      currentInnerScroll: document.querySelector('main').scrollTop,
      managerScroll: document.querySelector('.pd-manager').scrollTop
    };
  });
  const list = () => page.evaluate(async () => {
    const response = await chrome.runtime.sendMessage({ type: 'PROMPTS_LIST' });
    if (!response.ok) throw Error(response.error);
    return response.data;
  });
  for (const width of [1280, 640, 375]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(url);
    await title.waitFor({ state: 'attached' });
    const before = await list();
    await page.getByLabel('Search prompts', { exact: true }).focus();
    await page.keyboard.press('Tab');
    const newFocus = await focus();
    await page.keyboard.press('Enter');
    await page.locator('[data-pd-editor-new]').waitFor();
    await page.waitForFunction(() => !document.querySelector('button[aria-label="New prompt"]').disabled);
    const after = await focus();
    const titleBeforeTyping = await title.inputValue();
    await page.keyboard.type('First');
    const titleAfterTyping = await title.inputValue();
    const route = [];
    for (let step = 1; step <= 32; step++) {
      await page.keyboard.press('Tab');
      const target = await focus();
      route.push(target);
      if (target.label === 'Prompt title') break;
    }
    results.push({ width, newFocus, after, titleBeforeTyping, titleAfterTyping, route,
      reachedTitle: route.at(-1)?.label === 'Prompt title', savedUnchanged: JSON.stringify(before) === JSON.stringify(await list()),
      managerWidth: await manager.evaluate(element => element.clientWidth) });
  }
  await writeFile(output, JSON.stringify({ evidenceType: 'synthetic native keyboard discovery', revision, results }, null, 2) + '\n');
  console.log(JSON.stringify(results.map(({width,newFocus,after,titleBeforeTyping,titleAfterTyping,route,reachedTitle,savedUnchanged}) =>
    ({width,newFocus:newFocus.label,after:after.tag,titleBeforeTyping,titleAfterTyping,tabs:route.length,reachedTitle,savedUnchanged}))));
} finally {
  await context?.close();
  await rm(profile, { recursive: true, force: true });
}
