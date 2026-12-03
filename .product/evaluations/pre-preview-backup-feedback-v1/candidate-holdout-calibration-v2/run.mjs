import fs from 'node:fs/promises';
import { sampleGlyphSlice, glyphSliceCoverage } from './glyph-slice.mjs';
import path from 'node:path';
import { isDeepStrictEqual as equal } from 'node:util';
import { chromium } from 'playwright-core';
import { released } from './preflight.mjs';
import { sha } from '../../popup-library-readiness-discovery-v1/preflight.mjs';
import { nativeSnapshot } from '../../popup-library-readiness-discovery-v1/native-observer.mjs';
import { remainingLaunchBudget, registerAndCheckLaunch } from '../../popup-library-readiness-discovery-v1/launch-budget.mjs';
import { expectedStoredPrompts } from '../../popup-library-readiness-discovery-v1/fixture-identity.mjs';
import { sampleNotice, noticeVisible } from '../../settings-only-backup-restore-v1/transport/visibility.mjs';
import { installObservers, guardPreflight, send, settle, selectCommand } from '../../dirty-saved-new-discovery-v1/helpers.mjs';
const [releaseFile, output, parent] = process.argv.slice(2);
if (!parent || !output) throw Error('EXACT_RELEASE NEW_RAW EMPTY_OWNED_PARENT required');
const protocol = JSON.parse(await fs.readFile(new URL('./protocol.json', import.meta.url)));
const release = await released(releaseFile, protocol);
const texts = {};
for (const [name, digest] of Object.entries(protocol.files)) {
  texts[name] = await fs.readFile(new URL('../candidate-holdout/' + name, import.meta.url), 'utf8');
  if (sha(texts[name]) !== digest) throw Error('Exact file mismatch: ' + name);
}
const backup = JSON.parse(texts['populated-o105.json']);
const target = backup.data.prompts.find(p => p.id === protocol.targetId);
const ownedParent = await fs.realpath(parent);
if ((await fs.readdir(ownedParent)).length) throw Error('Empty owned parent required');
const record = { kind: protocol.kind, release, profilePath: path.join(ownedParent, 'o108-dirty'), states: [], choices: [], errors: [], dialogs: [], blockedRequests: [] };
record.ownedProfile = record.profilePath;
await fs.writeFile(output, JSON.stringify(record) + '\n', { flag: 'wx', mode: 0o600 });
const deadline = Date.now() + protocol.limits.overallMs;
let context, manager, peer;
const watchdog = setTimeout(() => { record.expired = true; void context?.close().catch(() => {}); }, protocol.limits.overallMs);
async function save() {
  const bytes = JSON.stringify(record, null, 2) + '\n';
  if (Buffer.byteLength(bytes) > protocol.limits.rawBytes) throw Error('Raw cap; prior checkpoint retained');
  await fs.writeFile(output, bytes);
}
async function closeOwned() {
  if (!context) return;
  const owned = context;
  let timer;
  try {
    await Promise.race([owned.close(), new Promise((_, reject) => { timer = setTimeout(() => reject(Error('Owned close cap')), protocol.limits.closureMs); })]);
    if (owned.pages().length) throw Error('Owned pages remain');
    record.closed = true;
    context = undefined;
  } finally { clearTimeout(timer); }
}
async function snapshot(label) {
  await settle(manager);
  const state = { label, prompts: await send(peer, { type: 'PROMPTS_LIST' }), settings: await send(peer, { type: 'SETTINGS_GET' }), raw: await nativeSnapshot(peer), storage: await peer.evaluate(() => chrome.storage.local.get(null)) };
  state.peerGuard = await peer.evaluate(() => ({ intact: observerGuard.intact(), calls: [...observerGuard.calls] }));
  state.ui = await manager.evaluate(() => ({
    documentId: window.o108Document, url: location.href,
    fields: [...document.querySelectorAll('main input,main textarea,main select')].map(e => ({ label: e.getAttribute('aria-label'), value: e.value, checked: e.type === 'checkbox' ? e.checked : null })),
    title: document.querySelector('[aria-label="Prompt title"]')?.value,
    command: document.querySelector('[aria-label="Command"]')?.value,
    content: document.querySelector('[aria-label="Prompt content"]')?.value,
    unsaved: document.body.innerText.includes('Unsaved changes'), text: document.body.innerText,
    dialog: document.querySelector('dialog[open]')?.innerText ?? null,
    receipts: structuredClone(observerReceipts), gestures: structuredClone(observerGestures), reads: structuredClone(o108Reads),
    guard: { intact: observerGuard.intact(), calls: [...observerGuard.calls] }
  }));
  record.states.push(state);
  return state;
}
const mutations = state => state.ui.receipts.filter(r => !['PROMPTS_LIST', 'SETTINGS_GET'].includes(r.message.type));
const stateExact = (a, b) => equal(a.prompts, b.prompts) && equal(a.settings, b.settings) && equal(a.raw, b.raw) && equal(a.storage, b.storage);
const draftExact = (a, b) => a.ui.documentId === b.ui.documentId && a.ui.url === b.ui.url && equal(a.ui.fields, b.ui.fields) && b.ui.unsaved;
async function sampleTextSlice(locator, end = false) {
  const original = await locator.evaluate((element, { end, length }) => {
    const text = element.firstChild;
    if (!text || text.nodeType !== Node.TEXT_NODE || element.childNodes.length !== 1) throw Error('Expected actual plain-text alert');
    const total = text.length, start = end ? Math.max(0, total - length) : 0;
    const range = document.createRange();
    range.setStart(text, start); range.setEnd(text, Math.min(total, start + length));
    const box = element.getBoundingClientRect();
    const clip = { left: box.left + element.clientLeft, top: box.top + element.clientTop,
      right: box.left + element.clientLeft + element.clientWidth,
      bottom: box.top + element.clientTop + element.clientHeight };
    const rects = [...range.getClientRects()].filter(r => r.width > 0 && r.height > 0).map(r => {
      const hits = [0.08, 0.5, 0.92].map(fraction => {
        const top = document.elementFromPoint(r.left + r.width * fraction, r.top + r.height / 2);
        return Boolean(top && (top === element || element.contains(top)));
      });
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, hits };
    });
    const observed = { text: range.toString(), start, end: Math.min(total, start + length), rects, clip,
      viewport: { width: innerWidth, height: innerHeight }, scrollTop: element.scrollTop,
      scrollHeight: element.scrollHeight, clientHeight: element.clientHeight };
    range.detach();
    return observed;
  }, { end, length: protocol.longDiagnostic.sliceLength });
  const glyph = await locator.evaluate(sampleGlyphSlice, { start: original.start, end: original.end });
  return { ...original, glyph };
}
function sliceVisible(sample) {
  return glyphSliceCoverage(sample) && sample.glyph.rects.length > 0 && sample.glyph.rects.every(r =>
    r.left >= Math.max(0, sample.clip.left) - 1 && r.right <= Math.min(sample.viewport.width, sample.clip.right) + 1 &&
    r.top >= Math.max(0, sample.clip.top) - 1 && r.bottom <= Math.min(sample.viewport.height, sample.clip.bottom) + 1 &&
    r.hits.every(Boolean));
}
async function choose(name) {
  const file = path.join(path.dirname(output), name);
  await fs.writeFile(file, texts[name], { flag: 'wx', mode: 0o400 });
  const pending = manager.waitForEvent('filechooser', { timeout: protocol.limits.operationMs });
  await manager.getByRole('button', { name: 'Import backup', exact: true }).click();
  const chooser = await pending;
  const ownership = await chooser.element().evaluate(e => ({ tag: e.tagName, type: e.type, main: e.ownerDocument === document && window === top, connected: e.isConnected, url: e.ownerDocument.URL }));
  if (ownership.tag !== 'INPUT' || ownership.type !== 'file' || !ownership.main || !ownership.connected || ownership.url !== record.managerUrl) throw Error('File chooser owner mismatch');
  const count = await manager.evaluate(() => { window.o108Focus = document.activeElement; return o108Reads.length; });
  await chooser.setFiles(file);
  await manager.waitForFunction(count => o108Reads.length === count + 1 && o108Reads.at(-1).completedAt, count);
  record.choices.push({ name, sha256: sha(texts[name]), ownership });
}
try {
  const budget = remainingLaunchBudget({ now: Date.now(), caseDeadlineAt: deadline, overallDeadlineAt: deadline });
  if (!budget) throw Error('No launch budget');
  context = await chromium.launchPersistentContext(record.profilePath, { headless: true, executablePath: release.executable, timeout: budget, permissions: [], viewport: protocol.viewport, args: [`--disable-extensions-except=${release.dist}`, `--load-extension=${release.dist}`] });
  record.contextAssigned = true;
  await registerAndCheckLaunch(context, record, { now: Date.now, caseDeadlineAt: deadline, overallDeadlineAt: deadline, caseExpired: () => Boolean(record.expired), overallExpired: () => Boolean(record.expired) }, closeOwned);
  await installObservers(context);
  await context.addInitScript(() => {
    window.o108Document = crypto.randomUUID(); window.o108Reads = [];
    const native = File.prototype.text;
    File.prototype.text = function(...args) {
      const entry = { name: this.name, bytes: this.size, startedAt: Date.now() }; o108Reads.push(entry);
      return native.apply(this, args).then(text => { entry.text = text; entry.completedAt = Date.now(); return text; });
    };
  });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker', { timeout: 10000 });
  const origin = 'chrome-extension://' + new URL(worker.url()).host;
  record.managerUrl = origin + '/' + release.optionsPage;
  await context.route('**/*', route => { if (route.request().url().startsWith(origin + '/')) return route.continue(); record.blockedRequests.push(route.request().url()); return route.abort(); });
  async function page(name) {
    const tab = await context.newPage(); tab.setDefaultTimeout(protocol.limits.operationMs);
    tab.on('pageerror', error => record.errors.push({ name, error: String(error) }));
    tab.on('dialog', async dialog => { record.dialogs.push({ name, type: dialog.type(), message: dialog.message() }); await dialog.dismiss(); });
    await tab.goto(record.managerUrl); await tab.getByLabel('Prompt title', { exact: true }).waitFor();
    record[name + 'Guard'] = await guardPreflight(tab); return tab;
  }
  peer = await page('peer');
  await send(peer, { type: 'PROMPTS_REPLACE_ALL', prompts: backup.data.prompts });
  await send(peer, { type: 'SETTINGS_SAVE', settings: backup.data.settings });
  await peer.evaluate(text => chrome.storage.local.set({ 'promptdeck:last-pre-import-backup': text }), texts['earlier-recovery.json']);
  manager = await page('manager');
  await selectCommand(manager, target.command);
  await manager.waitForFunction(target => document.querySelector('[aria-label="Command"]')?.value === target.command.slice(1) && document.querySelector('[aria-label="Prompt title"]')?.value === target.title, target);
  await manager.getByLabel('Prompt content', { exact: true }).fill(protocol.draftBody);
  await manager.getByLabel('Changelog', { exact: true }).fill(protocol.draftNote);
  await settle(manager);
  record.authoredInputs = await manager.evaluate(() => structuredClone(observerGestures));
  await manager.evaluate(() => { window.observerReceipts = []; window.observerGestures = []; });
  record.before = await snapshot('dirty-before-file');
  const sorted = xs => [...xs].sort((a,b) => a.id.localeCompare(b.id));
  if (!record.before.ui.unsaved || record.before.ui.content !== protocol.draftBody ||
      record.before.ui.title !== target.title || record.before.ui.command !== target.command.slice(1) ||
      !record.before.ui.fields.some(field => field.label === 'Changelog' && field.value === protocol.draftNote) ||
      !equal(sorted(record.before.prompts), sorted(backup.data.prompts)) ||
      !equal(sorted(record.before.raw.prompts), sorted(expectedStoredPrompts(backup.data.prompts))) ||
      !equal(record.before.settings, backup.data.settings) ||
      record.before.storage['promptdeck:last-pre-import-backup'] !== texts['earlier-recovery.json']) throw Error('Exact populated dirty setup mismatch');
  await save();
  await choose('malformed.json');
  const alert = manager.getByRole('alert').filter({ hasText: protocol.expectedError });
  await alert.waitFor();
  const errorText = alert;
  record.alertText = (await errorText.innerText()).trim();
  record.notice = await errorText.evaluate(sampleNotice);
  record.focusUnchanged = await manager.evaluate(() => document.activeElement === o108Focus);
  const dismiss = alert.locator('..').getByRole('button', { name: 'Dismiss', exact: true });
  record.dismiss = await dismiss.evaluate(sampleNotice);
  const session = await context.newCDPSession(manager);
  try {
    const tree = await session.send('DOM.getDocument');
    const result = await session.send('DOM.querySelector', { nodeId: tree.root.nodeId, selector: '[role="alert"]' });
    const { node } = await session.send('DOM.describeNode', { nodeId: result.nodeId });
    const ax = await session.send('Accessibility.getPartialAXTree', { backendNodeId: node.backendNodeId, fetchRelatives: false });
    record.alertAX = ax.nodes.filter(n => n.backendDOMNodeId === node.backendNodeId).map(n => ({ ignored: n.ignored, role: n.role?.value, name: n.name?.value }));
  } finally { await session.detach(); }
  record.refused = await snapshot('exact-current-alert-dirty');
  await manager.screenshot({ path: output.replace(/\.json$/, '') + '-refusal.png' });
  await dismiss.click(); await alert.waitFor({ state: 'detached' });
  record.dismissed = await snapshot('dismissed-draft-retained');
  await choose('populated-o105.json');
  await manager.locator('dialog[open]').waitFor();
  record.preview = await snapshot('same-valid-O105-preview');
  await manager.locator('dialog[open]').getByRole('button', { name: 'Cancel', exact: true }).first().click();
  await manager.locator('dialog[open]').waitFor({ state: 'detached' });
  record.cancelled = await snapshot('cancel-valid-preview-draft-retained');
  await choose('multi-detail.json');
  const longAlert = manager.getByRole('alert').filter({ hasText: protocol.longDiagnostic.expectedText });
  await longAlert.waitFor();
  record.longText = (await longAlert.innerText()).trim();
  record.longInitial = await sampleTextSlice(longAlert);
  const longDismiss = longAlert.locator('..').getByRole('button', { name: 'Dismiss', exact: true });
  record.longDismiss = await longDismiss.evaluate(sampleNotice);
  record.longRefused = await snapshot('long-diagnostic-initial-slice-dirty');
  await manager.screenshot({ path: output.replace(/\.json$/, '') + '-long-initial.png' });
  await longAlert.evaluate(element => { element.scrollTop = element.scrollHeight; });
  await settle(manager);
  record.longEnd = await sampleTextSlice(longAlert, true);
  record.longScrolled = await snapshot('long-diagnostic-end-reachable-dirty');
  await manager.screenshot({ path: output.replace(/\.json$/, '') + '-long-end.png' });
  await longDismiss.click(); await longAlert.waitFor({ state: 'detached' });
  record.longDismissed = await snapshot('long-diagnostic-dismissed-draft-retained');
  const states = [record.refused, record.dismissed, record.preview, record.cancelled, record.longRefused, record.longScrolled, record.longDismissed];
  record.checks = {
    exactAlert: record.alertText === protocol.expectedError && noticeVisible(record.notice) && noticeVisible(record.dismiss) && record.alertAX.some(n => !n.ignored && n.role === 'alert'),
    noFocusJump: record.focusUnchanged,
    trustedDirtyInput: record.authoredInputs.some(e => e.type === 'input' && e.trusted),
    deliberateDismiss: record.cancelled.ui.gestures.filter(e => e.type === 'click' && e.trusted && e.label?.trim() === 'Dismiss').length === 1,
    deliberateCancel: record.cancelled.ui.gestures.filter(e => e.type === 'click' && e.trusted && e.label?.trim() === 'Cancel').length === 1,
    noRefusalPreview: !record.refused.ui.dialog,
    completeDraftPreserved: states.every(s => draftExact(record.before, s)),
    exactAllData: states.every(s => stateExact(record.before, s)),
    noMutations: [record.before, ...states].every(s => mutations(s).length === 0),
    exactTwoFiles: record.cancelled.ui.reads.length === 2 && record.cancelled.ui.reads.every((r,i) => r.text === texts[i ? 'populated-o105.json' : 'malformed.json'] && r.name === (i ? 'populated-o105.json' : 'malformed.json') && r.bytes === Buffer.byteLength(r.text) && r.completedAt >= r.startedAt),
    validPreview: Boolean(record.preview.ui.dialog?.includes('populated-o105.json')) && !record.preview.ui.text.includes(protocol.expectedError),
    dismissedAndCancelled: !record.dismissed.ui.text.includes(protocol.expectedError) && !record.cancelled.ui.dialog && !record.cancelled.ui.text.includes(protocol.expectedError),
    guards: [record.before, ...states].every(s => s.ui.guard.intact && !s.ui.guard.calls.length && s.peerGuard.intact && !s.peerGuard.calls.length),
    longExactText: record.longText === protocol.longDiagnostic.expectedText,
    longInitialReachable: sliceVisible(record.longInitial) && record.longInitial.text === record.longText.slice(0, protocol.longDiagnostic.sliceLength),
    longScrollable: record.longInitial.scrollHeight > record.longInitial.clientHeight && record.longInitial.scrollTop === 0,
    longEndReachable: sliceVisible(record.longEnd) && record.longEnd.scrollTop > 0 && record.longEnd.text === record.longText.slice(-protocol.longDiagnostic.sliceLength),
    longDismissReachable: noticeVisible(record.longDismiss),
    longNoPreview: !record.longRefused.ui.dialog && !record.longScrolled.ui.dialog,
    longDeliberateDismiss: record.longDismissed.ui.gestures.filter(e => e.type === 'click' && e.trusted && e.label?.trim() === 'Dismiss').length === 2 && !record.longDismissed.ui.text.includes(record.longText),
    exactThirdFile: record.longDismissed.ui.reads.length === 3 && record.longDismissed.ui.reads[2].name === 'multi-detail.json' && record.longDismissed.ui.reads[2].text === texts['multi-detail.json'] && record.longDismissed.ui.reads[2].bytes === Buffer.byteLength(texts['multi-detail.json']) && record.longDismissed.ui.reads[2].completedAt >= record.longDismissed.ui.reads[2].startedAt,
    noErrors: !record.errors.length && !record.dialogs.length && !record.blockedRequests.length
  };
} catch (error) {
  record.failure = String(error.stack ?? error);
  if (manager && peer && context) try { record.firstFault = await snapshot('first-fault'); } catch (fault) { record.snapshotFailure = String(fault); }
} finally {
  clearTimeout(watchdog);
  try { await closeOwned(); } catch (error) { record.cleanupError = String(error); }
  if (!context && record.closed && record.closeEvent) { await fs.rm(record.profilePath, { recursive: true, force: true }); record.profileRemoved = true; }
  record.finalizedAt = Date.now(); record.expired ||= record.finalizedAt >= deadline;
  record.passed = !record.failure && !record.cleanupError && !record.expired && record.contextAssigned && record.closed && record.closeEvent && record.profileRemoved && record.checks && Object.values(record.checks).every(Boolean);
  await save();
}
console.log(JSON.stringify({ passed: record.passed, checks: record.checks, failure: record.failure }));
