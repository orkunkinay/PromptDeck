import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { isDeepStrictEqual } from 'node:util';

const [extensionArg, revision, cliArg, output] = process.argv.slice(2);
if (!output) throw new Error('Usage: run.mjs DIST FULL_REVISION CLI_MJS OUTPUT');
const extension = resolve(extensionArg), cli = resolve(cliArg);
const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(resolve('package.json'));
const { chromium } = require('playwright-core');
const scenariosRaw = await readFile(resolve(here, 'scenarios.json'));
const scenarios = JSON.parse(scenariosRaw);
const hash = value => createHash('sha256').update(value).digest('hex');
const temporary = await mkdtemp(resolve(tmpdir(), 'pd-saved-export-v1-'));
const results = [];
let context;
const sleep = milliseconds => new Promise(done => setTimeout(done, milliseconds));
const markdown = prompt => {
  const list = values => values.length ? values.map(value => `  - ${value}`).join('\n') : '[]';
  const version = prompt.versions.find(version => version.id === prompt.defaultVersionId) ?? prompt.versions[0];
  return ['---', `id: ${prompt.id}`, `command: ${prompt.command}`, 'aliases:', list(prompt.aliases), 'tags:', list(prompt.tags), `defaultVersionId: ${prompt.defaultVersionId}`, '---', '', `# ${prompt.title}`, '', version.content].join('\n');
};
try {
  context = await chromium.launchPersistentContext(resolve(temporary, 'profile'), {
    executablePath: chromium.executablePath(), headless: true,
    viewport: { width: 1280, height: 900 },
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`]
  });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
  const url = `chrome-extension://${new URL(worker.url()).host}/src/options/index.html`;
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  await page.addInitScript(() => {
    const original = chrome.runtime.sendMessage.bind(chrome.runtime);
    window.exportProbe = { mode: null, seen: 0, release: null, nativeSend: original };
    chrome.runtime.sendMessage = (message, ...args) => {
      const probe = window.exportProbe;
      if (probe.mode && message.type === probe.type) {
        const mode = probe.mode;
        probe.mode = null;
        probe.seen++;
        const callback = typeof args.at(-1) === 'function' ? args.at(-1) : null;
        if (mode === 'error') {
          const reply = { ok: false, error: 'Synthetic saved-export read failure. Retry export.' };
          if (callback) { queueMicrotask(() => callback(reply)); return undefined; }
          return Promise.resolve(reply);
        }
        if (callback) { probe.release = () => original(message, ...args); return undefined; }
        return new Promise(resolve => { probe.release = () => resolve(original(message, ...args)); });
      }
      return original(message, ...args);
    };
  });
  const send = async message => {
    const reply = await page.evaluate(message => window.exportProbe.nativeSend(message), message);
    if (!reply.ok) throw new Error(JSON.stringify(reply));
    return reply.data;
  };
  await page.goto(url);
  const title = () => page.getByLabel('Prompt title', { exact: true });
  const body = () => page.getByLabel('Prompt content', { exact: true });
  await title().waitFor();
  await sleep(250);
  const transportControl = await page.evaluate(async () => {
    const checks = {};
    for (const mode of ['error', 'delay']) {
      for (const callbackMode of [true, false]) {
        Object.assign(window.exportProbe, { mode, type: 'PROMPTS_LIST', seen: 0, release: null });
        let callbackCount = 0;
        const pending = callbackMode
          ? new Promise(resolve => chrome.runtime.sendMessage({ type: 'PROMPTS_LIST' }, response => { callbackCount++; resolve(response); }))
          : chrome.runtime.sendMessage({ type: 'PROMPTS_LIST' });
        if (mode === 'delay') window.exportProbe.release();
        const reply = await pending;
        checks[mode + (callbackMode ? 'Callback' : 'Promise')] = window.exportProbe.seen === 1 &&
          (callbackMode ? callbackCount === 1 : callbackCount === 0) &&
          (mode === 'error' ? reply.ok === false && reply.error.includes('Synthetic') : reply.ok === true && Array.isArray(reply.data));
      }
    }
    return checks;
  });
  if (!Object.values(transportControl).every(Boolean)) throw new Error('Fault transport control failed: ' + JSON.stringify(transportControl));
  const seed = (await send({ type: 'PROMPTS_LIST' }))[0];
  const settings = await send({ type: 'SETTINGS_GET' });
  const stamp = '2026-01-01T00:00:00.000Z';
  const fixture = id => {
    const versions = ['v1', 'v2'].map((version, index) => ({
      ...seed.versions[0], id: version, promptId: id, label: `Saved ${version}`,
      content: `${id} saved ${version} Unicode Ω\ntrailing space \t\n`,
      changelog: `Exact history ${index}`, createdAt: stamp, isDefault: index === 1
    }));
    return { ...seed, id, title: `Saved ${id}`, command: `/${id}`, aliases: [], tags: ['synthetic'],
      description: 'Saved export fixture', body: versions[1].content, versions, defaultVersionId: 'v2',
      variables: {}, variants: [], createdAt: stamp, updatedAt: stamp, useCount: 0, hostUseStats: {} };
  };
  const state = async () => ({ prompts: await send({ type: 'PROMPTS_LIST' }), settings: await send({ type: 'SETTINGS_GET' }) });
  const snapshot = async () => ({ title: await title().inputValue(), body: await body().inputValue(),
    labels: await page.locator('input[aria-label$=" label"]').evaluateAll(inputs => inputs.map(input => [input.getAttribute('aria-label'), input.value])),
    rail: await page.getByRole('list', { name: 'Saved prompt versions' }).count() ? await page.getByRole('list', { name: 'Saved prompt versions' }).textContent() : null });
  const downloads = [];
  page.on('download', download => downloads.push(download));
  async function collect(start) {
    const captured = [];
    for (const download of downloads.slice(start)) {
      const bytes = await readFile(await download.path());
      captured.push({ filename: download.suggestedFilename(), text: bytes.toString('utf8'), sha256: hash(bytes) });
    }
    return captured;
  }
  async function clickExport(format, keyboard = false) {
    const button = page.getByRole('button', { name: format === 'json' ? 'Export backup' : 'Export selected Markdown', exact: true });
    if (keyboard) { await button.focus(); await page.keyboard.press('Enter'); } else await button.click();
  }
  async function exportFile(format, keyboard = false) {
    const start = downloads.length;
    await clickExport(format, keyboard);
    await Promise.race([page.waitForEvent('download', { timeout: 2500 }).catch(() => null), sleep(800)]);
    return collect(start);
  }
  async function roundtrip(file, caseId) {
    const backup = resolve(temporary, `${caseId}.json`), library = resolve(temporary, `${caseId}-library.json`);
    await writeFile(backup, file.text);
    const run = args => spawnSync(process.execPath, [cli, ...args], { env: { ...process.env, PROMPTDECK_LIBRARY: library }, encoding: 'utf8' });
    const imported = run(['import', backup, '--mode', 'replace']);
    const exported = run(['export', '-']);
    let actual;
    try { actual = JSON.parse(exported.stdout).data; } catch { actual = null; }
    return { ok: imported.status === 0 && exported.status === 0 && isDeepStrictEqual(actual, JSON.parse(file.text).data),
      importStatus: imported.status, importStderr: imported.stderr, exportStatus: exported.status, actual };
  }
  for (const scenario of scenarios) {
    await page.setViewportSize({ width: scenario.kind === 'keyboard' ? 390 : 1280, height: 900 });
    await send({ type: 'PROMPTS_REPLACE_ALL', prompts: [fixture('saved-a'), fixture('saved-b')] });
    await send({ type: 'SETTINGS_SAVE', settings });
    await page.reload(); await title().waitFor();
    await page.getByRole('button', { name: 'Saved saved-a /saved-a', exact: true }).click();
    await sleep(250); // Let fixture storage invalidation settle before arming export-only faults.
    const checks = {}, detail = { id: scenario.id, injectedTransport: ['error', 'race'].includes(scenario.kind) };
    if (scenario.kind === 'keyboard') {
      const disclosure = page.getByRole('button', { name: 'Workspace & backups', exact: true });
      await disclosure.focus(); await page.keyboard.press('Enter');
      checks.disclosureExpanded = await disclosure.getAttribute('aria-expanded') === 'true';
    }
    if (scenario.id === 'draft-label-default' || scenario.id === 'draft-delete') {
      await title().fill('Unsaved title');
      await page.getByLabel('v1 label', { exact: true }).fill('Unsaved v1 label');
      await page.getByRole('button', { name: 'Set v1 as default version', exact: true }).click();
      await page.waitForFunction(expected => document.querySelector('[aria-label="Prompt content"]')?.value === expected, fixture('saved-a').versions[0].content);
      if (scenario.id === 'draft-delete') {
        page.once('dialog', dialog => dialog.accept());
        await page.getByRole('button', { name: 'Delete v2', exact: true }).click();
      }
    }
    if (scenario.id === 'acknowledged-save') {
      await body().fill('Acknowledged saved body Ω\nlast line\n');
      await page.getByRole('button', { name: 'Save', exact: true }).click();
      for (let attempt = 0; attempt < 100; attempt++) {
        if ((await state()).prompts.find(prompt => prompt.id === 'saved-a')?.versions.some(version => version.content === 'Acknowledged saved body Ω\nlast line\n')) break;
        if (attempt === 99) throw new Error('Save did not acknowledge persisted body');
        await sleep(30);
      }
    }
    if (scenario.id === 'external-save-with-local-draft') {
      await body().fill('Local draft must survive export');
      const prompts = (await state()).prompts;
      prompts[0].versions[1].content = 'Externally committed saved v2';
      prompts[0].body = 'Externally committed saved v2';
      await send({ type: 'PROMPTS_REPLACE_ALL', prompts });
      await send({ type: 'SETTINGS_SAVE', settings: { ...settings, trigger: settings.trigger === '/' ? ';' : '/' } });
      await sleep(250);
    }
    if (scenario.kind === 'orphan') {
      await body().fill('Orphan local draft');
      await send({ type: 'PROMPTS_DELETE', id: 'saved-a' });
      await page.getByText(/Your draft is still in this tab/).waitFor();
      checks.markdownHidden = await page.getByRole('button', { name: 'Export selected Markdown', exact: true }).count() === 0;
    }
    const before = await snapshot();
    detail.before = before;
    if (scenario.kind === 'error' || scenario.kind === 'race') {
      const format = scenario.format ?? 'markdown', start = downloads.length;
      await page.evaluate(({ mode, type }) => Object.assign(window.exportProbe, { mode, type, seen: 0, release: null }), {
        mode: scenario.kind === 'error' ? 'error' : 'delay', type: scenario.message ?? 'PROMPTS_LIST'
      });
      await clickExport(format);
      await sleep(80);
      const seen = await page.evaluate(() => window.exportProbe.seen);
      checks.authoritativeReadObserved = seen === 1;
      if (scenario.kind === 'race') {
        if (scenario.id.includes('selection-change')) await page.getByRole('button', { name: 'Saved saved-b /saved-b', exact: true }).click();
        else await send({ type: 'PROMPTS_DELETE', id: 'saved-a' });
        await page.evaluate(() => window.exportProbe.release?.());
      }
      await sleep(500);
      detail.downloads = await collect(start);
      if (scenario.id.includes('selection-change')) checks.clickedRecordOnly = detail.downloads.length === 1 && detail.downloads[0].text === markdown(fixture('saved-a'));
      else {
        checks.noDownload = detail.downloads.length === 0;
        detail.visibleText = await page.locator('body').innerText();
        checks.actionableError = /retry|try again|could not|failed|no longer|not found|deleted/i.test(detail.visibleText);
        if (scenario.kind === 'error') {
          detail.afterError = await snapshot();
          checks.errorRetainsEditor = isDeepStrictEqual(before, detail.afterError);
          await page.evaluate(() => { window.exportProbe.mode = null; });
          detail.retry = await exportFile(format);
          const saved = await state();
          checks.retrySucceeds = detail.retry.length === 1 && (format === 'json'
            ? isDeepStrictEqual(JSON.parse(detail.retry[0].text).data, saved)
            : detail.retry[0].text === markdown(saved.prompts.find(prompt => prompt.id === 'saved-a')));
        }
      }
    } else {
      const saved = await state();
      detail.saved = saved;
      detail.json = await exportFile('json', scenario.kind === 'keyboard');
      checks.oneJsonDownload = detail.json.length === 1;
      if (detail.json.length === 1) {
        const parsed = JSON.parse(detail.json[0].text);
        checks.exactSavedData = isDeepStrictEqual(parsed.data, saved);
        checks.envelopeFilename = parsed.kind === 'promptdeck.backup' && typeof parsed.schemaVersion === 'number' && /^promptdeck-backup-.*\.json$/.test(detail.json[0].filename);
        detail.cliRoundtrip = await roundtrip(detail.json[0], scenario.id);
        checks.cliExactRoundtrip = detail.cliRoundtrip.ok;
      }
      if (scenario.kind === 'pair') {
        detail.markdown = await exportFile('markdown');
        checks.exactSavedMarkdown = detail.markdown.length === 1 && detail.markdown[0].filename === 'saved-a.md' && detail.markdown[0].text === markdown(saved.prompts.find(prompt => prompt.id === 'saved-a'));
      }
      detail.after = await snapshot();
      checks.editorUnchanged = isDeepStrictEqual(before, detail.after);
      checks.savedUnchanged = isDeepStrictEqual(saved, await state());
    }
    results.push({ ...detail, checks, pass: Object.values(checks).every(Boolean) });
    await writeFile(output, JSON.stringify({ revision, incomplete: true, results }, null, 2) + '\n');
  }
  const result = { revision, evidenceType: 'synthetic-actual-browser-download-and-packaged-cli',
    browser: context.browser()?.version(), transportControl, cliSha256: hash(await readFile(cli)), manifestSha256: hash(await readFile(resolve(extension, 'manifest.json'))),
    scenarioSha256: hash(scenariosRaw), runnerSha256: hash(await readFile(fileURLToPath(import.meta.url))),
    results, passed: results.filter(result => result.pass).length, total: results.length };
  await writeFile(output, JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify({ passed: result.passed, total: result.total, checks: results.map(({ id, checks }) => ({ id, checks })) }, null, 2));
} finally {
  await context?.close();
  await rm(temporary, { recursive: true, force: true });
}
