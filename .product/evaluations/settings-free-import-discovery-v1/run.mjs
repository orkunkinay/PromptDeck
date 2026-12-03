import fs from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { isDeepStrictEqual as equal } from 'node:util';
import { chromium } from 'playwright-core';
import { assessArm, summarizeArms } from './gates.mjs';
import { installObservers, guardPreflight, settle, send } from '../dirty-saved-new-discovery-v1/helpers.mjs';

const [source, revision, optionsHash, executableHash, output] = process.argv.slice(2);
if (!output || !/^[a-f0-9]{40}$/.test(revision) || !/^[a-f0-9]{64}$/.test(optionsHash) || !/^[a-f0-9]{64}$/.test(executableHash)) {
  throw new Error('EXACT_SOURCE REVISION OPTIONS_SHA EXECUTABLE_SHA NEW_JSON required');
}
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const fixtureBytes = await fs.readFile(new URL('./fixture.json', import.meta.url));
const fixture = JSON.parse(fixtureBytes);
if (Object.hasOwn(fixture.backup.data, 'settings')) throw new Error('Backup must omit data.settings entirely');
const dist = path.resolve(source, 'dist');
const html = await fs.readFile(path.join(dist, 'src/options/index.html'), 'utf8');
const asset = html.match(/src="([^"]+\.js)"/)[1].replace(/^\//, '');
if (sha(await fs.readFile(path.join(dist, asset))) !== optionsHash) throw new Error('Exact options hash mismatch');
const sourceBytes = execFileSync('git', ['show', `${revision}:src/options/main.tsx`]);
if (!sourceBytes.equals(await fs.readFile(path.join(source, 'src/options/main.tsx')))) throw new Error('Actual Git source differs from archive');
const executableDigest = createHash('sha256');
for await (const chunk of createReadStream(chromium.executablePath())) executableDigest.update(chunk);
if (executableDigest.digest('hex') !== executableHash) throw new Error('Exact executable mismatch');
const reservation = await fs.open(output, 'wx', 0o600);
await reservation.close();
const report = { kind: 'synthetic-actual-mv3-settings-free-import-discovery', revision,
  optionsSha256: optionsHash, executableSha256: executableHash, fixtureSha256: sha(fixtureBytes),
  mainSourceSha256: sha(sourceBytes), runnerSha256: sha(await fs.readFile(new URL(import.meta.url))),
  helperSha256: sha(await fs.readFile(new URL('../dirty-saved-new-discovery-v1/helpers.mjs', import.meta.url))),
  arms: [] };
const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'pd-no-settings-import-'));
const safetyKey = 'promptdeck:last-pre-import-backup';
const canonical = records => [...records].sort((a, b) => a.id.localeCompare(b.id));
let context, manager, external, current, deadlineHit = false;
const deadline = Date.now() + 90_000;
const watchdog = setTimeout(() => { deadlineHit = true; void context?.close().catch(() => {}); }, 90_000);
async function save() {
  const bytes = Buffer.from(JSON.stringify(report, null, 2) + '\n');
  if (bytes.length > 4 * 1024 * 1024) throw new Error('Raw4MiB limit exceeded');
  await fs.writeFile(output, bytes);
}
async function closeOwned() {
  if (!context) return;
  const owned = context;
  let timer;
  try {
    await Promise.race([owned.close(), new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Owned close exceeded5s')), 5000); })]);
    if (owned.pages().length) throw new Error('Owned pages remain after close');
    context = undefined;
  } finally { clearTimeout(timer); }
}
async function snapshot(label) {
  const prompts = await send(external, { type: 'PROMPTS_LIST' });
  const settings = await send(external, { type: 'SETTINGS_GET' });
  const storage = await external.evaluate(async key => {
    const stored = await chrome.storage.local.get([key, 'promptdeck.settings']);
    const rawPrompts = await new Promise((resolve, reject) => {
      const request = indexedDB.open('PromptDeckDB');
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const database = request.result;
        const transaction = database.transaction('prompts', 'readonly');
        const read = transaction.objectStore('prompts').getAll();
        read.onerror = () => { database.close(); reject(read.error); };
        transaction.oncomplete = () => { database.close(); resolve(read.result); };
        transaction.onabort = () => { database.close(); reject(transaction.error); };
      };
    });
    return { stored, rawPrompts, recovery: stored[key] ? JSON.parse(stored[key]) : null };
  }, safetyKey);
  const ui = await manager.evaluate(() => {
    const dialog = document.querySelector('dialog[open]');
    const settingsTerm = [...(dialog?.querySelectorAll('dt') || [])].find(e => e.textContent.trim() === 'Settings');
    const impact = [...(dialog?.querySelectorAll('div') || [])].find(e => e.textContent.trim() === 'settings changes');
    return {
      dialogOpen: Boolean(dialog), dialogText: dialog?.innerText || '', bodyText: document.body.innerText,
      settingsIncludedText: settingsTerm?.nextElementSibling?.textContent.trim(),
      settingsChangeCount: impact?.previousElementSibling?.textContent.trim(),
      selectedModeTitles: [...(dialog?.querySelectorAll('button') || [])].filter(button => button.classList.contains('ring-4') || button.getAttribute('aria-pressed') === 'true').map(button => button.querySelector('strong')?.textContent.trim()).filter(Boolean),
      specific: structuredClone(window.importSpecific),
      trigger: document.querySelector('[aria-label="PromptDeck trigger"]')?.value,
      receipts: structuredClone(window.observerReceipts), gestures: structuredClone(window.observerGestures),
      guard: { intact: window.observerGuard.intact(), calls: [...window.observerGuard.calls] }
    };
  });
  const peer = await external.evaluate(() => ({ specific: structuredClone(window.importSpecific), receipts: structuredClone(window.observerReceipts),
    gestures: structuredClone(window.observerGestures), guard: { intact: window.observerGuard.intact(), calls: [...window.observerGuard.calls] } }));
  return { label, prompts, settings, storage, ui, peer };
}
try {
  for (const arm of fixture.arms) {
    if (deadlineHit) throw new Error('Overall90s bound reached');
    current = { ...arm, phase: 'setup', states: [], dialogs: [], errors: [], blockedRequests: [] };
    report.active = current;
    const profile = path.join(temporary, arm.id);
    context = await chromium.launchPersistentContext(profile, { headless: true, executablePath: chromium.executablePath(),
      timeout: Math.max(1, Math.min(15000, deadline - Date.now())), permissions: [], viewport: { width: 1280, height: 900 },
      args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`] });
    const armReceipt = current;
    context.on('close', () => { armReceipt.closeEvent = true; });
    if (deadlineHit || Date.now() >= deadline) { await closeOwned(); throw new Error('Overall deadline reached during owned context launch'); }
    await installObservers(context);
    await context.addInitScript(() => {
      window.importSpecific = [];
      for (const type of ['click', 'input', 'change', 'keydown']) document.addEventListener(type, event => {
        const target = event.target;
        const button = target.closest?.('dialog[open] button');
        const title = button?.querySelector('strong')?.textContent.trim();
        let control;
        if (type === 'click' && ['Merge and update', 'Merge safely'].includes(title)) control = 'mode';
        else if (type === 'click' && button?.textContent.trim() === 'Apply import') control = 'apply';
        else if (target.getAttribute?.('aria-label') === 'PromptDeck trigger') control = 'trigger';
        else if (target.tagName === 'SELECT' && [...target.options].some(o => o.value === 'dark') && [...target.options].some(o => o.value === 'system')) control = 'theme';
        if (control) window.importSpecific.push({ control, title, type, trusted: event.isTrusted, value: target.value, key: event.key });
      }, true);
    });
    const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker', { timeout: 10000 });
    const origin = 'chrome-extension://' + new URL(worker.url()).host;
    await context.route('**/*', route => {
      if (route.request().url().startsWith(origin + '/')) return route.continue();
      current.blockedRequests.push(route.request().url());
      return route.abort();
    });
    const createPage = async name => {
      const page = await context.newPage();
      page.setDefaultTimeout(5000);
      page.on('pageerror', error => current.errors.push({ page: name, error: String(error) }));
      page.on('dialog', async dialog => { current.dialogs.push({ page: name, phase: current.phase, type: dialog.type(), message: dialog.message() }); await dialog.dismiss(); });
      await page.goto(origin + '/src/options/index.html');
      await page.getByLabel('Prompt title', { exact: true }).waitFor();
      return page;
    };
    external = await createPage('peer');
    current.peerGuard = await guardPreflight(external);
    await send(external, { type: 'PROMPTS_REPLACE_ALL', prompts: fixture.beforePrompts });
    await send(external, { type: 'SETTINGS_SAVE', settings: fixture.beforeSettings });
    await external.reload();
    await external.waitForFunction(() => document.querySelector('[aria-label="PromptDeck trigger"]')?.value === '::');
    current.peerReloadGuard = await guardPreflight(external);
    manager = await createPage('importer');
    await manager.waitForFunction(() => document.querySelector('[aria-label="PromptDeck trigger"]')?.value === '::');
    current.importerGuard = await guardPreflight(manager);
    await manager.evaluate(() => { window.observerReceipts = []; window.observerGestures = []; window.importSpecific = []; });
    await external.evaluate(() => { window.observerReceipts = []; window.observerGestures = []; window.importSpecific = []; });
    const before = await snapshot('exact-before-preview');
    current.states.push(before);
    if (!equal(canonical(before.prompts), canonical(fixture.beforePrompts)) || !equal(before.settings, fixture.beforeSettings)) throw new Error('Actual persisted fixture mismatch; exact snapshot retained');
    current.phase = 'preview';
    current.previewStartReceipt = await manager.evaluate(() => window.observerReceipts.length);
    await manager.locator('input[type="file"]').setInputFiles({ name: 'synthetic-prompt-only.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(fixture.backup)) });
    await manager.locator('dialog[open]').waitFor();
    const choice = arm.mode === 'merge-update' ? 'Merge and update' : 'Merge safely';
    await manager.getByRole('button', { name: new RegExp(choice) }).click();
    await settle(manager);
    const preview = await snapshot('actual-preview-and-mode');
    current.states.push(preview);
    if (!preview.ui.dialogOpen || preview.ui.settingsIncludedText !== 'Not included' || preview.ui.settingsChangeCount !== '0') throw new Error('Actual settings-free preview differs; exact state retained');
    current.phase = 'peer-preferences';
    if (arm.externalEdit) {
      await external.getByLabel('PromptDeck trigger', { exact: true }).fill(fixture.externalChanges.trigger);
      await external.waitForFunction(() => window.observerReceipts.some(r => r.message.type === 'SETTINGS_SAVE' && r.reply?.ok));
      const count = await external.evaluate(() => window.observerReceipts.filter(r => r.message.type === 'SETTINGS_SAVE').length);
      const theme = external.locator('select').filter({ has: external.locator('option[value="dark"]') });
      current.themeBefore = await theme.evaluate(element => ({ value: element.value, options: [...element.options].map(option => option.value) }));
      if (current.themeBefore.value !== 'light' || !equal(current.themeBefore.options, ['system', 'light', 'dark'])) {
        throw new Error('Actual Theme starting value/order differs; no keyboard action sent');
      }
      await theme.press('ArrowDown');
      current.themeAfter = await theme.inputValue();
      if (current.themeAfter !== 'dark') throw new Error('Browser-local Theme key did not select Dark');
      await external.waitForFunction(n => window.observerReceipts.filter(r => r.message.type === 'SETTINGS_SAVE' && r.reply?.ok).length > n, count);
    }
    const beforeApply = await snapshot('real-peer-change-confirmed-before-Apply');
    current.states.push(beforeApply);
    const expectedPreferences = arm.externalEdit ? { ...fixture.beforeSettings, ...fixture.externalChanges } : fixture.beforeSettings;
    if (!equal(beforeApply.settings, expectedPreferences) || !equal(canonical(beforeApply.prompts), canonical(preview.prompts)) || !beforeApply.ui.dialogOpen) throw new Error('Pre-Apply preferences/prompt/preview ownership mismatch');
    current.phase = 'apply';
    current.receiptsBeforeApply = beforeApply.ui.receipts.length;
    await manager.getByRole('button', { name: 'Apply import', exact: true }).click();
    await manager.waitForFunction(() => !document.querySelector('dialog[open]') && document.body.innerText.includes('Import complete:'));
    await settle(manager);
    const after = await snapshot('completed-import-and-real-store');
    current.states.push(after);
    const recent = after.ui.receipts.slice(current.receiptsBeforeApply);
    const incoming = after.prompts.find(p => p.id === fixture.backup.data.prompts[0].id);
    const expectedIncoming = fixture.backup.data.prompts[0];
    current.observation = {
      exactIncomingRecord: equal(incoming, expectedIncoming),
      existingRecordsExact: fixture.beforePrompts.every(p => equal(after.prompts.find(q => q.id === p.id), p)),
      actualCount: after.prompts.length,
      settingsAfter: after.settings,
      newerPreferencesPreserved: equal(after.settings, expectedPreferences),
      previewPreferencesReplayed: equal(after.settings, fixture.beforeSettings),
      actualApplyMutations: recent.filter(r => ['PROMPTS_REPLACE_ALL', 'SETTINGS_SAVE'].includes(r.message.type)),
      recoveryPromptsExact: equal(canonical(after.storage.recovery?.data.prompts || []), canonical(beforeApply.prompts)),
      recoverySettingsExact: equal(after.storage.recovery?.data.settings, beforeApply.settings),
      trustedApplyAndChoiceClicks: after.ui.gestures.filter(g => g.type === 'click' && g.trusted).length,
      ownGuards: after.ui.guard.intact && after.peer.guard.intact && after.ui.guard.calls.length === 0 && after.peer.guard.calls.length === 0
    };
    current.assessment = assessArm(current, fixture);
    await closeOwned();
    current.closeCompleted = true;
    await fs.rm(profile, { recursive: true, force: true });
    current.profileRemoved = true;
    report.arms.push(current);
    report.active = undefined;
    current = undefined;
    manager = undefined;
    external = undefined;
    await save();
  }
} catch (error) {
  report.observerFailure = String(error.stack || error);
  if (manager && external && current) try { current.states.push(await snapshot('actual-fault-state')); } catch (fault) { current.snapshotFailure = String(fault); }
} finally {
  try { await closeOwned(); report.closeCompleted = true; } catch (error) { report.closeFailure = String(error); }
  clearTimeout(watchdog);
  await fs.rm(temporary, { recursive: true, force: true });
  report.summary = summarizeArms(report.arms, fixture);
  report.cleanup = { closeCompleted: report.closeCompleted === true, profilesRemoved: true, deadlineHit };
  try { await save(); } catch (error) { console.error(JSON.stringify({ outputFailure: String(error), cleanup: report.cleanup })); }
}
console.log(JSON.stringify({ observerFailure: report.observerFailure, arms: report.arms.map(a => ({ id: a.id, assessment: a.assessment, observation: a.observation })), summary: report.summary, cleanup: report.cleanup }));
