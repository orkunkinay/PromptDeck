// Frozen authoring preparation. Execute only after a same-source runtime release.
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { isDeepStrictEqual as equal } from 'node:util';
import { chromium } from 'playwright-core';
import { verifyRelease, sha } from '../popup-library-readiness-discovery-v1/preflight.mjs';
import { nativeSnapshot } from '../popup-library-readiness-discovery-v1/native-observer.mjs';
import { remainingLaunchBudget, registerAndCheckLaunch } from '../popup-library-readiness-discovery-v1/launch-budget.mjs';
import { expectedStoredPrompts } from '../popup-library-readiness-discovery-v1/fixture-identity.mjs';
import { installObservers, guardPreflight, send, settle } from '../dirty-saved-new-discovery-v1/helpers.mjs';

const [releasePath, output] = process.argv.slice(2);
if (!output) throw Error('RELEASE_JSON NEW_JSON required');
const supplied = JSON.parse(await fs.readFile(releasePath));
if (supplied.runtimeAuthorized !== true) throw Error('Explicit same-source runtime release required');
const release = await verifyRelease(supplied);
const fixtureBytes = await fs.readFile(new URL('./fixtures.json', import.meta.url));
const fixtures = JSON.parse(fixtureBytes);
const protocol = JSON.parse(await fs.readFile(new URL('./protocol.json', import.meta.url)));
const cli = path.join(release.source, supplied.cliPath);
if (!supplied.cliSha256 || sha(await fs.readFile(cli)) !== supplied.cliSha256) throw Error('Exact CLI missing/mismatched');
for (const [relative, hash] of Object.entries(supplied.observerHashes)) {
  if (sha(await fs.readFile(relative)) !== hash) throw Error('Frozen observer mismatch: ' + relative);
}
const reservation = await fs.open(output, 'wx', 0o600);
await reservation.close();
const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'pd095-history-'));
const report = { kind: protocol.kind, release, fixtureSha256: sha(fixtureBytes), cases: [], cleanup: {} };
const deadlineAt = Date.now() + protocol.limits.overallMs;
let context, current, overallExpired = false;
const watchdog = setTimeout(() => {
  overallExpired = true;
  void context?.close().catch(() => {});
}, protocol.limits.overallMs);
async function save() {
  const bytes = JSON.stringify(report, null, 2) + '\n';
  if (Buffer.byteLength(bytes) > protocol.limits.rawBytes) throw Error('Raw output cap');
  await fs.writeFile(output, bytes);
}
async function closeOwned() {
  if (!context) return;
  const owned = context;
  let timer;
  try {
    await Promise.race([owned.close(), new Promise((_, reject) => {
      timer = setTimeout(() => reject(Error('Close cap')), protocol.limits.closureMs);
    })]);
    if (owned.pages().length) throw Error('Owned pages remain');
    context = undefined;
    current.closed = true;
  } finally { clearTimeout(timer); }
}
function cliCall(directory, args) {
  const result = spawnSync(process.execPath, [cli, ...args, '--library', path.join(directory, 'library.json')], {
    cwd: directory, env: { ...process.env, PROMPTDECK_LIBRARY: path.join(directory, 'library.json') },
    timeout: Math.max(1, Math.min(5000, deadlineAt - Date.now())), maxBuffer: 1024 * 1024
  });
  return { args, status: result.status, signal: result.signal, error: result.error?.message,
    stdout: result.stdout?.toString('utf8'), stderr: result.stderr?.toString('utf8') };
}
const safetyKey = 'promptdeck:last-pre-import-backup';
async function snapshot(manager, peer, label) {
  return {
    label,
    prompts: await send(peer, { type: 'PROMPTS_LIST' }),
    settings: await send(peer, { type: 'SETTINGS_GET' }),
    raw: await nativeSnapshot(peer),
    storage: await peer.evaluate(key => chrome.storage.local.get([key, 'promptdeck.settings']), safetyKey),
    ui: await manager.evaluate(() => ({
      text: document.body.innerText,
      dialog: document.querySelector('dialog[open]')?.innerText ?? null,
      receipts: structuredClone(window.observerReceipts), gestures: structuredClone(window.observerGestures),
      guard: { intact: window.observerGuard.intact(), calls: [...window.observerGuard.calls] }
    }))
  };
}
try {
  for (const fixture of fixtures.cases) {
    if (overallExpired || Date.now() >= deadlineAt) throw Error('Overall cap reached');
    current = { id: fixture.id, states: [], blockedRequests: [], errors: [], dialogs: [] };
    report.cases.push(current);
    const directory = path.join(temporary, fixture.id);
    await fs.mkdir(directory);
    const bytes = await fs.readFile(new URL(fixture.file, import.meta.url));
    if (sha(bytes) !== fixture.sha256) throw Error('Same-byte fixture changed');
    const incoming = JSON.parse(bytes).data.prompts[0];
    let manager, peer;
    const incumbentBackup = { ...JSON.parse(bytes), data: { prompts: [fixtures.incumbent], settings: fixtures.settings } };
    const seedPath = path.join(directory, 'seed.json');
    const inputPath = path.join(directory, fixture.file);
    await fs.writeFile(seedPath, JSON.stringify(incumbentBackup));
    await fs.writeFile(inputPath, bytes);
    current.cli = { seed: cliCall(directory, ['import', seedPath, '--mode', 'replace']), before: null };
    if (current.cli.seed.status !== 0) throw Error('CLI complete seed failed');
    current.cli.before = JSON.parse(await fs.readFile(path.join(directory, 'library.json')));
    current.cli.exactSetup = equal(current.cli.before.prompts, [fixtures.incumbent]) &&
      equal(current.cli.before.settings, fixtures.settings);
    if (!current.cli.exactSetup) throw Error('Exact CLI incumbent/history/settings setup mismatch; incoming import not attempted');
    current.cli.import = cliCall(directory, ['import', inputPath, '--mode', 'merge-safe', '--json']);
    current.cli.after = JSON.parse(await fs.readFile(path.join(directory, 'library.json')));
    if (current.cli.import.status === 0) {
      const exported = path.join(directory, 'export.json');
      current.cli.export = cliCall(directory, ['export', exported]);
      current.cli.exported = JSON.parse(await fs.readFile(exported));
      current.cli.reuse = cliCall(directory, ['print', incoming.command, '--exact']);
      current.cli.olderReuse = cliCall(directory, ['print', incoming.command + ':v1', '--exact']);
    }
    const caseDeadlineAt = Date.now() + protocol.limits.caseMs;
    const caseTimer = setTimeout(() => { current.caseExpired = true; void context?.close().catch(() => {}); }, protocol.limits.caseMs);
    try {
      const budget = remainingLaunchBudget({ now: Date.now(), caseDeadlineAt, overallDeadlineAt: deadlineAt });
      if (!budget) throw Error('No launch budget');
      context = await chromium.launchPersistentContext(path.join(directory, 'profile'), {
        headless: true, executablePath: release.executable, timeout: budget, permissions: [],
        viewport: { width: 1280, height: 900 },
        args: [`--disable-extensions-except=${release.dist}`, `--load-extension=${release.dist}`]
      });
      const record = current;
      await registerAndCheckLaunch(context, record, {
        now: Date.now, caseDeadlineAt, overallDeadlineAt: deadlineAt,
        caseExpired: () => Boolean(record.caseExpired), overallExpired: () => overallExpired
      }, closeOwned);
      await installObservers(context);
      const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker', { timeout: 10000 });
      const origin = 'chrome-extension://' + new URL(worker.url()).host;
      await context.route('**/*', route => {
        if (route.request().url().startsWith(origin + '/')) return route.continue();
        record.blockedRequests.push(route.request().url());
        return route.abort();
      });
      async function page(name) {
        const tab = await context.newPage();
        tab.setDefaultTimeout(protocol.limits.operationMs);
        tab.on('pageerror', error => record.errors.push({ name, error: String(error) }));
        tab.on('dialog', async dialog => {
          record.dialogs.push({ name, type: dialog.type(), message: dialog.message() });
          await dialog.dismiss();
        });
        await tab.goto(origin + '/' + release.optionsPage);
        await tab.getByLabel('Prompt title', { exact: true }).waitFor();
        record[name + 'Guard'] = await guardPreflight(tab);
        return tab;
      }
      peer = await page('peer');
      await send(peer, { type: 'PROMPTS_LIST' });
      await send(peer, { type: 'PROMPTS_REPLACE_ALL', prompts: [fixtures.incumbent] });
      await send(peer, { type: 'SETTINGS_SAVE', settings: fixtures.settings });
      manager = await page('importer');
      const before = await snapshot(manager, peer, 'before-file');
      current.states.push(before);
      if (!equal(before.prompts, [fixtures.incumbent]) || !equal(before.settings, fixtures.settings) ||
          !equal(before.raw.prompts, expectedStoredPrompts([fixtures.incumbent]))) throw Error('Exact setup mismatch');
      await manager.evaluate(() => {
        window.observerReceipts = [];
        window.observerGestures = [];
        window.historyFileReads = [];
        const native = File.prototype.text;
        File.prototype.text = function (...args) {
          const entry = { name: this.name, bytes: this.size, startedAt: Date.now() };
          window.historyFileReads.push(entry);
          return native.apply(this, args).then(value => {
            entry.completedAt = Date.now();
            return value;
          }, error => { entry.error = String(error); throw error; });
        };
      });
      await manager.locator('input[type="file"]').setInputFiles({ name: fixture.file, mimeType: 'application/json', buffer: bytes });
      await manager.waitForFunction(() => window.historyFileReads.some(r => r.completedAt || r.error));
      try {
        await manager.locator('dialog[open]').waitFor();
      } catch (error) {
        current.previewWait = String(error);
      }
      await settle(manager);
      current.fileReads = await manager.evaluate(() => structuredClone(window.historyFileReads));
      current.states.push(await snapshot(manager, peer, 'after-file'));
      if (await manager.locator('dialog[open]').count()) {
        current.previewAppeared = true;
        await manager.getByRole('button', { name: /Merge safely/ }).click();
        const preview = await snapshot(manager, peer, 'preview-merge-safe');
        current.states.push(preview);
        await manager.getByRole('button', { name: 'Apply import', exact: true }).click();
        // Observe delivered real mutation acknowledgement OR earlier visible no-dispatch error.
        await manager.waitForFunction(() => window.observerReceipts.some(r =>
          r.message.type === 'PROMPTS_REPLACE_ALL' && Object.hasOwn(r, 'reply')) ||
          (!document.querySelector('dialog[open]') && document.body.innerText.includes('Import complete:')));
        await settle(manager);
      } else {
        current.noPreview = true;
        current.earlierRejection = 'requires review of completed native file read and changed actionable UI; absent dialog alone is inconclusive';
      }
      const after = await snapshot(manager, peer, 'after-apply-or-earlier-rejection');
      current.states.push(after);
      await manager.screenshot({ path: output.replace(/\.json$/, '') + '-' + fixture.id + '.png' });
      current.observation = {
        incumbentExact: equal(after.prompts.find(p => p.id === fixtures.incumbent.id), fixtures.incumbent),
        incoming: after.prompts.find(p => p.id === incoming.id) ?? null,
        settingsExact: equal(after.settings, before.settings),
        recoveryBefore: before.storage[safetyKey] ?? null, recoveryAfter: after.storage[safetyKey] ?? null,
        mutations: after.ui.receipts.filter(r => ['PROMPTS_REPLACE_ALL', 'SETTINGS_SAVE'].includes(r.message.type))
      };
    } catch (error) {
      current.failure = String(error.stack ?? error);
      if (manager && peer && context) {
        try { current.states.push(await snapshot(manager, peer, 'first-fault-state')); }
        catch (fault) { current.faultSnapshotError = String(fault); }
      }
    }
    finally { clearTimeout(caseTimer); await closeOwned(); await save(); }
  }
} catch (error) { report.observerFailure = String(error.stack ?? error); }
finally {
  clearTimeout(watchdog);
  try { await closeOwned(); } catch (error) { report.cleanup.error = String(error); }
  if (!context) {
    await fs.rm(temporary, { recursive: true, force: true });
    report.cleanup.ownedProfilesRemoved = true;
  }
  await save();
}
console.log(JSON.stringify({ cases: report.cases.map(c => ({ id: c.id, failure: c.failure, previewAppeared: c.previewAppeared, earlierRejection: c.earlierRejection, closed: c.closed })), cleanup: report.cleanup }));
