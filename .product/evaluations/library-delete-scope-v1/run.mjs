import { chromium } from 'playwright-core';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';

const [distArg, revision, output] = process.argv.slice(2);
if (!output) throw Error('Usage: run.mjs DIST FULL_REVISION OUTPUT');
const dist = resolve(distArg), here = dirname(fileURLToPath(import.meta.url));
const runnerBytes = await readFile(fileURLToPath(import.meta.url)), scenarioBytes = await readFile(resolve(here, 'scenarios.json'));
const scenarios = JSON.parse(scenarioBytes), results = [];
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const temporary = await mkdtemp(resolve(tmpdir(), 'pd-library-delete-scope-'));
const key = 'promptdeck:last-pre-import-backup', newLabel = 'Delete all library prompts', oldLabel = 'Delete all data';
const cleanQuestion = 'Delete every prompt and version in the current library?';
const dirtyQuestion = 'Delete every prompt and version in the current library and discard this tab’s draft?';
const pause = milliseconds => new Promise(done => setTimeout(done, milliseconds));
let context;
try {
  context = await chromium.launchPersistentContext(temporary, { headless: true, executablePath: chromium.executablePath(), acceptDownloads: true,
    viewport: { width: 1280, height: 900 }, args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`] });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
  const page = await context.newPage(); page.setDefaultTimeout(5000);
  const url = `chrome-extension://${new URL(worker.url()).host}/src/options/index.html`;
  await page.goto(url); await page.getByLabel('Prompt title', { exact: true }).waitFor();
  const send = async message => {
    const response = await page.evaluate(message => chrome.runtime.sendMessage(message), message);
    if (!response.ok) throw Error(JSON.stringify(response));
    return response.data;
  };
  const button = (parent, name) => parent.getByRole('button', { name, exact: true });
  const state = async () => ({ prompts: await send({ type: 'PROMPTS_LIST' }), settings: await send({ type: 'SETTINGS_GET' }),
    snapshotRaw: await page.evaluate(async key => (await chrome.storage.local.get(key))[key] ?? null, key),
    meta: await page.evaluate(() => new Promise((done, reject) => {
      const request = indexedDB.open('PromptDeckDB'); request.onerror = () => reject(request.error);
      request.onsuccess = () => { const db = request.result, transaction = db.transaction('meta', 'readonly'), get = transaction.objectStore('meta').getAll();
        get.onsuccess = () => done(get.result); get.onerror = () => reject(get.error); transaction.oncomplete = () => db.close(); };
    })) });
  const seed = (await state()).prompts[0], initialSettings = await send({ type: 'SETTINGS_GET' });
  const timestamp = '2026-01-01T00:00:00.000Z';
  const fixture = (id, count) => {
    const versions = Array.from({ length: count }, (_, index) => ({ ...seed.versions[0], id: 'v' + (index + 1), promptId: id,
      label: 'Saved version ' + (index + 1), content: `${id} saved ${index + 1} {{subject}} Ω\n`, changelog: 'History ' + index,
      isDefault: index === count - 1, createdAt: timestamp }));
    return { ...seed, id, title: 'Synthetic ' + id, command: '/' + id, aliases: [], tags: ['synthetic'], description: 'Deletion scope fixture',
      versions, defaultVersionId: versions.at(-1).id, body: versions.at(-1).content, variables: { subject: { name: 'subject', required: true, inputKind: 'textarea', defaultValue: id } },
      variants: [{ id: id + '-variant', promptId: id, name: 'Short', suffix: 'short', content: 'Variant ' + id, createdAt: timestamp, updatedAt: timestamp }],
      createdAt: timestamp, updatedAt: timestamp, useCount: 0, usageCount: 0, hostUseStats: {} };
  };
  const a = fixture('older-recovery-a', 2), b = fixture('current-library-b', 2), c = fixture('current-library-c', 3);
  const settingsA = { ...initialSettings, theme: 'dark', trigger: ';;', rememberVariableValues: false };
  const settingsB = { ...initialSettings, theme: 'light', trigger: '!!', rememberVariableValues: false,
    disabledHosts: ['disabled.synthetic.invalid'], favoritePromptIdsByHost: { 'favorite.synthetic.invalid': [b.id] } };
  const backupB = JSON.stringify({ kind: 'promptdeck.backup', schemaVersion: 1, appVersion: '0.1.0', exportedAt: timestamp, data: { prompts: [b, c], settings: settingsB } });
  const editor = async () => {
    if (!await page.getByLabel('Prompt title', { exact: true }).count()) return null;
    const minor = page.getByLabel('Minor edit without version', { exact: true });
    return { title: await page.getByLabel('Prompt title', { exact: true }).inputValue(), body: await page.getByLabel('Prompt content', { exact: true }).inputValue(),
      command: await page.getByLabel('Command', { exact: true }).inputValue(),
      defaults: await page.locator('input[aria-label^="Default value for"]').evaluateAll(inputs => inputs.map(input => [input.getAttribute('aria-label'), input.value])),
      variants: await page.getByLabel('Variant name', { exact: true }).evaluateAll(inputs => inputs.map(input => input.value)),
      note: await page.getByLabel('Changelog', { exact: true }).inputValue(), minor: await minor.count() ? await minor.isChecked() : null };
  };
  async function reset(copy) {
    await page.setViewportSize({ width: 1280, height: 900 });
    await send({ type: 'PROMPTS_REPLACE_ALL', prompts: [a] }); await send({ type: 'SETTINGS_SAVE', settings: settingsA });
    await page.evaluate(key => chrome.storage.local.remove(key), key); await page.reload(); await page.getByLabel('Prompt title', { exact: true }).waitFor();
    if (copy) {
      await page.locator('input[type="file"]').setInputFiles({ name: 'synthetic-current-library.json', mimeType: 'application/json', buffer: Buffer.from(backupB) });
      const dialog = page.getByRole('dialog'); await dialog.getByRole('button', { name: /Replace all local data/ }).click();
      await dialog.getByPlaceholder('REPLACE').fill('REPLACE'); await button(dialog, 'Apply import').click();
      await page.getByText(/Import complete/).first().waitFor();
    } else { await send({ type: 'PROMPTS_REPLACE_ALL', prompts: [b, c] }); await send({ type: 'SETTINGS_SAVE', settings: settingsB }); await page.reload(); }
    await page.getByLabel('Prompt title', { exact: true }).waitFor(); await pause(250);
    await button(page, b.title + ' ' + b.command).click(); await pause(100);
  }
  async function dirty(staged) {
    if (staged) { await button(page, 'New prompt').click(); await pause(150); }
    await page.getByLabel('Prompt title', { exact: true }).fill('Unsaved deletion-scope title');
    await page.getByLabel('Prompt content', { exact: true }).fill('Unsaved deletion-scope {{subject}} Ω\n');
    await page.getByLabel('Default value for subject', { exact: true }).fill('Unsaved default');
    if (!await page.getByLabel('Variant name', { exact: true }).count()) await button(page, 'Add variant').click();
    await page.getByLabel('Variant name', { exact: true }).fill('Unsaved variant'); await page.getByLabel('Changelog', { exact: true }).fill('Unsaved note');
    if (!staged) await page.getByLabel('Minor edit without version', { exact: true }).check();
  }
  async function activate(choice, keyboard) {
    const expected = button(page, newLabel), legacy = button(page, oldLabel);
    const target = await expected.count() ? expected : legacy;
    const actualLabel = await target.innerText(); let confirmation;
    page.once('dialog', async dialog => { confirmation = { type: dialog.type(), text: dialog.message() }; if (choice === 'cancel') await dialog.dismiss(); else await dialog.accept(); });
    if (keyboard) { await target.focus(); await page.keyboard.press('Enter'); } else await target.click();
    await pause(250); return { actualLabel, confirmation };
  }
  async function downloadCopy() {
    const pending = page.waitForEvent('download'); await button(page, 'Download pre-import backup').click();
    const download = await pending, bytes = await readFile(await download.path());
    return { filename: download.suggestedFilename(), text: bytes.toString('utf8'), base64: bytes.toString('base64'), sha256: hash(bytes) };
  }
  for (const scenario of scenarios) {
    await reset(scenario.copy); const checks = {}, detail = { id: scenario.id };
    const isDirty = ['saved-dirty', 'staged-dirty'].includes(scenario.kind);
    if (isDirty) await dirty(scenario.kind === 'staged-dirty');
    if (scenario.kind === 'keyboard') {
      await page.setViewportSize({ width: 390, height: 900 }); const disclosure = button(page, 'Workspace & backups'); await disclosure.focus(); await page.keyboard.press('Enter');
      detail.disclosureExpanded = await disclosure.getAttribute('aria-expanded') === 'true';
    }
    detail.before = await state(); detail.editorBefore = await editor();
    const question = isDirty ? dirtyQuestion : cleanQuestion;
    if (scenario.kind === 'cancel' || scenario.kind === 'keyboard' || isDirty) {
      detail.cancel = await activate('cancel', scenario.kind === 'keyboard'); detail.afterCancel = await state(); detail.editorAfterCancel = await editor();
      checks.cancelTruthfulLabel = detail.cancel.actualLabel === newLabel;
      checks.cancelTruthfulConfirmation = detail.cancel.confirmation?.type === 'confirm' && detail.cancel.confirmation.text === question;
      checks.cancelNoMutation = isDeepStrictEqual(detail.before, detail.afterCancel) && isDeepStrictEqual(detail.editorBefore, detail.editorAfterCancel);
      if (scenario.kind === 'keyboard') checks.keyboardDisclosure = detail.disclosureExpanded;
    }
    if (scenario.kind === 'confirm' || isDirty) {
      detail.confirm = await activate('confirm', false); detail.afterDelete = await state(); detail.editorAfterDelete = await editor();
      checks.confirmTruthfulLabel = detail.confirm.actualLabel === newLabel;
      checks.confirmTruthfulConfirmation = detail.confirm.confirmation?.type === 'confirm' && detail.confirm.confirmation.text === question;
      checks.allLibraryPromptsVersionsRemoved = detail.before.prompts.length === 2 && detail.before.prompts.reduce((sum, prompt) => sum + prompt.versions.length, 0) === 5 && detail.afterDelete.prompts.length === 0;
      if (isDirty) checks.disclosedDraftActuallyDiscarded = detail.editorBefore !== null && detail.editorAfterDelete === null;
      await page.reload(); await button(page, 'New prompt').first().waitFor(); await pause(150); detail.afterReload = await state();
      checks.remainsEmptyNoReseed = detail.afterReload.prompts.length === 0;
      checks.settingsRetainedIndependently = isDeepStrictEqual(detail.before.settings, detail.afterDelete.settings) && isDeepStrictEqual(detail.before.settings, detail.afterReload.settings);
      checks.seedMetadataRetainedIndependently = isDeepStrictEqual(detail.before.meta, detail.afterDelete.meta) && isDeepStrictEqual(detail.before.meta, detail.afterReload.meta) && detail.afterReload.meta.some(item => item.key === 'seeded' && item.value === true);
      checks.preImportSlotRetainedIndependently = detail.before.snapshotRaw === detail.afterDelete.snapshotRaw && detail.before.snapshotRaw === detail.afterReload.snapshotRaw;
      if (scenario.copy) { detail.copyDownload = await downloadCopy(); checks.retainedCopyDownloadsExactBytes = detail.copyDownload.base64 === Buffer.from(detail.before.snapshotRaw).toString('base64') && JSON.parse(detail.copyDownload.text).data.prompts[0].id === a.id; }
      else checks.noCopyFabricated = detail.afterReload.snapshotRaw === null;
    }
    results.push({ ...detail, checks, pass: Object.values(checks).every(Boolean) });
    await writeFile(output, JSON.stringify({ revision, incomplete: true, results }, null, 2) + '\n');
  }
  const artifactPaths = ['manifest.json', 'background/index.js', 'content/index.js', ...(await readdir(resolve(dist, 'assets'))).filter(name => /^options-.*\.js$/.test(name)).map(name => 'assets/' + name)];
  const artifacts = await Promise.all(artifactPaths.map(async path => ({ path, sha256: hash(await readFile(resolve(dist, path))) })));
  const report = { revision, evidenceType: 'synthetic-actual-library-delete-scope', browser: context.browser()?.version(), node: process.version,
    runnerSha256: hash(runnerBytes), scenarioSha256: hash(scenarioBytes), artifacts, passed: results.filter(result => result.pass).length, total: results.length, results };
  await writeFile(output, JSON.stringify(report, null, 2) + '\n'); console.log(JSON.stringify({ passed: report.passed, total: report.total, checks: results.map(({ id, checks }) => ({ id, checks })) }, null, 2));
} finally { await context?.close(); await rm(temporary, { recursive: true, force: true }); }
