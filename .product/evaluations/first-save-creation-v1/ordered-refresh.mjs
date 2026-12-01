import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';

const [extension, revision, output] = process.argv.slice(2);
const profile = await mkdtemp(resolve(tmpdir(), 'pd-first-save-ordered-'));
let context;

try {
  context = await chromium.launchPersistentContext(profile, {
    executablePath: chromium.executablePath(), headless: true,
    viewport: { width: 1280, height: 900 },
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
  });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  await page.addInitScript(() => {
    const native = chrome.runtime.sendMessage.bind(chrome.runtime);
    const observer = { native, holdSave: false, holdNextList: false, heldIds: [] };
    window.orderedSaveProbe = observer;
    chrome.runtime.sendMessage = (message, ...args) => {
      const callback = args.at(-1);
      if (typeof callback !== 'function') return native(message, ...args);
      if (observer.holdSave && message.type === 'PROMPTS_SAVE' && message.prompt.command === '/first-a') {
        observer.holdSave = false;
        return native(message, response => {
          observer.releaseFirstReply = () => {
            observer.holdNextList = true;
            callback(response);
          };
        });
      }
      if (observer.holdNextList && message.type === 'PROMPTS_LIST') {
        observer.holdNextList = false;
        return native(message, response => {
          observer.heldIds = response?.data?.map(({ id, command }) => ({ id, command })) ?? [];
          observer.releaseOldList = () => callback(response);
        });
      }
      return native(message, ...args);
    };
  });
  const dialogs = [];
  page.on('dialog', async dialog => {
    dialogs.push({ type: dialog.type(), message: dialog.message() });
    await dialog.accept();
  });
  await page.goto(`chrome-extension://${new URL(worker.url()).host}/src/options/index.html`);
  const title = page.getByLabel('Prompt title', { exact: true });
  const body = page.getByLabel('Prompt content', { exact: true });
  const command = page.getByLabel('Command', { exact: true });
  const button = name => page.getByRole('button', { name, exact: true });
  await title.waitFor();
  const list = () => page.evaluate(async () => (await window.orderedSaveProbe.native({ type: 'PROMPTS_LIST' })).data);
  const openDraft = async (name, value, text) => {
    await button('New prompt').click();
    await page.locator('[data-pd-editor-new]').waitFor();
    await title.fill(name);
    await command.fill(value);
    await body.fill(text);
  };
  await openDraft('First requested prompt', 'first-a', 'Original request A');
  await page.evaluate(() => { window.orderedSaveProbe.holdSave = true; });
  await button('Save').click();
  await page.waitForFunction(() => Boolean(window.orderedSaveProbe.releaseFirstReply));
  const afterFirstCommit = await list();
  assert.equal(afterFirstCommit.find(({ command }) => command === '/first-a')?.versions[0]?.content, 'Original request A');
  await openDraft('Second requested prompt', 'first-b', 'Original request B');
  assert.ok(dialogs.some(({ message }) => /discard/i.test(message)));
  await page.evaluate(() => window.orderedSaveProbe.releaseFirstReply());
  await page.waitForFunction(() => Boolean(window.orderedSaveProbe.releaseOldList));
  const oldList = await page.evaluate(() => window.orderedSaveProbe.heldIds);
  assert.ok(oldList.some(({ command }) => command === '/first-a'));
  assert.ok(!oldList.some(({ command }) => command === '/first-b'));
  await button('Save').click();
  await page.waitForFunction(() => !document.querySelector('[data-pd-editor-new]'));
  await page.getByRole('button', { name: 'Second requested prompt /first-b', exact: true }).waitFor();
  await page.waitForTimeout(450);
  const observe = async () => ({
    title: await title.inputValue(), body: await body.inputValue(),
    secondRowCount: await page.getByRole('button', { name: 'Second requested prompt /first-b', exact: true }).count(),
    deletionNotices: await page.locator('[data-pd-editor-deleted]').count(),
  });
  const beforeRelease = await observe();
  const savedBefore = await list();
  await page.evaluate(() => window.orderedSaveProbe.releaseOldList());
  await page.waitForTimeout(450);
  const afterRelease = await observe();
  const savedAfter = await list();
  const report = {
    evidenceType: 'synthetic-native-browser-with-held-postcommit-response', revision, dialogs, oldList,
    beforeRelease, afterRelease,
    authoritativeBefore: savedBefore.map(({ id, command, versions }) => ({ id, command, versions })),
    authoritativeAfter: savedAfter.map(({ id, command, versions }) => ({ id, command, versions })),
    passed: JSON.stringify(beforeRelease) === JSON.stringify(afterRelease) &&
      JSON.stringify(savedBefore) === JSON.stringify(savedAfter) && afterRelease.title === 'Second requested prompt' &&
      afterRelease.body === 'Original request B' && afterRelease.secondRowCount === 1 && afterRelease.deletionNotices === 0,
  };
  await writeFile(output, `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify({ passed: report.passed, beforeRelease, afterRelease }));
  if (!report.passed) process.exitCode = 1;
} finally {
  await context?.close();
  await rm(profile, { recursive: true, force: true });
}
