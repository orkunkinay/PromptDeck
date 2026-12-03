import fs from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { isDeepStrictEqual as equal } from 'node:util';
import { chromium } from 'playwright-core';
import { installObservers, guardPreflight, send, settle, selectCommand } from '../dirty-saved-new-discovery-v1/helpers.mjs';

const [releaseFile, output] = process.argv.slice(2);
if (!output) throw new Error('RELEASE_JSON NEW_RAW_JSON required');
const releaseBytes = await fs.readFile(releaseFile), release = JSON.parse(releaseBytes);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const root = path.resolve(release.browserArchive), cliRoot = await fs.realpath(release.cliArchive);
const cliEntry = await fs.realpath(release.cliEntry);
if (!cliEntry.startsWith(cliRoot + path.sep)) throw new Error('CLI entry must belong to its released source archive');
if (release.cliSource !== release.browserSource) throw new Error('Both surfaces require the same accepted source identity');
for (const [relative, archive] of [['src/options/main.tsx', root], ['src/core/fileStore.ts', cliRoot], ['src/cli/run.ts', cliRoot]]) {
  const actual = await fs.readFile(path.join(archive, relative));
  if (!actual.equals(execFileSync('git', ['show', `${release.browserSource}:${relative}`]))) throw new Error(`Actual Git source mismatch: ${relative}`);
}
if (sha(await fs.readFile(cliEntry)) !== release.cliSha256) throw new Error('Packaged CLI digest mismatch');
const dist = path.join(root, 'dist'), html = await fs.readFile(path.join(dist, 'src/options/index.html'));
if (sha(html) !== release.optionsHtmlSha256) throw new Error('HTML digest mismatch');
const optionsPath = html.toString().match(/src="([^"]+\.js)"/)[1].replace(/^\//, '');
if (sha(await fs.readFile(path.join(dist, optionsPath))) !== release.optionsSha256) throw new Error('Options digest mismatch');
const executableDigest = createHash('sha256');
for await (const chunk of createReadStream(chromium.executablePath())) executableDigest.update(chunk);
if (executableDigest.digest('hex') !== release.chromiumExecutableSha256) throw new Error('Browser executable digest mismatch');
const fixtureBytes = await fs.readFile(new URL('./fixture.json', import.meta.url)), fixture = JSON.parse(fixtureBytes);
if (sha(fixtureBytes) !== release.fixtureSha256) throw new Error('Fixture release mismatch');
const reservation = await fs.open(output, 'wx', 0o600);
await reservation.close();
const report = { kind: 'synthetic-actual-two-surface-title-portability-discovery', sourceRevision: release.browserSource,
  releaseSha256: sha(releaseBytes), optionsSha256: release.optionsSha256, cliSha256: release.cliSha256,
  executableSha256: release.chromiumExecutableSha256, fixtureSha256: sha(fixtureBytes), cli: [], queries: [], errors: [], blockedRequests: [] };
const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'pd-title-portability-'));
const emptyPath = path.join(temporary, 'empty-path'), library = path.join(temporary, 'library.json'), input = path.join(temporary, 'input.json');
await fs.mkdir(emptyPath);
await fs.writeFile(input, JSON.stringify(fixture.backup, null, 2) + '\n', { flag: 'wx' });
const inputBytes = await fs.readFile(input);
await fs.writeFile(library, JSON.stringify({ kind: 'promptdeck.library', schemaVersion: 1, updatedAt: fixture.backup.exportedAt, prompts: [], settings: fixture.settings }), { flag: 'wx' });
let context, page, deadlineHit = false;
const deadline = Date.now() + 90_000;
const timer = setTimeout(() => { deadlineHit = true; void context?.close().catch(() => {}); }, 90_000);
const canonical = records => [...records].sort((a, b) => a.id.localeCompare(b.id));
async function save() {
  const bytes = Buffer.from(JSON.stringify(report, null, 2) + '\n');
  if (bytes.length > 4 * 1024 * 1024) throw new Error('4MiB raw cap exceeded');
  await fs.writeFile(output, bytes);
}
function cli(args) {
  const remaining = deadline - Date.now();
  if (remaining <= 0) throw new Error('Overall deadline reached before CLI call');
  const result = spawnSync(process.execPath, [cliEntry, ...args, '--library', library], {
    env: { ...process.env, PATH: emptyPath, PROMPTDECK_LIBRARY: library, TMPDIR: temporary },
    encoding: 'utf8', timeout: Math.min(10000, remaining), maxBuffer: 1024 * 1024
  });
  const entry = { args, explicitOwnedLibrary: true, status: result.status, signal: result.signal,
    errorCode: result.error?.code || null, stdout: result.stdout, stderr: result.stderr };
  report.cli.push(entry);
  if (result.error || result.status !== 0) throw new Error(`CLI ${args[0]} failed; exact first output retained`);
  return entry;
}
async function closeOwned() {
  if (!context) return;
  const owned = context;
  let closeTimer;
  try {
    await Promise.race([owned.close(), new Promise((_, reject) => { closeTimer = setTimeout(() => reject(new Error('Owned browser close exceeded5s')), 5000); })]);
    if (owned.pages().length) throw new Error('Owned pages remain');
    context = undefined;
  } finally { clearTimeout(closeTimer); }
}
async function browserStore() {
  const prompts = await send(page, { type: 'PROMPTS_LIST' });
  const settings = await send(page, { type: 'SETTINGS_GET' });
  const durable = await page.evaluate(async () => {
    const settings = await chrome.storage.local.get('promptdeck.settings');
    const prompts = await new Promise((resolve, reject) => {
      const request = indexedDB.open('PromptDeckDB');
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result, transaction = db.transaction('prompts', 'readonly'), read = transaction.objectStore('prompts').getAll();
        transaction.oncomplete = () => { db.close(); resolve(read.result); };
        transaction.onabort = () => { db.close(); reject(transaction.error); };
      };
    });
    return { settings, prompts };
  });
  const ui = await page.evaluate(() => ({ receipts: structuredClone(window.observerReceipts), gestures: structuredClone(window.observerGestures),
    guard: { intact: window.observerGuard.intact(), calls: [...window.observerGuard.calls] } }));
  return { prompts, settings, durable, ui };
}
try {
  report.cliImport = cli(['import', input, '--mode', 'merge-safe']);
  report.cliStored = JSON.parse(await fs.readFile(library, 'utf8'));
  const cliExport = path.join(temporary, 'cli-export.json');
  cli(['export', cliExport]);
  report.cliExport = JSON.parse(await fs.readFile(cliExport, 'utf8'));
  for (const query of fixture.queries) {
    const prompt = fixture.backup.data.prompts.find(p => p.id === query.id);
    const word = cli(['search', query.word, '--json']);
    const exact = cli(['show', prompt.command, '--json']);
    report.queries.push({ surface: 'cli', query: query.word, id: query.id, matches: JSON.parse(word.stdout),
      exactCommand: prompt.command, resolved: JSON.parse(exact.stdout) });
  }
  report.cliAfterRetrieval = JSON.parse(await fs.readFile(library, 'utf8'));
  await save();
  context = await chromium.launchPersistentContext(path.join(temporary, 'profile'), {
    headless: true, executablePath: chromium.executablePath(), permissions: [], viewport: { width: 1280, height: 900 },
    timeout: Math.max(1, Math.min(15000, deadline - Date.now())), args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`]
  });
  context.on('close', () => { report.browserCloseEvent = true; });
  if (deadlineHit || Date.now() >= deadline) { await closeOwned(); throw new Error('Deadline reached during owned launch'); }
  await installObservers(context);
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker', { timeout: 10000 });
  const origin = 'chrome-extension://' + new URL(worker.url()).host;
  await context.route('**/*', route => {
    if (route.request().url().startsWith(origin + '/')) return route.continue();
    report.blockedRequests.push(route.request().url());
    return route.abort();
  });
  page = await context.newPage();
  page.setDefaultTimeout(5000);
  page.on('pageerror', error => report.errors.push(String(error)));
  page.on('dialog', async dialog => { report.unexpectedDialog = { type: dialog.type(), message: dialog.message() }; await dialog.dismiss(); });
  await page.goto(origin + '/src/options/index.html');
  await page.getByLabel('PromptDeck trigger', { exact: true }).waitFor();
  report.guardInitial = await guardPreflight(page);
  await send(page, { type: 'PROMPTS_LIST' });
  await send(page, { type: 'PROMPTS_REPLACE_ALL', prompts: [] });
  await send(page, { type: 'SETTINGS_SAVE', settings: fixture.settings });
  await page.reload();
  await page.waitForFunction(() => document.querySelector('[aria-label="PromptDeck trigger"]')?.value === '::' &&
    document.querySelector('.pd-sidebar-prompts .tabular-nums')?.textContent.trim() === '0');
  report.guardReload = await guardPreflight(page);
  report.browserBefore = await browserStore();
  if (report.browserBefore.prompts.length !== 0 || !equal(report.browserBefore.settings, fixture.settings)) throw new Error('Actual empty owned browser preflight failed');
  await page.evaluate(() => { window.observerReceipts = []; window.observerGestures = []; });
  await page.locator('input[type="file"]').setInputFiles({ name: 'portable-titles.json', mimeType: 'application/json', buffer: inputBytes });
  await page.locator('dialog[open]').waitFor();
  await page.getByRole('button', { name: /Merge safely/ }).click();
  await settle(page);
  report.preview = await page.evaluate(() => ({ text: document.querySelector('dialog[open]').innerText,
    selected: [...document.querySelectorAll('dialog[open] button.ring-4 strong')].map(e => e.textContent) }));
  if (!equal(report.preview.selected, ['Merge safely'])) throw new Error('Actual safe merge choice mismatch');
  await page.getByRole('button', { name: 'Apply import', exact: true }).click();
  await page.waitForFunction(() => !document.querySelector('dialog[open]') && document.body.innerText.includes('Import complete:'));
  report.browserAfterImport = await browserStore();
  if (report.browserAfterImport.prompts.length !== 2) throw new Error('Import completed without exact controlled record count');
  const downloadPromise = page.waitForEvent('download', { timeout: 5000 });
  await page.getByRole('button', { name: 'Export backup', exact: true }).click();
  const download = await downloadPromise;
  const browserExportBytes = await fs.readFile(await download.path());
  report.browserExport = JSON.parse(browserExportBytes);
  report.browserDownload = { suggestedFilename: download.suggestedFilename(), bytes: browserExportBytes.length, sha256: sha(browserExportBytes) };
  const search = page.getByLabel('Search prompts', { exact: true });
  for (const query of fixture.queries) {
    await search.fill(query.word);
    await settle(page);
    const actual = await page.evaluate(() => ({ query: document.querySelector('[aria-label="Search prompts"]').value,
      commands: [...document.querySelectorAll('.pd-sidebar-prompts button div.mt-1')].map(e => e.textContent.trim()) }));
    const prompt = fixture.backup.data.prompts.find(p => p.id === query.id);
    await search.fill(prompt.command);
    await settle(page);
    await selectCommand(page, prompt.command);
    await page.waitForFunction(command => document.querySelector('[aria-label="Command"]')?.value === command, prompt.command.slice(1));
    const exact = await page.evaluate(() => ({ command: document.querySelector('[aria-label="Command"]').value,
      title: document.querySelector('[aria-label="Prompt title"]').value, content: document.querySelector('[aria-label="Prompt content"]').value }));
    report.queries.push({ surface: 'browser', id: query.id, query: query.word, actualQuery: actual.query, resultCommands: actual.commands,
      resultIds: actual.commands.map(command => report.browserAfterImport.prompts.find(p => p.command === command)?.id), exact });
  }
  report.browserAfterRetrieval = await browserStore();
  report.observation = fixture.backup.data.prompts.map(input => {
    const cli = report.cliStored.prompts.find(p => p.id === input.id), browser = report.browserAfterImport.prompts.find(p => p.id === input.id);
    const withoutTitle = ({title, ...other}) => other;
    return { id: input.id, inputTitle: input.title, cliTitle: cli?.title, browserTitle: browser?.title,
      cliTitleExact: cli?.title === input.title, browserTitleExact: browser?.title === input.title,
      cliOtherFieldsExact: equal(withoutTitle(cli), withoutTitle(input)), browserOtherFieldsExact: equal(withoutTitle(browser), withoutTitle(input)),
      cliExportTitle: report.cliExport.data.prompts.find(p => p.id === input.id)?.title,
      browserExportTitle: report.browserExport.data.prompts.find(p => p.id === input.id)?.title };
  });
  report.validity = {
    exactIdsAndHistories: report.observation.every(p => p.cliOtherFieldsExact && p.browserOtherFieldsExact),
    cliRetrievalReadOnly: equal(report.cliStored, report.cliAfterRetrieval),
    browserRetrievalReadOnly: equal(canonical(report.browserAfterImport.prompts), canonical(report.browserAfterRetrieval.prompts)),
    exactExports: equal(canonical(report.cliStored.prompts), canonical(report.cliExport.data.prompts)) &&
      equal(canonical(report.browserAfterImport.prompts), canonical(report.browserExport.data.prompts)),
    exactRawBrowserStore: equal(canonical(report.browserAfterImport.prompts), canonical(report.browserAfterImport.durable.prompts.map(({commandTokens, ...publicRecord}) => publicRecord))),
    ordinaryCommandRetrieval: fixture.backup.data.prompts.every(input => {
      const cli = report.queries.find(q => q.surface === 'cli' && q.id === input.id);
      const browser = report.queries.find(q => q.surface === 'browser' && q.id === input.id);
      return cli?.resolved.id === input.id && cli.resolved.resolved.content === input.body &&
        browser?.exact.command === input.command.slice(1) && browser.exact.content === input.body;
    }),
    actualImportOnlyMutation: report.browserAfterRetrieval.ui.receipts.filter(r => ['PROMPTS_REPLACE_ALL','SETTINGS_SAVE','PROMPTS_SAVE','PROMPTS_RECORD_USAGE'].includes(r.message.type)).length === 1 &&
      report.browserAfterRetrieval.ui.receipts.some(r => r.message.type === 'PROMPTS_REPLACE_ALL' && r.reply?.ok),
    settingsPreserved: equal(report.cliStored.settings, fixture.settings) && equal(report.cliExport.data.settings, fixture.settings) &&
      equal(report.browserAfterImport.settings, fixture.settings) && equal(report.browserExport.data.settings, fixture.settings),
    guarded: report.browserAfterRetrieval.ui.guard.intact && report.browserAfterRetrieval.ui.guard.calls.length === 0,
    noErrors: report.errors.length === 0 && report.blockedRequests.length === 0 && !report.unexpectedDialog
  };
} catch (error) {
  report.observerFailure = String(error.stack || error);
  if (page) try { report.actualFaultStore = await browserStore(); } catch (fault) { report.snapshotFailure = String(fault); }
} finally {
  try { await closeOwned(); report.closeCompleted = true; } catch (error) { report.closeFailure = String(error); }
  clearTimeout(timer);
  await fs.rm(temporary, { recursive: true, force: true });
  report.cleanup = { closeCompleted: report.closeCompleted === true, ownedTemporaryRemoved: true, deadlineHit };
  try { await save(); } catch (error) { console.error(JSON.stringify({ outputFailure: String(error), cleanup: report.cleanup })); }
}
console.log(JSON.stringify({ observerFailure: report.observerFailure, observation: report.observation, validity: report.validity, cleanup: report.cleanup }));
