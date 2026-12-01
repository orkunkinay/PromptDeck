import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';

const [extension, revision, output] = process.argv.slice(2);
const require = createRequire(resolve('package.json'));
const { chromium } = require('playwright-core');
const profile = await mkdtemp(resolve(tmpdir(), 'pd-saved-export-'));
let context;

try {
  context = await chromium.launchPersistentContext(profile, {
    executablePath: chromium.executablePath(),
    headless: true,
    viewport: { width: 1280, height: 900 },
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
  });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
  const manager = `chrome-extension://${new URL(worker.url()).host}/src/options/index.html`;
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  await page.goto(manager);
  const title = page.getByLabel('Prompt title', { exact: true });
  await title.waitFor();
  const message = async request => {
    const reply = await page.evaluate(request => chrome.runtime.sendMessage(request), request);
    if (!reply.ok) throw new Error(reply.error);
    return reply.data;
  };
  const original = (await message({ type: 'PROMPTS_LIST' }))[0];
  const id = 'saved-export-fixture';
  const v1 = {
    ...original.versions[0], id: 'v1', promptId: id, label: 'Original saved label',
    content: 'First saved prompt body.', isDefault: false,
  };
  const v2 = { ...v1, id: 'v2', label: 'Second saved label', content: 'Newest saved prompt body.', isDefault: true };
  const fixture = {
    ...original, id, title: 'Export ownership fixture', command: '/saved-export-fixture',
    body: v2.content, defaultVersionId: 'v2', versions: [v1, v2],
  };
  await message({ type: 'PROMPTS_REPLACE_ALL', prompts: [fixture] });
  await page.reload();
  const body = page.getByLabel('Prompt content', { exact: true });
  await page.getByRole('button', { name: 'Export ownership fixture /saved-export-fixture', exact: true }).waitFor();
  const downloadText = async label => {
    const pending = page.waitForEvent('download');
    await page.getByRole('button', { name: label, exact: true }).click();
    return await readFile(await (await pending).path(), 'utf8');
  };
  const capture = async name => ({
    name,
    saved: (await message({ type: 'PROMPTS_LIST' }))[0],
    editor: { title: await title.inputValue(), body: await body.inputValue() },
    exported: JSON.parse(await downloadText('Export backup')).data.prompts[0],
    markdown: await downloadText('Export selected Markdown'),
  });
  const cases = [await capture('clean saved control')];
  await title.fill('Unsaved title');
  await page.getByLabel('v1 label', { exact: true }).fill('Unsaved rail label');
  await page.getByRole('button', { name: 'Set v1 as default version', exact: true }).click();
  cases.push(await capture('unsaved title, version label and default'));
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Delete v2', exact: true }).click();
  cases.push(await capture('unsaved deletion of a saved version'));
  const result = { revision, evidenceType: 'synthetic-actual-browser-download', cases };
  await writeFile(output, JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify(cases.map(({ name, saved, exported, editor, markdown }) => ({
    name,
    savedDefault: saved.defaultVersionId,
    exportedDefault: exported.defaultVersionId,
    savedVersions: saved.versions.map(({ id, label }) => ({ id, label })),
    exportedVersions: exported.versions.map(({ id, label }) => ({ id, label })),
    editor,
    markdownBody: markdown.split('\n\n').at(-1),
  })), null, 2));
} finally {
  await context?.close();
  await rm(profile, { recursive: true, force: true });
}
