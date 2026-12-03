// Prospective preparation only. A named freeze and exact accepted runtime release are mandatory.
import fs from 'node:fs/promises';
import path from 'node:path';
import { isDeepStrictEqual as equal } from 'node:util';
import { chromium } from 'playwright-core';
import { released } from './release.mjs';
import { evaluateArm } from './gates.mjs';
import { setupChecks, expectedPreviewPlan, safetyKey } from '../backup-validation-refusal-discovery-v1/gates.mjs';
import { sha } from '../popup-library-readiness-discovery-v1/preflight.mjs';
import { nativeSnapshot } from '../popup-library-readiness-discovery-v1/native-observer.mjs';
import { remainingLaunchBudget, registerAndCheckLaunch } from '../popup-library-readiness-discovery-v1/launch-budget.mjs';
import { installObservers, guardPreflight, send, settle } from '../dirty-saved-new-discovery-v1/helpers.mjs';
const [releasePath, output, profileParent] = process.argv.slice(2);
if (!output || !profileParent) throw Error('RELEASE_JSON NEW_JSON OWNED_PROFILE_PARENT required');
const release = await released(releasePath, 'browser');
const preflightBytes = await fs.readFile(release.offlineReceiptPath);
if (sha(preflightBytes) !== release.offlineReceiptSha256) throw Error('Exact prior offline preflight receipt required');
const offline = JSON.parse(preflightBytes);
if (offline.outcome !== 'pass' || offline.cases.length !== 5 || offline.release.revision !== release.revision ||
  JSON.stringify(offline.release.observerHashes) !== JSON.stringify(release.observerHashes)) throw Error('Matching successful source preflight required');
const fixtureBytes = await fs.readFile(new URL('./fixtures.json', import.meta.url));
const fixtures = JSON.parse(fixtureBytes);
const protocol = JSON.parse(await fs.readFile(new URL('./protocol.json', import.meta.url)));
const earlierRecovery = await fs.readFile(new URL('./earlier-recovery.json', import.meta.url), 'utf8');
const ownedParent = await fs.realpath(profileParent);
if ((await fs.readdir(ownedParent)).length) throw Error('Owned profile parent must be empty');
const reserved = await fs.open(output, 'wx', 0o600); await reserved.close();
const temporary = await fs.mkdtemp(path.join(ownedParent, 'pd098-fixed-'));
const report = { kind: protocol.kind, release, fixtureSha256: sha(fixtureBytes), offlineReceiptSha256: sha(preflightBytes), cases: [], cleanup: {} };
const deadlineAt = Date.now() + protocol.limits.overallMs;
let context, current, overallExpired = false;
const watchdog = setTimeout(() => { overallExpired = true; void context?.close().catch(() => {}); }, protocol.limits.overallMs);
async function save() {
  const bytes = JSON.stringify(report, null, 2) + '\n';
  if (Buffer.byteLength(bytes) > protocol.limits.rawBytes) throw Error('Raw output cap');
  await fs.writeFile(output, bytes);
}
async function closeOwned() {
  if (!context) return;
  const owned = context; let timer;
  try {
    await Promise.race([owned.close(), new Promise((_, reject) => { timer = setTimeout(() => reject(Error('Owned close cap')), protocol.limits.closureMs); })]);
    if (owned.pages().length) throw Error('Owned pages remain');
    context = undefined; current.closed = true;
  } finally { clearTimeout(timer); }
}
async function snapshot(manager, peer, label) {
  return { label, prompts: await send(peer, { type: 'PROMPTS_LIST' }), settings: await send(peer, { type: 'SETTINGS_GET' }),
    raw: await nativeSnapshot(peer), storage: await peer.evaluate(key => chrome.storage.local.get([key, 'promptdeck.settings']), safetyKey),
    ui: await manager.evaluate(() => ({ text: document.body.innerText,
      dialog: document.querySelector('dialog[open]')?.innerText ?? null,
      receipts: structuredClone(window.observerReceipts), gestures: structuredClone(window.observerGestures),
      guard: { intact: window.observerGuard.intact(), calls: [...window.observerGuard.calls] },
      review: (() => {
        const dialog = document.querySelector('dialog[open]');
        const apply = [...(dialog?.querySelectorAll('button') ?? [])].find(e => e.textContent.trim() === 'Apply import');
        const rect = e => { const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height }; };
        return { sameNode: Boolean(dialog && dialog === window.fixedReviewNode),
          focusInside: Boolean(dialog?.contains(document.activeElement)),
          applyEnabled: Boolean(apply && !apply.disabled), viewport: { width: innerWidth, height: innerHeight },
          notices: [...(dialog?.querySelectorAll('[role="status"],[role="alert"]') ?? [])].map(e => {
            const b = e.getBoundingClientRect();
            const range = document.createRange();
            range.selectNodeContents(e);
            const textRects = [...range.getClientRects()].map(b => ({ x: b.x, y: b.y, width: b.width, height: b.height }));
            const clippingBounds = [];
            for (let ancestor = e; ancestor; ancestor = ancestor.parentElement) {
              const style = getComputedStyle(ancestor);
              const clipX = ancestor === e || ancestor === dialog || /hidden|clip|scroll|auto/.test(style.overflowX);
              const clipY = ancestor === e || ancestor === dialog || /hidden|clip|scroll|auto/.test(style.overflowY);
              if (clipX || clipY) {
                const a = ancestor.getBoundingClientRect();
                clippingBounds.push({ owner: ancestor === dialog ? 'active-dialog' : ancestor === e ? 'notice' : ancestor.tagName,
                  clipX, clipY, x: a.x + ancestor.clientLeft, y: a.y + ancestor.clientTop,
                  width: ancestor.clientWidth, height: ancestor.clientHeight });
              }
              if (ancestor === dialog) break;
            }
            const hit = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
            return { role: e.getAttribute('role'), text: e.textContent, rect: rect(e),
              textRects, clippingBounds, clientWidth: e.clientWidth, clientHeight: e.clientHeight,
              scrollWidth: e.scrollWidth, scrollHeight: e.scrollHeight,
              focus: document.activeElement === e, hitOwned: hit === e || e.contains(hit) };
          }) };
      })() })) };
}
try {
  for (const arm of fixtures.cases) {
    if (overallExpired || Date.now() >= deadlineAt) throw Error('Overall cap reached');
    const record = current = { id: arm.id, states: [], blockedRequests: [], errors: [], dialogs: [] };
    report.cases.push(record);
    const bytes = await fs.readFile(new URL(arm.file, import.meta.url));
    if (sha(bytes) !== fixtures.files[arm.file]) throw Error('Frozen input bytes changed');
    record.fileSha256 = sha(bytes);
    const directory = path.join(temporary, arm.id);
    Object.defineProperty(record, 'profilePath', { value: path.join(directory, 'profile'), enumerable: true });
    record.ownedDirectory = directory;
    await fs.mkdir(directory);
    const caseDeadlineAt = Date.now() + protocol.limits.caseMs;
    const caseTimer = setTimeout(() => { record.caseExpired = true; void context?.close().catch(() => {}); }, protocol.limits.caseMs);
    let manager, peer;
    try {
      await save();
      const budget = remainingLaunchBudget({ now: Date.now(), caseDeadlineAt, overallDeadlineAt: deadlineAt });
      if (!budget) throw Error('No launch budget');
      record.launchStartedAt = Date.now();
      context = await chromium.launchPersistentContext(record.profilePath, {
        headless: true, executablePath: release.executable, timeout: budget, permissions: [], viewport: { width: 1280, height: 900 },
        args: [`--disable-extensions-except=${release.dist}`, `--load-extension=${release.dist}`]
      });
      record.contextAssigned = true;
      await registerAndCheckLaunch(context, record, { now: Date.now, caseDeadlineAt, overallDeadlineAt: deadlineAt,
        caseExpired: () => Boolean(record.caseExpired), overallExpired: () => overallExpired }, closeOwned);
      await installObservers(context);
      const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker', { timeout: 10000 });
      const origin = 'chrome-extension://' + new URL(worker.url()).host;
      await context.route('**/*', route => {
        if (route.request().url().startsWith(origin + '/')) return route.continue();
        record.blockedRequests.push(route.request().url()); return route.abort();
      });
      async function page(name) {
        const tab = await context.newPage(); tab.setDefaultTimeout(protocol.limits.operationMs);
        tab.on('pageerror', error => record.errors.push({ name, error: String(error) }));
        tab.on('dialog', async dialog => { record.dialogs.push({ name, type: dialog.type(), message: dialog.message() }); await dialog.dismiss(); });
        await tab.goto(origin + '/' + release.optionsPage);
        await tab.getByLabel('Prompt title', { exact: true }).waitFor();
        record[name + 'Guard'] = await guardPreflight(tab); return tab;
      }
      peer = await page('peer');
      await send(peer, { type: 'PROMPTS_LIST' });
      await send(peer, { type: 'PROMPTS_REPLACE_ALL', prompts: [fixtures.incumbent] });
      await send(peer, { type: 'SETTINGS_SAVE', settings: fixtures.settings });
      await peer.evaluate(({ key, value }) => chrome.storage.local.set({ [key]: value }), { key: safetyKey, value: earlierRecovery });
      manager = await page('importer');
      await manager.waitForFunction(title => document.querySelector('[aria-label="Prompt title"]')?.value === title, fixtures.incumbent.title);
      record.before = await snapshot(manager, peer, 'common-before'); record.states.push(record.before);
      record.setupChecks = setupChecks(fixtures, record.before, earlierRecovery);
      if (!Object.values(record.setupChecks).every(Boolean)) throw Error('Exact common setup mismatch; file and Apply not attempted');
      await manager.evaluate(() => {
        window.observerReceipts = []; window.observerGestures = []; window.refusalFileReads = [];
        const native = File.prototype.text;
        File.prototype.text = function (...args) {
          const entry = { name: this.name, bytes: this.size, startedAt: Date.now() }; window.refusalFileReads.push(entry);
          return native.apply(this, args).then(text => { entry.completedAt = Date.now(); entry.text = text; return text; }, error => { entry.error = String(error); throw error; });
        };
      });
      await manager.locator('input[type="file"]').setInputFiles({ name: arm.file, mimeType: 'application/json', buffer: bytes });
      await manager.waitForFunction(() => window.refusalFileReads.some(item => item.completedAt || item.error));
      await manager.locator('dialog[open]').waitFor(); record.previewVisible = true;
      await manager.getByRole('button', { name: arm.mode === 'merge-safe' ? /^Merge safely/ : /^Merge and update/ }).click();
      await settle(manager);
      const preview = await manager.evaluate(() => {
        const dialog = document.querySelector('dialog[open]');
        const selected = [...dialog.querySelectorAll('button')].find(button => button.classList.contains('ring-4'));
        const counts = Object.fromEntries(['new prompts', 'unchanged', 'version merges', 'conflicts'].map(label => {
          const node = [...dialog.querySelectorAll('div')].find(item => item.childElementCount === 0 && item.textContent === label);
          return [label, Number(node?.parentElement?.firstElementChild?.textContent)];
        }));
        const settings = [...dialog.querySelectorAll('dt')].find(node => node.textContent === 'Settings')?.nextElementSibling?.textContent;
        return { modeTitle: selected?.querySelector('strong')?.textContent, counts, settings, text: dialog.innerText };
      });
      record.preview = preview;
      record.previewMode = preview.modeTitle === 'Merge safely' ? 'merge-safe' : preview.modeTitle === 'Merge and update' ? 'merge-update' : null;
      record.previewPlan = { newPrompts: preview.counts['new prompts'], unchanged: preview.counts.unchanged,
        versionMerges: preview.counts['version merges'], conflicts: preview.counts.conflicts, settings: preview.settings };
      record.fileReads = await manager.evaluate(() => structuredClone(window.refusalFileReads));
      record.previewState = await snapshot(manager, peer, 'exact-preview'); record.states.push(record.previewState);
      record.preApplyChecks = { ...setupChecks(fixtures, record.previewState, earlierRecovery),
        exactModeAndPlan: record.previewMode === arm.mode && equal(record.previewPlan, expectedPreviewPlan(arm)),
        exactCompletedFile: record.fileReads.length === 1 && record.fileReads[0].text === bytes.toString('utf8') &&
          record.fileReads[0].bytes === bytes.length && !record.fileReads[0].error && Number.isFinite(record.fileReads[0].completedAt) };
      if (!Object.values(record.preApplyChecks).every(Boolean)) throw Error('Exact preview/input mismatch; Apply not attempted');
      await manager.evaluate(() => {
        window.fixedReviewNode = document.querySelector('dialog[open]');
        window.fixedReviewTextBeforeApply = window.fixedReviewNode.innerText;
      });
      record.applyStartedAt = Date.now();
      await manager.getByRole('button', { name: 'Apply import', exact: true }).click();
      await manager.waitForFunction(() => {
        const dialog = document.querySelector('dialog[open]');
        const reply = window.observerReceipts.some(item => item.message.type === 'PROMPTS_REPLACE_ALL' && Object.hasOwn(item, 'reply'));
        if (reply && !dialog) return true;
        const apply = [...(dialog?.querySelectorAll('button') ?? [])].find(e => e.textContent.trim() === 'Apply import');
        return dialog === window.fixedReviewNode && dialog?.innerText !== window.fixedReviewTextBeforeApply &&
          Boolean(apply && !apply.disabled) && dialog.getAttribute('aria-busy') !== 'true';
      });
      await settle(manager);
      const cdp = await context.newCDPSession(manager);
      const documentNode = await cdp.send('DOM.getDocument', { depth: 0 });
      const noticeNodes = await cdp.send('DOM.querySelectorAll', {
        nodeId: documentNode.root.nodeId,
        selector: 'dialog[open] [role="status"], dialog[open] [role="alert"]'
      });
      record.noticeNodeBindings = [];
      for (const nodeId of noticeNodes.nodeIds) {
        const described = await cdp.send('DOM.describeNode', { nodeId });
        const resolved = await cdp.send('DOM.resolveNode', { nodeId });
        const identity = await cdp.send('Runtime.callFunctionOn', {
          objectId: resolved.object.objectId, returnByValue: true,
          functionDeclaration: `function () { return { role: this.getAttribute('role'), text: this.textContent,
            connected: this.isConnected, sameReview: this.closest('dialog[open]') === window.fixedReviewNode }; }`
        });
        record.noticeNodeBindings.push({ backendNodeId: described.node.backendNodeId, ...identity.result.value });
        await cdp.send('Runtime.releaseObject', { objectId: resolved.object.objectId });
      }
      const ax = await cdp.send('Accessibility.getFullAXTree');
      record.outcomeAX = ax.nodes.filter(n => !n.ignored).map(n => ({
        role: n.role?.value, name: n.name?.value, backendNodeId: n.backendDOMNodeId
      }));
      await cdp.detach();
      record.after = await snapshot(manager, peer, 'first-settled-outcome'); record.afterAt = Date.now(); record.states.push(record.after);
      const screenshot = output.replace(/\.json$/, '') + '-' + arm.id + '.png';
      const imageReservation = await fs.open(screenshot, 'wx', 0o600); await imageReservation.close();
      await manager.screenshot({ path: screenshot }); record.screenshot = screenshot;
    } catch (error) {
      record.failure = String(error.stack ?? error);
      if (manager && peer && context) try { record.states.push(await snapshot(manager, peer, 'first-fault-state')); }
      catch (fault) { record.faultSnapshotError = String(fault); }
    } finally {
      clearTimeout(caseTimer);
      try { await closeOwned(); } catch (error) { record.cleanupError = String(error); }
      if (record.contextAssigned && record.closed && record.closeEvent && !context) {
        await fs.rm(directory, { recursive: true, force: true }); record.profileRemoved = true;
      } else {
        record.profilePreservedForExternalPostPidQuiescence = true;
      }
      record.caseExpired ||= Date.now() >= caseDeadlineAt;
      record.overallExpired = overallExpired || Date.now() >= deadlineAt;
      record.assessment = evaluateArm({ fixtures, arm, record, fileText: bytes.toString('utf8'), earlierRecovery });
      await save();
    }
    if (record.failure || !record.assessment.observationValid) throw Error('First incomplete observation retained; no subsequent arm or retry: ' + arm.id);
    // Preserve all complete three-case observations even when product gates fail.
  }
  if (!report.outcome) report.outcome = 'three-valid-observations';
} catch (error) { report.outcome = 'inconclusive-first-sequence-stopped'; report.sequenceFailure = String(error.stack ?? error); process.exitCode = 1; }
finally {
  clearTimeout(watchdog);
  try { await closeOwned(); } catch (error) { report.cleanup.error = String(error); report.outcome = 'inconclusive-cleanup'; process.exitCode = 1; }
  const pending = report.cases.filter(record => record.profilePath && !record.profileRemoved).map(record => record.profilePath);
  if (!context && pending.length === 0) { await fs.rm(temporary, { recursive: true, force: true }); report.cleanup.ownedProfilesRemoved = true; }
  else { report.cleanup.preservedRoot = temporary; report.cleanup.externalPostPidQuiescencePaths = pending; }
  if (overallExpired || Date.now() >= deadlineAt) { report.outcome = 'inconclusive-overall-cap'; process.exitCode = 1; }
  await save();
}
console.log(JSON.stringify({ outcome: report.outcome, cases: report.cases.map(item => ({ id: item.id, valid: item.assessment?.observationValid, unconfirmedWording: item.assessment?.unconfirmedWordingObserved })), cleanup: report.cleanup }));
