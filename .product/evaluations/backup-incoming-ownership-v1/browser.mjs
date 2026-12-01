import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';
const [extension, revision] = process.argv.slice(2);
const fixtures = JSON.parse(await readFile(new URL('./fixtures.json', import.meta.url), 'utf8'));
const profile = await mkdtemp(resolve(tmpdir(), 'pd-incoming-browser-'));
let context;
try {
  context = await chromium.launchPersistentContext(profile, {
    headless: true, executablePath: chromium.executablePath(),
    args: [`--disable-extensions-except=${resolve(extension)}`, `--load-extension=${resolve(extension)}`]
  });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  await page.goto(`chrome-extension://${new URL(worker.url()).host}/src/options/index.html`);
  const ready = () => page.getByLabel('Prompt title', { exact: true }).waitFor();
  const runtime = message => page.evaluate(message => chrome.runtime.sendMessage(message), message);
  await ready();
  const seed = structuredClone(fixtures.find(f => f.name === 'unique-control').backup.data.prompts[0]);
  Object.assign(seed, { id: 'sentinel', title: 'Sentinel', command: '/sentinel' });
  seed.versions[0].promptId = 'sentinel';
  const results = [];
  for (const name of ['primary-alias', 'same-id-different-content']) {
    const fixture = fixtures.find(f => f.name === name);
    for (const mode of ['merge-safe', 'merge-update', 'replace']) {
      await runtime({ type: 'PROMPTS_REPLACE_ALL', prompts: [seed] });
      await page.reload(); await ready();
      const before = (await runtime({ type: 'PROMPTS_LIST' })).data;
      await page.locator('input[type="file"]').setInputFiles({
        name: name + '.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(fixture.backup))
      });
      const dialog = page.getByRole('dialog');
      await dialog.getByText(name + '.json', { exact: true }).waitFor();
      if (mode === 'merge-update') await dialog.getByRole('button', { name: /Merge and update/ }).click();
      if (mode === 'replace') {
        await dialog.getByRole('button', { name: /Replace all local data/ }).click();
        await dialog.getByPlaceholder('REPLACE').fill('REPLACE');
      }
      const preview = await dialog.innerText();
      const previewState = (await runtime({ type: 'PROMPTS_LIST' })).data;
      await dialog.getByRole('button', { name: 'Apply import', exact: true }).click();
      await page.getByText(/Import complete/).first().waitFor();
      const outcome = await page.getByText(/Import complete/).first().innerText();
      await page.reload(); await ready();
      const stored = (await runtime({ type: 'PROMPTS_LIST' })).data;
      results.push({ name, mode, preview, outcome, previewUnchanged: JSON.stringify(before) === JSON.stringify(previewState),
        stored: stored.map(({ id, command, aliases, body }) => ({ id, command, aliases, body })) });
    }
  }
  console.log(JSON.stringify({ evidenceType: 'synthetic', sourceRevision: revision, results }, null, 2));
} finally { await context?.close(); await rm(profile, { recursive: true, force: true }); }
