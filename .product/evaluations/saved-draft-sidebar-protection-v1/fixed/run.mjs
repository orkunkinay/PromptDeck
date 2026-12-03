import { navigationFixtures } from '../../manager-fixture-preflight-v1/fixtures.mjs';
import fs from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual as equal } from 'node:util';
import { chromium } from 'playwright-core';

const [source, revision, expectedOptionsSha, expectedExecutableSha, output] = process.argv.slice(2);
const digestPattern = /^[a-f0-9]{64}$/;
if (!output || !digestPattern.test(expectedOptionsSha) || !digestPattern.test(expectedExecutableSha)) {
  throw new Error('SOURCE REVISION OPTIONS_SHA EXECUTABLE_SHA NEW_JSON required');
}
const MAX_WALL_MS = 90_000;
const MAX_OUTPUT_BYTES = 4 * 1024 * 1024;
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const dist = path.resolve(source, 'dist');
const html = await fs.readFile(path.join(dist, 'src/options/index.html'), 'utf8');
const asset = html.match(/src="([^"]+\.js)"/)[1];
const optionsSha = sha(await fs.readFile(path.join(dist, asset.replace(/^\//, ''))));
if (optionsSha !== expectedOptionsSha) throw new Error('Released options hash mismatch before launch');
const executableDigest = createHash('sha256');
for await (const chunk of createReadStream(chromium.executablePath())) executableDigest.update(chunk);
const executableSha = executableDigest.digest('hex');
if (executableSha !== expectedExecutableSha) throw new Error('Released executable hash mismatch before launch');
const reservation = await fs.open(output, 'wx', 0o600);
await reservation.close();

const specBytes = await fs.readFile(new URL('./scenarios.json', import.meta.url));
const spec = JSON.parse(specBytes);
const fixtures = navigationFixtures(spec);
const report = {
  kind: 'synthetic-actual-mv3-saved-draft-sidebar-protection-fixed',
  revision,
  optionsSha256: optionsSha,
  executableSha256: executableSha,
  scenarioSha256: sha(specBytes),
  runnerSha256: sha(await fs.readFile(new URL(import.meta.url))),
  legacyRunnerSha256: '555c5566bb61fe0b6443a4ef2c82d0afcdec322e917fe9c1fe4425c4d4a9dabc',
  fixtureMethodRevision: 'O82-required-version-metadata-v1',
  fixtureGeneratorSha256: sha(await fs.readFile(new URL('../../manager-fixture-preflight-v1/fixtures.mjs', import.meta.url))),
  fixtureSha256: sha(Buffer.from(JSON.stringify(fixtures))),
  caps: { wallMs: MAX_WALL_MS, outputBytes: MAX_OUTPUT_BYTES },
  cases: []
};
const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'pd-saved-navigation-'));
let context;
let page;
let current;
let deadlineHit = false;
const watchdog = setTimeout(() => {
  deadlineHit = true;
  void context?.close().catch(() => {});
}, MAX_WALL_MS);

async function save() {
  const bytes = Buffer.from(JSON.stringify(report, null, 2) + '\n');
  if (bytes.length > MAX_OUTPUT_BYTES) throw new Error(`Raw output cap exceeded: ${bytes.length}/${MAX_OUTPUT_BYTES}`);
  await fs.writeFile(output, bytes);
}

async function closeOwnedContext() {
  if (!context) return;
  const owned = context;
  let timer;
  try {
    await Promise.race([
      owned.close(),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Owned context close exceeded five seconds')), 5000); })
    ]);
    if (owned.pages().length !== 0) throw new Error('Owned pages remain after context close');
    context = undefined;
  } finally { clearTimeout(timer); }
}

async function send(message) {
  return page.evaluate(async request => {
    const reply = await chrome.runtime.sendMessage(request);
    if (!reply.ok) throw new Error(reply.error);
    return reply.data;
  }, message);
}

async function settle() {
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
}

async function snapshot(label) {
  return {
    label,
    dialogCount: current?.dialogs.length || 0,
    ui: await page.evaluate(() => {
      const fields = Object.fromEntries(['Prompt title', 'Command', 'Aliases', 'Prompt content', 'Changelog'].map(name => {
        const element = document.querySelector(`[aria-label="${name}"]`);
        return [name, element ? {
          value: element.value,
          selection: [element.selectionStart, element.selectionEnd, element.selectionDirection]
        } : null];
      }));
      return {
        fields,
        focusedCommand: document.activeElement?.querySelector('div.mt-1')?.textContent.trim() || null,
        active: document.activeElement?.getAttribute('aria-label') || document.activeElement?.tagName,
        selectedCommands: [...document.querySelectorAll('.pd-sidebar-prompts button[aria-current="true"] div.mt-1')]
          .map(element => element.textContent.trim()),
        unsavedChangesVisible: [...document.querySelectorAll('span')]
          .some(element => element.textContent.trim() === 'Unsaved changes' && element.getClientRects().length > 0),
        query: document.querySelector('[aria-label="Search prompts"]')?.value,
        railLabels: [...document.querySelectorAll('[aria-label$=" label"]')].map(e => ({name:e.getAttribute('aria-label'),value:e.value})),
        defaultVersion: [...document.querySelectorAll('[aria-label="Saved prompt versions"] [role="listitem"]')].filter(e => e.textContent.includes('default')).map(e => e.querySelector('strong')?.textContent),
        status: document.body.innerText,
        receipts: structuredClone(window.navigationReceipts),
        gestures: structuredClone(window.navigationGestures),
        guard: { intact: window.navigationGuard.intact(), calls: [...window.navigationGuard.calls] }
      };
    }),
    saved: await send({ type: 'PROMPTS_LIST' })
  };
}

async function selectCommand(command) {
  const escaped = command.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const nested = page.locator('div.mt-1', { hasText: new RegExp(`^${escaped}$`) });
  const row = page.locator('.pd-sidebar-prompts button').filter({ has: nested });
  if (await row.count() !== 1 || !await row.isVisible()) throw new Error(`Exact visible command row unavailable: ${command}`);
  await row.click();
}

async function verifyGuard() {
  return page.evaluate(async () => {
    const guard = window.navigationGuard;
    if (!guard.intact() || guard.calls.length) throw new Error('Owned guard missing or unexpectedly used');
    let denials = 0;
    for (const method of ['read', 'readText', 'write', 'writeText']) {
      try { await navigator.clipboard[method]('OWNED PREFLIGHT'); } catch { denials += 1; }
    }
    const execResults = ['copy', 'cut', 'paste'].map(command => document.execCommand(command));
    const receipt = { denials, execResults, calls: [...guard.calls], intact: guard.intact() };
    guard.calls.length = 0;
    if (denials !== 4 || execResults.some(Boolean) || !receipt.intact || receipt.calls.length !== 7) {
      throw new Error('Owned read/write/copy/cut/paste denial preflight failed');
    }
    return receipt;
  });
}

try {
  for (const kind of spec.cases) {
    if (deadlineHit) throw new Error('Overall discovery wall cap reached');
    current = { kind, states: [], dialogs: [], errors: [], blockedRequests: [] };
    report.active = current;
    const profile = path.join(temporary, kind);
    context = await chromium.launchPersistentContext(profile, {
      headless: true,
      executablePath: chromium.executablePath(),
      timeout: 15_000,
      permissions: [],
      viewport: { width: 1280, height: 900 },
      args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`]
    });
    current.browser = context.browser()?.version();
    const caseReceipt = current;
    context.on('close', () => { caseReceipt.contextCloseEventObserved = true; });
    await context.addInitScript(() => {
      const calls = [];
      const clipboard = Object.freeze(Object.fromEntries(['read', 'readText', 'write', 'writeText'].map(method => [method, async () => {
        calls.push(method);
        throw new Error('Owned clipboard denial');
      }])));
      Object.defineProperty(navigator, 'clipboard', { configurable: false, value: clipboard });
      const exec = command => {
        calls.push(`execCommand:${String(command)}`);
        return false;
      };
      document.execCommand = exec;
      window.navigationGuard = { calls, intact: () => navigator.clipboard === clipboard && document.execCommand === exec };
      window.navigationReceipts = [];
      window.navigationGestures = [];
      for (const type of ['click', 'input', 'change']) {
        document.addEventListener(type, event => window.navigationGestures.push({
          type,
          trusted: event.isTrusted,
          label: event.target.getAttribute?.('aria-label') || event.target.closest?.('button')?.textContent || event.target.tagName
        }), true);
      }
      const native = chrome.runtime.sendMessage.bind(chrome.runtime);
      chrome.runtime.sendMessage = (message, ...args) => {
        const entry = { message: structuredClone(message) };
        window.navigationReceipts.push(entry);
        const done = reply => { entry.reply = structuredClone(reply); return reply; };
        if (typeof args.at(-1) === 'function') {
          const callback = args.pop();
          return native(message, ...args, reply => callback(done(reply)));
        }
        return native(message, ...args).then(done);
      };
    });
    const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker', { timeout: 10_000 });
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
      current.dialogs.push({ type: dialog.type(), message: dialog.message(), policy: ['affirmative-discard', 'rail-discard'].includes(kind) ? 'accept' : 'dismiss' });
      if (['affirmative-discard', 'rail-discard'].includes(kind)) await dialog.accept();
      else await dialog.dismiss();
    });
    await page.goto(origin + '/src/options/index.html');
    await page.getByLabel('Prompt title', { exact: true }).waitFor();
    current.guardPreflight = await verifyGuard();
    await send({ type: 'PROMPTS_REPLACE_ALL', prompts: fixtures });
    await page.reload();
    await page.getByLabel('Prompt title', { exact: true }).waitFor();
    current.guardAfterReload = await verifyGuard();
    await selectCommand(spec.fixture.a.command);
    const bareCommand = spec.fixture.a.command.slice(1);
    await page.waitForFunction(value => document.querySelector('[aria-label="Command"]')?.value === value, bareCommand);
    await settle();
    const seeded = await snapshot('persisted-preflight-before-edit');
    current.states.push(seeded);
    const a = seeded.saved.find(prompt => prompt.id === spec.fixture.a.id);
    const b = seeded.saved.find(prompt => prompt.id === spec.fixture.b.id);
    current.fixtureVerified = seeded.saved.length === 2 &&
      a?.title === spec.fixture.a.title && b?.title === spec.fixture.b.title &&
      a.body === spec.fixture.a.content && b.body === spec.fixture.b.content &&
      equal(a.aliases, spec.fixture.a.aliases) && equal(b.aliases, spec.fixture.b.aliases) &&
      equal(seeded.ui.selectedCommands, [spec.fixture.a.command]) &&
      seeded.ui.fields.Command?.value === bareCommand &&
      seeded.ui.fields['Prompt title']?.value === spec.fixture.a.title &&
      seeded.ui.fields['Prompt content']?.value === spec.fixture.a.content;
    if (!current.fixtureVerified) throw new Error('Persisted/editor fixture mismatch; actual state retained');
    await page.evaluate(() => { window.navigationReceipts = []; window.navigationGestures = []; });
    await page.getByLabel('Search prompts', { exact: true }).fill('o81');
    await settle();
    if (kind === 'rail-discard') {
      await page.getByLabel('v1 label', { exact: true }).fill('Discarded rail label');
      await settle();
      current.states.push(await snapshot('rail-only-edited'));
    } else if (kind !== 'clean-navigation') {
      for (const [name, value] of [
        ['Prompt title', spec.draft.title], ['Prompt content', spec.draft.content],
        ['Aliases', spec.draft.aliases], ['Changelog', spec.draft.changelog]
      ]) await page.getByLabel(name, { exact: true }).fill(value);
      await settle();
      const edited = await snapshot('actual-edited-before-navigation');
      current.states.push(edited);
      current.authoredDraftVerified = edited.ui.fields['Prompt title'].value === spec.draft.title &&
        edited.ui.fields['Prompt content'].value === spec.draft.content &&
        edited.ui.fields.Aliases.value === spec.draft.aliases &&
        edited.ui.fields.Changelog.value === spec.draft.changelog && edited.ui.unsavedChangesVisible;
      if (!current.authoredDraftVerified) throw new Error('Authored dirty draft/status mismatch; actual state retained');
      if (kind === 'completed-save-navigation') {
        await page.getByRole('button', { name: 'Save', exact: true }).click();
        await page.waitForFunction(() => window.navigationReceipts.some(receipt => receipt.message.type === 'PROMPTS_SAVE' && receipt.reply?.ok));
        await page.waitForFunction(() => [...document.querySelectorAll('button')].some(button => button.textContent.trim() === 'Save' && !button.disabled));
        await settle();
        const completed = await snapshot('own-save-actually-acknowledged');
        current.states.push(completed);
        const savedA = completed.saved.find(prompt => prompt.id === spec.fixture.a.id);
        current.completedSaveVerified = savedA?.title === spec.draft.title && savedA.body === spec.draft.content &&
          equal(savedA.aliases, ['/alpha81', '/edited81']) &&
          savedA.versions.some(version => version.content === spec.draft.content && version.changelog === spec.draft.changelog);
        if (!current.completedSaveVerified) throw new Error('Completed Save differs from authored fields/history; actual state retained');
      }
    }
    current.states.push(await snapshot('navigation-start'));
    if (kind === 'cancel-same-row') {
      await selectCommand(spec.fixture.a.command);
      await settle();
      current.states.push(await snapshot('after-same-row'));
    }
    await selectCommand(spec.fixture.b.command);
    await settle();
    current.states.push(await snapshot('after-select-B-or-dialog-dismissal'));
    await selectCommand(spec.fixture.a.command);
    await settle();
    current.states.push(await snapshot('after-return-A'));
    const first = current.states[0];
    const last = current.states.at(-1);
    const mutations = last.ui.receipts.filter(receipt => !['PROMPTS_LIST', 'SETTINGS_GET'].includes(receipt.message.type));
    const gestures = last.ui.gestures;
    current.observation = {
      savedLibraryUnchanged: equal(first.saved, last.saved),
      mutationAttempts: mutations.map(receipt => receipt.message.type),
      finalFields: last.ui.fields,
      dialogs: current.dialogs.length,
      trustedGestureCount: gestures.filter(gesture => gesture.trusted).length,
      trustedClickCount: gestures.filter(gesture => gesture.type === 'click' && gesture.trusted).length,
      allObservedGesturesTrusted: gestures.length > 0 && gestures.every(gesture => gesture.trusted),
      guardIntact: last.ui.guard.intact,
      clipboardCalls: last.ui.guard.calls.length
    };
    if (current.observation.trustedClickCount < 2 || !current.observation.allObservedGesturesTrusted) {
      throw new Error('Nonzero trusted navigation gestures not established');
    }
    await closeOwnedContext();
    current.browserClosed = true;
    context = undefined;
    page = undefined;
    await fs.rm(profile, { recursive: true, force: true });
    current.profileRemoved = true;
    report.cases.push(current);
    report.active = undefined;
    current = undefined;
    await save();
  }
} catch (error) {
  report.observerFailure = String(error.stack || error);
  if (page && current) {
    try { current.states.push(await snapshot('actual-state-at-observer-fault')); }
    catch (snapshotError) { current.snapshotError = String(snapshotError); }
  }
} finally {
  try {
    if (context) await closeOwnedContext();
    report.ownedContextCloseCompleted = true;
  } catch (error) { report.closeFailure = String(error); }
  clearTimeout(watchdog);
  await fs.rm(temporary, { recursive: true, force: true });
  report.cleanup = { ownedContextCloseCompleted: report.ownedContextCloseCompleted === true, ownedProfilesRemoved: true, deadlineHit };
  try { await save(); }
  catch (error) {
    report.outputFailure = String(error);
    console.error(JSON.stringify({ outputFailure: report.outputFailure, cleanup: report.cleanup }));
  }
}
console.log(JSON.stringify({ observerFailure: report.observerFailure, cases: report.cases.map(c => ({ kind: c.kind, fixtureVerified: c.fixtureVerified, observation: c.observation })), cleanup: report.cleanup }));
