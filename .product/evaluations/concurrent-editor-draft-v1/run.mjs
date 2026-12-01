import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';
const [extensionArg, revision, output] = process.argv.slice(2);
const extension = resolve(extensionArg);
const profile = await mkdtemp(resolve(tmpdir(), 'pd-concurrent-draft-'));
let ctx;
try {
  ctx = await chromium.launchPersistentContext(profile, {
    headless: true, executablePath: chromium.executablePath(),
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`]
  });
  const worker = ctx.serviceWorkers()[0] ?? await ctx.waitForEvent('serviceworker');
  const url = `chrome-extension://${new URL(worker.url()).host}/src/options/index.html`;
  const p = await ctx.newPage();
  p.setDefaultTimeout(5000);
  await p.goto(url);
  await p.getByLabel('Prompt title', { exact: true }).waitFor();
  const runtime = async message => {
    const response = await p.evaluate(message => chrome.runtime.sendMessage(message), message);
    if (!response.ok) throw new Error(JSON.stringify(response));
    return response.data;
  };
  const seed = (await runtime({ type: "PROMPTS_LIST" }))[0];
  const fixture = {
    ...seed,
    id: "independent-refresh",
    command: "/independent-refresh",
    title: "Independent baseline",
    aliases: [],
    tags: [],
    description: "Evaluation fixture",
    body: "Saved {{subject}}",
    variables: {
      subject: { name: "subject", required: true, inputKind: "text" },
    },
    versions: [
      {
        id: "v1",
        promptId: "independent-refresh",
        label: "Original",
        content: "Saved {{subject}}",
        changelog: "Fixture baseline",
        createdBy: "local user",
        createdAt: "2026-01-01T00:00:00Z",
        isDefault: true,
      },
    ],
    defaultVersionId: "v1",
    variants: [
      {
        id: "holdout-variant",
        promptId: "independent-refresh",
        name: "Brief",
        suffix: "brief",
        description: "Fixture variant",
        content: "Saved variant",
        createdAt: "2026-01-01T00:00:00Z",
        updatedAt: "2026-01-01T00:00:00Z",
      },
    ],
    usageCount: 0,
    useCount: 0,
    hostUseStats: {},
    lastUsedAt: undefined,
  };
  const title = page => page.getByLabel('Prompt title', { exact: true });
  const body = page => page.getByLabel('Prompt content', { exact: true });
  async function waitValue(locator, expected) {
    await locator.waitFor();
    await locator.evaluate((element, expected) => new Promise((resolve, reject) => {
      const start = performance.now();
      function check() {
        if (element.value === expected) return resolve();
        if (performance.now() - start > 4500) return reject(new Error('Unexpected selected value: ' + element.value));
        setTimeout(check, 20);
      }
      check();
    }), expected);
  }
  async function select(page, prompt = fixture) {
    await page.getByRole('button', { name: `${prompt.title} ${prompt.command}`, exact: true }).click();
    await waitValue(title(page), prompt.title);
    await waitValue(body(page), prompt.body);
  }
  async function prepare() {
    await runtime({ type: 'PROMPTS_REPLACE_ALL', prompts: [fixture, seed] });
    await p.reload(); await select(p);
  }
  const saved = async () => (await runtime({ type: 'PROMPTS_LIST' })).find(x => x.id === fixture.id);
  async function capture() {
    return {
      title: await title(p).inputValue(), body: await body(p).inputValue(),
      defaultValue: await p.getByLabel('Default value for subject', { exact: true }).inputValue(),
      variant: await p.getByLabel('Variant name', { exact: true }).inputValue(),
      note: await p.getByLabel('Changelog', { exact: true }).inputValue(),
      minor: await p.getByLabel('Minor edit without version', { exact: true }).isChecked()
    };
  }
  async function dirty() {
    await title(p).fill('Local draft title'); await body(p).fill('Local draft {{subject}}');
    await p.getByLabel('Default value for subject', { exact: true }).fill('Local default');
    await p.getByLabel('Variant name', { exact: true }).fill('Local variant');
    await p.getByLabel('Changelog', { exact: true }).fill('Local note');
    await p.getByLabel('Minor edit without version', { exact: true }).check();
  }
  async function remoteSave(target = fixture) {
    const other = await ctx.newPage();
    other.setDefaultTimeout(5000);
    await other.goto(url); await select(other, target);
    await title(other).fill('Remote title'); await body(other).fill('Remote body {{subject}}');
    await other.getByRole('button', { name: 'Save', exact: true }).click();
    await other.getByText('Saved locally', { exact: true }).first().waitFor();
    await other.close();
    // Fixed observation window also captures a destructive refresh without waiting for its expected values.
    await p.waitForTimeout(500);
  }
  const results = [];
  await prepare(); await dirty();
  const before = await capture(); await remoteSave();
  const after = await capture(), remote = await saved();
  results.push({ name: 'dirty-same-record', before, after, preserved: JSON.stringify(before) === JSON.stringify(after),
    remote, visibleText: await p.locator('body').innerText() });
  if (output) await p.screenshot({ path: output, fullPage: true });
  await prepare(); await remoteSave();
  results.push({ name: 'clean-same-record', observed: await capture(), stored: await saved() });
  await prepare(); await dirty();
  const unrelatedBefore = await capture(); await remoteSave(seed);
  results.push({ name: 'dirty-unrelated-record', before: unrelatedBefore, after: await capture(), stored: await saved() });
  await prepare(); await dirty();
  await p.getByRole('button', { name: 'Save', exact: true }).click();
  await p.getByText('Saved locally', { exact: true }).first().waitFor();
  const ownSaved = await saved();
  await p.reload();
  await waitValue(title(p), 'Local draft title');
  results.push({ name: 'own-save-reload', stored: ownSaved, observed: await capture() });
  await prepare();
  await p.getByLabel('v1 label', { exact: true }).fill('Local rail label');
  const railBeforeSave = await p.locator('body').innerText();
  await p.getByRole('button', { name: 'Save', exact: true }).click();
  await p.getByText('Saved locally', { exact: true }).first().waitFor();
  results.push({ name: 'rail-local-label-save', beforeText: railBeforeSave, stored: await saved(), visibleText: await p.locator('body').innerText() });
  await prepare(); await dirty();
  await p.evaluate(() => {
    const original = chrome.runtime.sendMessage.bind(chrome.runtime);
    window.releaseDraftSave = null;
    chrome.runtime.sendMessage = (message, ...rest) => {
      if (message.type === 'PROMPTS_SAVE') {
        window.releaseDraftSave = () => original(message, ...rest);
        return undefined;
      }
      return original(message, ...rest);
    };
  });
  await p.getByRole('button', { name: 'Save', exact: true }).click();
  await p.waitForFunction(() => typeof window.releaseDraftSave === 'function');
  await title(p).fill('Edited while save pending');
  await body(p).fill('Newer local {{subject}}');
  const pendingBefore = await capture();
  await p.evaluate(() => window.releaseDraftSave());
  await p.getByText('Saved locally', { exact: true }).first().waitFor();
  await p.waitForTimeout(500);
  results.push({ name: 'edit-during-own-save', before: pendingBefore, after: await capture(), stored: await saved(),
    visibleText: await p.locator('body').innerText(), classification: 'synthetic callback-aware delayed runtime delivery' });
  console.log(JSON.stringify({ evidenceType: 'synthetic-actual-browser', revision, extension, results }, null, 2));
} finally { await ctx?.close(); await rm(profile, { recursive: true, force: true }); }
