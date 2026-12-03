import fs from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { isDeepStrictEqual as equal } from 'node:util';
import { chromium } from 'playwright-core';
import { navigationFixtures } from '../../manager-fixture-preflight-v1/fixtures.mjs';
import { installObservers, guardPreflight, settle, send, selectCommand, snapshot as baseSnapshot } from '../../dirty-saved-new-discovery-v1/helpers.mjs';

const [source, revision, optionsHash, executableHash, output] = process.argv.slice(2);
if (!output || !/^[a-f0-9]{40}$/.test(revision) || !/^[a-f0-9]{64}$/.test(optionsHash) || !/^[a-f0-9]{64}$/.test(executableHash)) {
  throw new Error('SOURCE REVISION OPTIONS_SHA EXECUTABLE_SHA NEW_JSON required');
}
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const dist = path.resolve(source, 'dist');
const html = await fs.readFile(path.join(dist, 'src/options/index.html'), 'utf8');
const optionsPath = html.match(/src="([^"]+\.js)"/)[1].replace(/^\//, '');
if (sha(await fs.readFile(path.join(dist, optionsPath))) !== optionsHash) throw new Error('Released options mismatch');
const executable = createHash('sha256');
for await (const chunk of createReadStream(chromium.executablePath())) executable.update(chunk);
if (executable.digest('hex') !== executableHash) throw new Error('Released executable mismatch');
const committedSource = execFileSync('git', ['show', `${revision}:src/options/main.tsx`]);
if (!committedSource.equals(await fs.readFile(path.join(source, 'src/options/main.tsx')))) throw new Error('Archive main source differs from actual Git object');
const scenarioURL = new URL('./scenarios.json', import.meta.url);
const generatorURL = new URL('../../manager-fixture-preflight-v1/fixtures.mjs', import.meta.url);
const specBytes = await fs.readFile(scenarioURL);
const spec = JSON.parse(specBytes);
const generatorBytes = await fs.readFile(generatorURL);
const fixtures = navigationFixtures(spec);
const reservation = await fs.open(output, 'wx', 0o600);
await reservation.close();
const report = {
  kind: 'synthetic-headless-actual-mv3-New-protection-fixed', revision,
  optionsSha256: optionsHash, executableSha256: executableHash,
  mainSourceSha256: sha(committedSource), fixtureGeneratorSha256: sha(generatorBytes),
  fixtureSha256: sha(Buffer.from(JSON.stringify(fixtures))), scenarioSha256: sha(specBytes),
  runnerSha256: sha(await fs.readFile(new URL(import.meta.url))),
  helperSha256: sha(await fs.readFile(new URL('../../dirty-saved-new-discovery-v1/helpers.mjs', import.meta.url))), cases: []
};
const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'pd-dirty-new-'));
let context, page, current, deadlineHit = false;
const timer = setTimeout(() => { deadlineHit = true; void context?.close().catch(() => {}); }, 90_000);
async function save() {
  const bytes = Buffer.from(JSON.stringify(report, null, 2) + '\n');
  if (bytes.length > 4 * 1024 * 1024) throw new Error('Raw output exceeds4MiB cap');
  await fs.writeFile(output, bytes);
}
async function closeOwned() {
  if (!context) return;
  const owned = context;
  let closeTimer;
  try {
    await Promise.race([owned.close(), new Promise((_, reject) => { closeTimer = setTimeout(() => reject(new Error('Owned close exceeded5s')), 5000); })]);
    if (owned.pages().length) throw new Error('Owned pages remain');
    context = undefined;
  } finally { clearTimeout(closeTimer); }
}
async function snapshot(page, label) {
  const state = await baseSnapshot(page, label);
  state.extra = await page.evaluate(() => ({
    query: document.querySelector('[aria-label="Search prompts"]')?.value,
    rail: [...document.querySelectorAll('[aria-label$=" label"]')].map(e => ({name: e.getAttribute('aria-label'), value: e.value})),
    defaultVersion: [...document.querySelectorAll('[aria-label="Saved prompt versions"] [role="listitem"]')]
      .filter(e => e.textContent.includes('default')).map(e => e.querySelector('strong')?.textContent),
    focusedNew: document.activeElement?.getAttribute('aria-label') === 'New prompt'
  }));
  return state;
}

async function armReadBoundary(page, kind) {
  await page.evaluate(kind => {
    window.newBoundary = null;
    window.captureNewFirst = true;
    const native = chrome.runtime.sendMessage.bind(chrome.runtime);
    chrome.runtime.sendMessage = (message, ...args) => {
      if (message.type !== 'PROMPTS_LIST' || !window.captureNewFirst || window.newBoundary) return native(message, ...args);
      const entry = { requested: true, delivered: false };
      window.newBoundary = entry;
      const receive = (response, deliver) => {
        entry.actualReply = structuredClone(response);
        const finish = () => {
          const delivered = kind === 'failed-read' ? {ok: false, error: 'Could not read saved prompts.'} : response;
          entry.delivered = true;
          entry.deliveredReply = structuredClone(delivered);
          deliver(delivered);
        };
        if (kind === 'held-input' || kind === 'held-focus') window.releaseNewBoundary = finish;
        else finish();
      };
      if (typeof args.at(-1) === 'function') {
        const callback = args.pop();
        return native(message, ...args, response => receive(response, callback));
      }
      return new Promise((resolve, reject) => native(message, ...args).then(response => receive(response, resolve), reject));
    };
  }, kind);
}

try {
  for (const kind of spec.cases) {
    if (deadlineHit) throw new Error('Overall90s cap reached');
    current = { kind, phase: 'setup', states: [], dialogs: [], errors: [], blockedRequests: [] };
    report.active = current;
    const profile = path.join(temporary, kind);
    context = await chromium.launchPersistentContext(profile, {
      headless: true, executablePath: chromium.executablePath(), timeout: 15000,
      permissions: [], viewport: { width: 1280, height: 900 },
      args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`]
    });
    const receipt = current;
    context.on('close', () => { receipt.closeEvent = true; });
    await installObservers(context);
    const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker', { timeout: 10000 });
    const origin = 'chrome-extension://' + new URL(worker.url()).host;
    await context.route('**/*', route => {
      if (route.request().url().startsWith(origin + '/')) return route.continue();
      current.blockedRequests.push(route.request().url());
      return route.abort();
    });
    page = await context.newPage();
    page.setDefaultTimeout(5000);
    page.on('pageerror', error => current.errors.push(String(error)));
    page.on('dialog', async dialog => {
      current.dialogs.push({ phase: current.phase, type: dialog.type(), message: dialog.message(), policy: kind === 'cancel' ? 'dismiss' : 'accept' });
      if (kind === 'cancel') await dialog.dismiss();
      else await dialog.accept();
    });
    await page.goto(origin + '/src/options/index.html');
    await page.getByLabel('Prompt title', { exact: true }).waitFor();
    current.guardInitial = await guardPreflight(page);
    await send(page, { type: 'PROMPTS_REPLACE_ALL', prompts: fixtures });
    await page.reload();
    await page.getByLabel('Prompt title', { exact: true }).waitFor();
    current.guardReload = await guardPreflight(page);
    await selectCommand(page, spec.fixture.a.command);
    await page.waitForFunction(command => document.querySelector('[aria-label="Command"]')?.value === command, spec.fixture.a.command.slice(1));
    await settle(page);
    const before = await snapshot(page, 'exact-persisted-editor-preflight');
    current.states.push(before);
    const a = before.saved.find(p => p.id === spec.fixture.a.id), b = before.saved.find(p => p.id === spec.fixture.b.id);
    current.fixtureVerified = before.saved.length === 2 && a?.title === spec.fixture.a.title && b?.title === spec.fixture.b.title &&
      a.body === spec.fixture.a.content && b.body === spec.fixture.b.content && equal(a.aliases, spec.fixture.a.aliases) &&
      equal(b.aliases, spec.fixture.b.aliases) && equal(before.ui.selectedCommands, [spec.fixture.a.command]) &&
      before.ui.fields.Command.value === spec.fixture.a.command.slice(1) && before.ui.fields['Prompt title'].value === spec.fixture.a.title &&
      before.ui.fields['Prompt content'].value === spec.fixture.a.content;
    if (!current.fixtureVerified) throw new Error('Actual fixture/editor mismatch; initial state retained');
    await page.evaluate(() => { window.observerReceipts = []; window.observerGestures = []; });
    await page.getByLabel('Search prompts', { exact: true }).fill('o81');
    await settle(page);
    if (kind !== 'clean') {
      for (const [name, value] of [['Prompt title', spec.draft.title], ['Prompt content', spec.draft.content], ['Aliases', spec.draft.aliases], ['Changelog', spec.draft.changelog]]) {
        await page.getByLabel(name, { exact: true }).fill(value);
      }
      await settle(page);
    }
    const start = await snapshot(page, 'before-actual-New');
    current.states.push(start);
    if (kind !== 'clean' && (!start.ui.unsavedIndicator || start.ui.fields['Prompt title'].value !== spec.draft.title ||
      start.ui.fields['Prompt content'].value !== spec.draft.content || start.ui.fields.Aliases.value !== spec.draft.aliases ||
      start.ui.fields.Changelog.value !== spec.draft.changelog)) throw new Error('Actual authored dirty values not confirmed');
    await armReadBoundary(page, kind);
    current.phase = 'actual-New';
    await page.getByRole('button', { name: 'New prompt', exact: true }).click();
    if (kind === 'held-input' || kind === 'held-focus') {
      await page.waitForFunction(() => window.newBoundary?.actualReply);
      await page.evaluate(() => { window.captureNewFirst = false; });
      current.states.push(await snapshot(page, 'genuine-read-held-before-later-action'));
      if (kind === 'held-input') await page.getByLabel('Changelog', { exact: true }).fill('LATER NOTE86');
      else await page.getByLabel('Search prompts', { exact: true }).focus();
      await settle(page);
      current.states.push(await snapshot(page, 'later-owned-state-before-release'));
      await page.evaluate(() => window.releaseNewBoundary());
    }
    await page.waitForFunction(() => !document.querySelector('[aria-label="New prompt"]').disabled);
    await page.evaluate(() => { window.captureNewFirst = false; });
    await settle(page);
    const afterNew = await snapshot(page, 'after-New-settled-or-dialog-dismissed');
    current.states.push(afterNew);
    current.newBoundary = await page.evaluate(() => structuredClone(window.newBoundary));
    current.stageObserved = afterNew.ui.newStageMarkerPresent && afterNew.ui.newStageMarkerVisible &&
      typeof afterNew.ui.fields.Command?.value === 'string' && afterNew.ui.fields.Command.value.length > 0 &&
      !before.saved.some(p => p.command.slice(1) === afterNew.ui.fields.Command.value);
    current.phase = 'return-to-saved-A';
    await selectCommand(page, spec.fixture.a.command);
    await settle(page);
    const final = await snapshot(page, 'returned-to-saved-A');
    current.states.push(final);
    current.finalIdentityVerified = final.ui.fields.Command?.value === spec.fixture.a.command.slice(1) &&
      equal(final.ui.selectedCommands, [spec.fixture.a.command]) && !final.ui.newStageMarkerPresent &&
      final.saved.some(prompt => prompt.id === spec.fixture.a.id && prompt.command === spec.fixture.a.command);
    if (!current.finalIdentityVerified) throw new Error('Final saved A identity mismatch; exact state retained');
    current.phase = 'complete';
    const clicks = final.ui.gestures.filter(g => g.type === 'click');
    current.observation = {
      savedLibraryExact: equal(before.saved, final.saved),
      mutationAttempts: final.ui.receipts.filter(r => !['PROMPTS_LIST', 'SETTINGS_GET'].includes(r.message.type)).map(r => r.message.type),
      trustedClicks: clicks.filter(g => g.trusted).length,
      allClicksTrusted: clicks.length >= 2 && clicks.every(g => g.trusted),
      finalCommand: final.ui.fields.Command.value,
      dialogs: current.dialogs.length,
      guardIntact: final.ui.guard.intact, clipboardCalls: final.ui.guard.calls.length
    };
    if (!current.observation.allClicksTrusted) throw new Error('Nonzero trusted New/return clicks not established');
    await closeOwned();
    current.closeCompleted = true;
    await fs.rm(profile, { recursive: true, force: true });
    current.profileRemoved = true;
    report.cases.push(current);
    report.active = undefined;
    current = undefined;
    page = undefined;
    await save();
  }
} catch (error) {
  report.observerFailure = String(error.stack || error);
  if (page && current) try { current.states.push(await snapshot(page, 'actual-state-at-fault')); } catch (fault) { current.snapshotFailure = String(fault); }
} finally {
  try { await closeOwned(); report.closeCompleted = true; } catch (error) { report.closeFailure = String(error); }
  clearTimeout(timer);
  await fs.rm(temporary, { recursive: true, force: true });
  report.cleanup = { closeCompleted: report.closeCompleted === true, profilesRemoved: true, deadlineHit };
  try { await save(); } catch (error) { console.error(JSON.stringify({ outputFailure: String(error), cleanup: report.cleanup })); }
}
console.log(JSON.stringify({ observerFailure: report.observerFailure, cases: report.cases.map(c => ({ kind: c.kind, fixtureVerified: c.fixtureVerified, stageObserved: c.stageObserved, observation: c.observation })), cleanup: report.cleanup }));
