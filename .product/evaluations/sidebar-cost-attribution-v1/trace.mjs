import { chromium } from 'playwright-core';
import { mkdtemp, mkdir, rm, writeFile, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { performance } from 'node:perf_hooks';
import { createHash } from 'node:crypto';
import { makeLibrary } from '../sidebar-rendering-v1/fixtures.mjs';
const [dist, revision, outputArg = '/tmp/pd030'] = process.argv.slice(2);
if (!dist) throw Error('Usage: node trace.mjs <production-dist> <revision> [output-dir]');
const output = resolve(outputArg);
await mkdir(output, { recursive: true });
const started = performance.now();
const MAX_BYTES = 20 * 1024 * 1024;
let totalBytes = 0, context, stopReason = null;
const conditions = [];
const deadline = setTimeout(() => { void context?.close(); }, 60_000);
try {
  for (const size of [100, 5000]) {
    const profile = await mkdtemp(resolve(tmpdir(), 'pd030-trace-'));
    try {
      context = await chromium.launchPersistentContext(profile, {
        headless: true, executablePath: chromium.executablePath(), viewport: { width: 1280, height: 900 },
        args: [`--disable-extensions-except=${resolve(dist)}`, `--load-extension=${resolve(dist)}`]
      });
      const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
      const page = await context.newPage();
      page.setDefaultTimeout(5000);
      await page.goto(`chrome-extension://${new URL(worker.url()).host}/src/options/index.html`);
      await page.getByLabel('Prompt title', { exact: true }).waitFor();
      const library = makeLibrary(size, 4096);
      await page.evaluate(async prompts => {
        const response = await chrome.runtime.sendMessage({ type: 'PROMPTS_REPLACE_ALL', prompts });
        if (!response.ok) throw Error(response.error);
      }, library);
      await page.reload();
      const query = page.getByLabel('Search prompts', { exact: true });
      const waitRows = async expected => {
        await page.waitForFunction(expected => document.querySelectorAll('.pd-sidebar-prompts button').length === expected, expected);
        await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
      };
      await waitRows(size);
      await page.evaluate(() => document.addEventListener('input', event => {
        if (event.target?.getAttribute('aria-label') !== 'Search prompts') return;
        performance.mark('pd030:input');
      }, true));
      const measurements = [];
      async function reveal(name, text) {
        await query.fill('zzqqxx absent title'); await waitRows(0);
        const start = performance.now();
        await query.fill(text); await waitRows(size);
        const elapsedMs = performance.now() - start;
        await page.evaluate(() => performance.mark('pd030:rows-two-raf'));
        const commands = await page.locator('.pd-sidebar-prompts button div.mt-1').allTextContents();
        const expected = [...library].sort((a, b) => a.title.localeCompare(b.title)).map(x => x.command);
        if (JSON.stringify(commands.map(x => x.trim())) !== JSON.stringify(expected)) throw Error('Row/order mismatch');
        const browserMarks = await page.evaluate(() => performance.getEntriesByType('mark').slice(-2).map(({ name, startTime }) => ({ name, startTime })));
        measurements.push({ name, text, actualValue: await query.inputValue(), elapsedMs, rowCount: commands.length,
          orderSha256: createHash('sha256').update(JSON.stringify(commands)).digest('hex'), browserMarks });
      }
      await reveal('untraced-before', 'Synthetic prompt');
      const cdp = await context.newCDPSession(page);
      const chunks = [];
      let bytes = 0;
      cdp.on('Tracing.dataCollected', ({ value }) => {
        const length = Buffer.byteLength(JSON.stringify(value));
        bytes += length; totalBytes += length;
        if (totalBytes > MAX_BYTES) void context.close();
        else chunks.push(...value);
      });
      await cdp.send('Tracing.start', { categories: 'devtools.timeline,blink.user_timing,v8,disabled-by-default-v8.cpu_profiler',
        options: 'sampling-frequency=1000', transferMode: 'ReportEvents' });
      await reveal('traced-broad', 'Synthetic prompt');
      await reveal('traced-empty', '');
      const complete = new Promise(resolve => cdp.once('Tracing.tracingComplete', resolve));
      await cdp.send('Tracing.end'); await complete;
      await writeFile(resolve(output, `trace-${size}.json`), JSON.stringify({ traceEvents: chunks }));
      await reveal('untraced-after', 'Synthetic prompt');
      const reference = (measurements[0].elapsedMs + measurements[3].elapsedMs) / 2;
      const overheadRatio = measurements[1].elapsedMs / reference - 1;
      conditions.push({ size, bytes, measurements, overheadRatio,
        attributionAllowed: overheadRatio <= 0.2 && overheadRatio >= -0.2 });
      if (Math.abs(overheadRatio) > 0.2) break;
      if (performance.now() - started > 50_000) break;
    } finally { await context?.close(); context = undefined; await rm(profile, { recursive: true, force: true }); }
  }
} catch (error) { stopReason = String(error); } finally {
  clearTimeout(deadline);
  await context?.close();
  await writeFile(resolve(output, 'results.json'), JSON.stringify({ evidenceType: 'synthetic-trace-only', revision,
    viewport: { width: 1280, height: 900 }, totalBytes, stopReason, elapsedMs: performance.now() - started, conditions,
    fixtureSha256: createHash('sha256').update(await readFile(new URL('../sidebar-rendering-v1/fixtures.mjs', import.meta.url))).digest('hex') }, null, 2));
}
