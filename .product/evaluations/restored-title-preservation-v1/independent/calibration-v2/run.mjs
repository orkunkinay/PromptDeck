import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { isDeepStrictEqual as equal } from 'node:util';
import { chromium } from 'playwright-core';
import { installObservers, guardPreflight, send, settle, selectCommand } from '../../../dirty-saved-new-discovery-v1/helpers.mjs';
import { expectedStored, assess } from './gates.mjs';
const [releaseFile, output] = process.argv.slice(2);
if (!output) throw Error('EXACT_RELEASE NEW_OUTPUT required');
const release = JSON.parse(await fs.readFile(releaseFile));
const sha = b => createHash('sha256').update(b).digest('hex');
const fixtureBytes = await fs.readFile(new URL('./fixture.json', import.meta.url)),
  f = JSON.parse(fixtureBytes);
const revision = execFileSync('git', ['rev-parse', '--verify', release.revision + '^{commit}'], {
  encoding: 'utf8'
}).trim();
if (revision !== release.revision) throw Error('Full Git object required');
const source = path.resolve(release.source),
  dist = path.join(source, 'dist'),
  manifest = JSON.parse(await fs.readFile(path.join(dist, 'manifest.json')));
const optionsPage = manifest.options_page ?? manifest.options_ui?.page,
  html = await fs.readFile(path.join(dist, optionsPage));
if (sha(html) !== release.optionsHtmlSha256) throw Error('Options HTML hash mismatch');
const asset = html.toString().match(/src="([^"]+\.js)"/)[1].replace(/^\//, '');
if (sha(await fs.readFile(path.join(dist, asset))) !== release.optionsSha256) throw Error('Options hash mismatch');
const executable = chromium.executablePath();
if (sha(await fs.readFile(executable)) !== release.executableSha256) throw Error('Executable mismatch');
const sourceHashes = {};
for (const name of ['src/options/main.tsx', 'src/options/PromptEditor.tsx', 'src/background/index.ts', 'src/shared/storage/promptRepository.ts']) {
  const b = await fs.readFile(path.join(source, name));
  if (!b.equals(execFileSync('git', ['show', revision + ':' + name]))) throw Error('Git/archive mismatch ' + name);
  sourceHashes[name] = sha(b);
}
const repo = (await fs.readFile(path.join(source, 'src/shared/storage/promptRepository.ts'), 'utf8')).replace(/\s/g, '');
if (!repo.includes('returnnewSet([prompt.command,...prompt.aliases].map((value)=>value.toLowerCase()));') || !repo.includes('commandTokens:[...normalizedCommandSet(prompt)]')) throw Error('Derived index source changed');
const usageDerivation = 'constusage=options.expectedPrompt&&existing?{usageCount:existing.usageCount,useCount:existing.useCount,lastUsedAt:existing.lastUsedAt,hostUseStats:existing.hostUseStats}:{};';
if (!repo.includes(usageDerivation)) throw Error('Guarded usage-field derivation changed; review expected native shape');
const reservation = await fs.open(output, 'wx', 0o600);
await reservation.close();
const root = await fs.mkdtemp(path.join(os.tmpdir(), 'pd-o94-independent-'));
const report = {
  kind: 'synthetic-independent-restored-title-preservation-calibration-v2',
  release,
  sourceHashes,
  runnerSha256: sha(await fs.readFile(new URL(import.meta.url))),
  fixtureSha256: sha(fixtureBytes),
  gatesSha256: sha(await fs.readFile(new URL('./gates.mjs', import.meta.url))),
  helperSha256: sha(await fs.readFile(new URL('../../../dirty-saved-new-discovery-v1/helpers.mjs', import.meta.url))),
  results: [],
  states: [],
  errors: [],
  dialogs: [],
  blockedRequests: []
};
let context,
  page,
  deadlineHit = false;
const deadline = Date.now() + f.limits.overallMs;
const timer = setTimeout(() => {
  deadlineHit = true;
  void context?.close().catch(() => {});
}, f.limits.overallMs);
async function save() {
  const b = Buffer.from(JSON.stringify(report, null, 2) + '\n');
  if (b.length > f.limits.rawBytes) {
    report.observerFailure = 'Raw cap exceeded';
    if (report.summary) report.summary.passed = false;
    await fs.writeFile(output, JSON.stringify({
      observerFailure: report.observerFailure,
      summary: {
        passed: false
      },
      cleanup: report.cleanup
    }) + '\n');
    throw Error(report.observerFailure);
  }
  await fs.writeFile(output, b);
}
async function close() {
  if (!context) return;
  const owned = context;
  let t;
  try {
    await Promise.race([owned.close(), new Promise((_, reject) => {
      t = setTimeout(() => reject(Error('Owned close cap exceeded')), f.limits.closureMs);
    })]);
    if (owned.pages().length) throw Error('Owned pages remain');
    context = undefined;
    report.closed = true;
  } finally {
    clearTimeout(t);
  }
}
async function snapshot(label) {
  const publicPrompts = await send(page, {
      type: 'PROMPTS_LIST'
    }),
    settings = await send(page, {
      type: 'SETTINGS_GET'
    });
  const store = await page.evaluate(async () => {
    const preferences = await chrome.storage.local.get('promptdeck.settings');
    const data = await new Promise((resolve, reject) => {
      const r = indexedDB.open('PromptDeckDB');
      r.onerror = () => reject(r.error);
      r.onsuccess = () => {
        const db = r.result,
          tx = db.transaction(['prompts', 'meta'], 'readonly'),
          out = {};
        const p = tx.objectStore('prompts').getAll(),
          m = tx.objectStore('meta').getAll();
        p.onsuccess = () => {
          out.prompts = p.result;
          // Record own-key authority while undefined values still exist in native records.
          out.ownShapes = p.result.map(row => ({
            id: row.id,
            ownKeys: Object.keys(row).sort(),
            undefinedKeys: Object.keys(row).filter(key => row[key] === undefined).sort()
          }));
        };
        m.onsuccess = () => out.meta = m.result;
        tx.oncomplete = () => {
          db.close();
          resolve(out);
        };
        tx.onabort = () => {
          db.close();
          reject(tx.error);
        };
      };
    });
    return {
      ...data,
      preferences
    };
  });
  const ui = await page.evaluate(() => ({
    title: document.querySelector('[aria-label="Prompt title"]')?.value,
    content: document.querySelector('[aria-label="Prompt content"]')?.value,
    text: document.body.innerText,
    receipts: structuredClone(observerReceipts),
    gestures: structuredClone(observerGestures),
    guard: {
      intact: observerGuard.intact(),
      calls: [...observerGuard.calls]
    }
  }));
  const s = {
    label,
    publicPrompts,
    settings,
    store,
    ui
  };
  report.states.push(s);
  return s;
}
try {
  context = await chromium.launchPersistentContext(path.join(root, 'profile'), {
    headless: true,
    executablePath: executable,
    permissions: [],
    viewport: {
      width: 1280,
      height: 900
    },
    timeout: Math.max(1, Math.min(15000, deadline - Date.now())),
    args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`]
  });
  context.on('close', () => {
    report.closeEvent = true;
  });
  if (deadlineHit || Date.now() >= deadline) {
    await close();
    throw Error('Deadline during launch');
  }
  await installObservers(context);
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker', {
    timeout: 10000
  }));
  const origin = 'chrome-extension://' + new URL(worker.url()).host;
  await context.route('**/*', route => {
    if (route.request().url().startsWith(origin + '/')) return route.continue();
    report.blockedRequests.push(route.request().url());
    return route.abort();
  });
  page = await context.newPage();
  page.setDefaultTimeout(f.limits.operationMs);
  page.on('pageerror', e => report.errors.push(String(e)));
  page.on('dialog', async d => {
    report.dialogs.push({
      type: d.type(),
      message: d.message()
    });
    await d.dismiss();
  });
  await page.goto(origin + '/' + optionsPage);
  await page.getByLabel('Prompt title', {
    exact: true
  }).waitFor();
  report.initialGuard = await guardPreflight(page);
  await send(page, {
    type: 'PROMPTS_LIST'
  });
  await send(page, {
    type: 'PROMPTS_REPLACE_ALL',
    prompts: []
  });
  await send(page, {
    type: 'SETTINGS_SAVE',
    settings: f.settings
  });
  await page.reload();
  await page.waitForFunction(() => document.querySelector('.pd-sidebar-prompts .tabular-nums')?.textContent.trim() === '0');
  report.reloadGuard = await guardPreflight(page);
  await page.evaluate(() => {
    window.observerReceipts = [];
    window.observerGestures = [];
  });
  const empty = await snapshot('empty-actual-initial-state');
  if (empty.publicPrompts.length || !equal(empty.settings, f.settings)) throw Error('Fixture setup mismatch');
  await page.locator('input[type="file"]').setInputFiles({
    name: 'independent-restored-title.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(f.backup))
  });
  await page.locator('dialog[open]').waitFor();
  await page.getByRole('button', {
    name: /Merge safely/
  }).click();
  await page.getByRole('button', {
    name: 'Apply import',
    exact: true
  }).click();
  await page.waitForFunction(() => !document.querySelector('dialog[open]') && document.body.innerText.includes('Import complete:'));
  const imported = await snapshot('actual-normal-import-complete');
  if (imported.publicPrompts.length !== 2) throw Error('Import record count mismatch');
  const target = f.backup.data.prompts[0];
  const observed = imported.publicPrompts.find(p => p.id === target.id);
  if (!observed) throw Error('Restored target missing');
  await selectCommand(page, target.command);
  await page.waitForFunction(command => document.querySelector('[aria-label="Command"]')?.value === command, target.command.slice(1));
  const selected = await snapshot('restored-selection-before-metadata');
  if (selected.ui.title !== observed.title) throw Error('Actual selected title differs from saved title');
  const receiptStart = selected.ui.receipts.length;
  await page.getByLabel('Description', {
    exact: true
  }).fill(f.metadataDescription);
  await page.getByLabel('Minor edit without version', {
    exact: true
  }).check();
  await page.getByLabel('Changelog', {
    exact: true
  }).fill(observed.versions.find(v => v.id === observed.defaultVersionId).changelog);
  await page.getByRole('button', {
    name: 'Save',
    exact: true
  }).click();
  await page.waitForFunction(start => window.observerReceipts.slice(start).some(r => r.message.type === 'PROMPTS_SAVE' && r.reply?.ok), receiptStart);
  await settle(page);
  const saved = await snapshot('metadata-minor-save-acknowledged');
  report.metadataSaveReceipts = saved.ui.receipts.slice(receiptStart).filter(r => r.message.type === 'PROMPTS_SAVE');
  await page.reload();
  await page.getByLabel('Prompt title', {
    exact: true
  }).waitFor();
  report.afterSaveReloadGuard = await guardPreflight(page);
  await selectCommand(page, target.command);
  await page.waitForFunction(command => document.querySelector('[aria-label="Command"]')?.value === command, target.command.slice(1));
  const reloaded = await snapshot('metadata-save-reloaded');
  if (!(await page.getByRole('button', {
    name: 'Export backup',
    exact: true
  }).isVisible())) await page.getByRole('button', {
    name: 'Workspace & backups',
    exact: true
  }).click();
  const downloadPromise = page.waitForEvent('download', {
    timeout: f.limits.operationMs
  });
  await page.getByRole('button', {
    name: 'Export backup',
    exact: true
  }).click();
  const download = await downloadPromise;
  const downloaded = await fs.readFile(await download.path());
  report.export = {
    filename: download.suggestedFilename(),
    bytes: downloaded.length,
    sha256: sha(downloaded),
    backup: JSON.parse(downloaded)
  };
  report.results.push(assess('restored-metadata-save-export', {
    imported,
    selected,
    saved,
    reloaded,
    exported: report.export,
    saveReceipts: report.metadataSaveReceipts
  }, f));
  await save();
  const newPrompt = structuredClone(f.backup.data.prompts[1]);
  Object.assign(newPrompt, {
    id: 'o94-guarded-new',
    command: '/o94-guarded-new',
    aliases: [],
    title: f.newTitle,
    usageCount: 0,
    useCount: 0,
    description: 'New record control'
  });
  newPrompt.versions = [{
    ...newPrompt.versions[0],
    promptId: newPrompt.id,
    isDefault: true
  }];
  newPrompt.defaultVersionId = newPrompt.versions[0].id;
  newPrompt.body = newPrompt.versions[0].content;
  const firstBefore = await snapshot('before-guarded-first-save');
  const firstReply = await send(page, {
    type: 'PROMPTS_SAVE',
    prompt: newPrompt,
    expectedPrompt: null,
    minorEdit: true,
    content: newPrompt.body,
    changelog: newPrompt.versions[0].changelog
  });
  const firstAfter = await snapshot('after-guarded-first-save');
  report.firstSave = {
    submitted: newPrompt,
    reply: firstReply
  };
  report.results.push(assess('guarded-first-save-clamp', {
    before: firstBefore,
    after: firstAfter,
    submitted: newPrompt,
    reply: firstReply
  }, f));
  await save();
  const renameBefore = await snapshot('true-current-snapshot-before-explicit-rename');
  const current = renameBefore.publicPrompts.find(p => p.id === target.id);
  const renamed = {
    ...current,
    title: f.renamedTitle
  };
  const renameReply = await send(page, {
    type: 'PROMPTS_SAVE',
    prompt: renamed,
    expectedPrompt: current,
    minorEdit: true,
    content: current.body,
    changelog: current.versions.find(v => v.id === current.defaultVersionId).changelog
  });
  const renameAfter = await snapshot('explicit-rename-acknowledged');
  report.rename = {
    submitted: renamed,
    expected: current,
    reply: renameReply
  };
  report.results.push(assess('explicit-rename-clamp', {
    before: renameBefore,
    after: renameAfter,
    submitted: renamed,
    reply: renameReply
  }, f));
} catch (error) {
  report.observerFailure = String(error.stack || error);
  if (page) try {
    await snapshot('actual-stopped-state');
  } catch (e) {
    report.snapshotFailure = String(e);
  }
} finally {
  clearTimeout(timer);
  try {
    await close();
  } catch (error) {
    report.closeFailure = String(error);
  }
  if (!context) {
    await fs.rm(root, {
      recursive: true,
      force: true
    });
    report.profileRemoved = true;
  }
  report.cleanup = {
    closed: report.closed === true,
    profileRemoved: report.profileRemoved === true,
    deadlineHit
  };
  report.summary = {
    passed: !report.observerFailure && !report.closeFailure && !deadlineHit && report.profileRemoved && report.results.length === 3 && report.results.every(r => r.passed) && report.errors.length === 0 && report.dialogs.length === 0 && report.blockedRequests.length === 0 && report.states.every(s => s.ui.guard.intact && s.ui.guard.calls.length === 0),
    cases: report.results.map(r => ({
      id: r.id,
      passed: r.passed,
      checks: r.checks
    }))
  };
  await save();
}
console.log(JSON.stringify({
  observerFailure: report.observerFailure,
  summary: report.summary,
  cleanup: report.cleanup
}));
