import { chromium } from 'playwright-core';
import { mkdtemp, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { performance } from 'node:perf_hooks';
import { createHash } from 'node:crypto';
import { fixture } from './fixture.mjs';
const [distArg, revision] = process.argv.slice(2);
const dist = resolve(distArg), profile = await mkdtemp(resolve(tmpdir(), 'pd032-browser-'));
let context;
const timeout = setTimeout(() => { void context?.close(); }, 60_000);
try {
  context = await chromium.launchPersistentContext(profile, { headless: true, executablePath: chromium.executablePath(),
    viewport: { width: 1280, height: 900 }, args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`] });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
  const page = await context.newPage(); page.setDefaultTimeout(8000);
  await page.goto(`chrome-extension://${new URL(worker.url()).host}/src/options/index.html`);
  await page.getByLabel('Prompt title', { exact: true }).waitFor();
  const prompt = fixture(3000);
  const runtime = message => page.evaluate(async message => {
    const response = await chrome.runtime.sendMessage(message);
    if (!response.ok) throw Error(response.error);
    return response.data;
  }, message);
  await runtime({ type: 'PROMPTS_REPLACE_ALL', prompts: [prompt] });
  await page.reload();
  await page.waitForFunction(() => document.querySelector('[aria-label="Prompt title"]')?.value === 'Synthetic comparison reuse');
  const search = page.getByLabel('Search prompts', { exact: true });
  const left = page.getByLabel('Left version', { exact: true });
  const right = page.getByLabel('Right version', { exact: true });
  const paint = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
  const snapshot = async () => {
    const rows = await page.getByRole('region', { name: 'Version diff', exact: true }).locator(':scope > div').allTextContents();
    return { left: await left.inputValue(), right: await right.inputValue(), count: rows.length,
      hash: createHash('sha256').update(JSON.stringify(rows)).digest('hex'), rows };
  };
  const results = [];
  // Fixed ABBA order provides repeated equal-content references at the SAME 3000-line scale.
  for (const [index, condition] of ['equal', 'unequal', 'unequal', 'equal'].entries()) {
    await search.fill(''); await left.selectOption('v1'); await right.selectOption(condition === 'equal' ? 'v1' : 'v2');
    await paint(); const before = await snapshot();
    await search.focus();
    const start = performance.now();
    await page.keyboard.type('Synth');
    await page.waitForFunction(() => document.querySelector('[aria-label="Search prompts"]')?.value === 'Synth');
    await paint();
    const elapsedMs = performance.now() - start;
    const after = await snapshot();
    if (before.hash !== after.hash || before.left !== after.left || before.right !== after.right) throw Error('Comparison changed during unrelated search');
    results.push({ name: 'five-character-search', index, condition, elapsedMs, actualQuery: await search.inputValue(), before, after });
  }
  await search.fill(''); await left.selectOption('v1'); await right.selectOption('v2'); await paint();
  const beforeUsage = await snapshot();
  await runtime({ type: 'PROMPTS_RECORD_USAGE', id: prompt.id, host: 'synthetic032.invalid' });
  await page.waitForTimeout(400); await paint();
  results.push({ name: 'usage-refresh-semantic-control', before: beforeUsage, after: await snapshot() });
  const label = page.getByLabel('v1 label', { exact: true });
  await label.fill('Local rail label'); await paint();
  results.push({ name: 'rail-label-semantic-control', label: await label.inputValue(), comparison: await snapshot() });
  console.log(JSON.stringify({ evidenceType: 'synthetic-actual-production-browser', revision, chromium: context.browser()?.version(),
    viewport: { width: 1280, height: 900 }, fixtureLines: 3000, results }, null, 2));
} finally { clearTimeout(timeout); await context?.close(); await rm(profile, { recursive: true, force: true }); }
