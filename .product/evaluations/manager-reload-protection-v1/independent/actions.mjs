import assert from 'node:assert/strict';
import { isDeepStrictEqual as equal } from 'node:util';
import { capture, mutationReceipts, expectedProbe } from './probe.mjs';
import { exactData, editorIdentity, savedEvolution } from '../../manager-dirty-reload-v1/gates.mjs';
import { guardPreflight, selectCommand, send, settle } from '../../dirty-saved-new-discovery-v1/helpers.mjs';

export function installHeldSave({ holdMs }) {
  window.reloadTrustedInputs = [];
  document.addEventListener('input', event => {
    if (event.isTrusted) window.reloadTrustedInputs.push({ at: Date.now(), label: event.target.getAttribute?.('aria-label'), value: event.target.value });
  }, true);
  window.reloadSaveGate = { enabled: false, held: false, released: false, expired: false };
  const native = chrome.runtime.sendMessage.bind(chrome.runtime);
  chrome.runtime.sendMessage = (message, ...args) => {
    const receive = (reply, deliver) => {
      const gate = window.reloadSaveGate;
      if (message.type !== 'PROMPTS_SAVE' || !reply?.ok || !gate.enabled || gate.held) return deliver(reply);
      gate.held = true; gate.receivedAt = Date.now();
      gate.message = structuredClone(message); gate.reply = structuredClone(reply);
      const timer = setTimeout(() => { gate.expired = true; gate.release(); }, holdMs);
      gate.release = () => {
        if (gate.released) return;
        gate.released = true; gate.releasedAt = Date.now(); clearTimeout(timer); deliver(reply);
      };
    };
    if (typeof args.at(-1) === 'function') {
      const callback = args.pop(); return native(message, ...args, reply => receive(reply, callback));
    }
    return new Promise((resolve, reject) => native(message, ...args).then(reply => receive(reply, resolve), reject));
  };
}
export async function prepareCase({ kind, page, context, record, spec, library, target, origin, release, expected, attemptHeldReload }) {
  const body = page.getByLabel('Prompt content', { exact: true });
  const note = page.getByLabel('Changelog', { exact: true });
  record.currentTarget = target;
  let deletionPeer;
  if (kind === 'calibration') {
    await page.evaluate(() => window.addEventListener('beforeunload', event => { event.preventDefault(); event.returnValue = ''; }));
    record.syntheticCalibrationOnly = true;
  } else if (kind === 'edit-revert') {
    await body.fill(spec.draft); await settle(page);
    record.authored = await capture(page, target.id);
    assert(record.authored.document.unsaved && record.authored.editor.body === spec.draft);
    await body.fill(target.body); await settle(page);
    record.reverted = await capture(page, target.id);
    assert(record.reverted.document.saved && !record.reverted.document.unsaved && equal(record.initial.document.fields, record.reverted.document.fields));
  } else if (kind === 'dirty-switch') {
    await body.fill(spec.draft); await settle(page);
    record.authored = await capture(page, target.id);
    assert(record.authored.document.unsaved && record.authored.editor.body === spec.draft);
    record.phase = 'authorised-switch';
    const other = library.find(p => p.id !== target.id);
    await selectCommand(page, other.command); await settle(page);
    record.switched = await capture(page, target.id);
    assert(editorIdentity(record.switched, other, [other.body]) && record.switched.document.saved && !record.switched.document.unsaved);
    assert.equal(record.dialogs.filter(d => d.classification === 'exact-in-page-discard').length, 1);
    record.currentTarget = other;
  } else if (kind === 'untouched-new' || kind === 'edited-new') {
    await page.getByRole('button', { name: 'New prompt', exact: true }).click();
    await page.locator('[data-pd-editor-new]').waitFor(); await settle(page);
    record.newBaseline = await capture(page, target.id);
    assert(record.newBaseline.form.newDraft && record.newBaseline.editor.body === '' && record.newBaseline.editor.command === 'new-prompt');
    assert(equal(record.initial.prompts, record.newBaseline.prompts) && mutationReceipts(record.newBaseline).length === 0);
    if (kind === 'edited-new') {
      await page.getByLabel('Prompt title', { exact: true }).fill('Authored local New Iris');
      await body.fill(spec.draft); await note.fill(spec.laterNote); await settle(page);
      record.authored = await capture(page, target.id);
      assert(record.authored.document.unsaved && record.authored.form.newDraft && record.authored.editor.body === spec.draft && record.authored.editor.title === 'Authored local New Iris');
    }
  } else if (kind === 'rail-only' || kind === 'rail-revert') {
    await page.getByRole('button', { name: 'Set v1 as default version', exact: true }).click(); await settle(page);
    record.railChanged = await capture(page, target.id);
    assert(record.railChanged.document.unsaved && record.railChanged.editor.body === target.versions[0].content);
    assert(record.railChanged.form.versionRail !== record.initial.form.versionRail);
    assert(!record.railChanged.editor.gestures.some(e => e.type === 'input'));
    if (kind === 'rail-revert') {
      await page.getByRole('button', { name: 'Set v2 as default version', exact: true }).click(); await settle(page);
      record.reverted = await capture(page, target.id);
      assert(record.reverted.document.saved && !record.reverted.document.unsaved && equal(record.reverted.document.fields, record.initial.document.fields));
      assert.equal(record.reverted.form.versionRail, record.initial.form.versionRail);
    }
  } else if (kind === 'held-save-later-input') {
    await body.fill(spec.draft); await note.fill(spec.note);
    await page.evaluate(() => { window.reloadSaveGate.enabled = true; });
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await page.waitForFunction(() => reloadSaveGate.held && !reloadSaveGate.released);
    record.committedWhileHeld = await capture(page, target.id);
    const gate = record.committedWhileHeld.form.saveGate;
    const saved = record.committedWhileHeld.prompts.find(p => p.id === target.id);
    assert(gate.reply.ok && equal(gate.reply.data, saved) && savedEvolution(target, saved, spec));
    assert(equal(gate.message.expectedPrompt, target) && gate.message.content === spec.draft &&
      gate.message.changelog === spec.note && gate.message.minorEdit === false && gate.message.prompt.id === target.id);
    assert(exactData(record.committedWhileHeld.fingerprints, await expectedProbe(record.committedWhileHeld.prompts, target.id, target.id)));
    assert.equal(mutationReceipts(record.committedWhileHeld).length, 1);
    assert(gate.held && !gate.released && !gate.expired);
    await body.fill(spec.laterDraft); await note.fill(spec.laterNote); await settle(page);
    record.laterWhileHeld = await capture(page, target.id);
    assert(record.laterWhileHeld.editor.body === spec.laterDraft && !record.laterWhileHeld.form.saveGate.released);
    assert(record.laterWhileHeld.form.trustedInputs.some(e => e.label === 'Prompt content' && e.value === spec.laterDraft && e.at >= gate.receivedAt));
    if (release.heldStayBeforeAck === true) {
      record.beforeReload = record.laterWhileHeld;
      await attemptHeldReload();
      record.heldStay = { disposition: record.disposition, afterAction: record.afterAction,
        dialogs: record.dialogs.filter(d => d.phase === 'reload-held'), before: record.laterWhileHeld,
        after: await capture(page, target.id) };
      assert.equal(record.heldStay.disposition, 'cancelled-known-warning');
      assert(equal(record.heldStay.before.document.fields, record.heldStay.after.document.fields));
      assert(equal(record.heldStay.before.form.controls, record.heldStay.after.form.controls));
      assert(equal(record.heldStay.before.prompts, record.heldStay.after.prompts));
      assert(record.heldStay.after.form.saveGate.held && !record.heldStay.after.form.saveGate.released && !record.heldStay.after.form.saveGate.expired);
    }
    await page.evaluate(() => { reloadSaveGate.release(); });
    await page.waitForFunction(() => reloadSaveGate.released && [...document.querySelectorAll('button')].some(b => b.textContent.trim() === 'Save' && !b.disabled));
    await settle(page);
    record.acknowledgedLaterDraft = await capture(page, target.id);
    assert(!record.acknowledgedLaterDraft.form.saveGate.expired && record.acknowledgedLaterDraft.document.unsaved);
    assert(record.acknowledgedLaterDraft.editor.body === spec.laterDraft && record.acknowledgedLaterDraft.document.fields.Changelog === spec.laterNote);
    assert(equal(record.acknowledgedLaterDraft.prompts, record.committedWhileHeld.prompts));
    assert.equal(mutationReceipts(record.acknowledgedLaterDraft).length, 1);
    record.expectedBefore = await expectedProbe(record.acknowledgedLaterDraft.prompts, target.id, target.id);
    record.savedRecord = saved;
  } else if (kind === 'externally-deleted-dirty') {
    await body.fill(spec.draft); await note.fill(spec.laterNote); await settle(page);
    record.authored = await capture(page, target.id);
    const peer = deletionPeer = await context.newPage(); peer.setDefaultTimeout(5000);
    peer.on('pageerror', e => record.errors.push('peer:' + String(e)));
    peer.on('dialog', async d => { record.dialogs.push({ phase: 'peer-unexpected', type: d.type(), message: d.message(), classification: 'unknown' }); await d.dismiss(); });
    await peer.goto(origin + '/' + release.optionsPage);
    await peer.getByLabel('Prompt title', { exact: true }).waitFor();
    record.peerGuard = await guardPreflight(peer);
    await peer.evaluate(() => { window.observerReceipts = []; });
    await send(peer, { type: 'PROMPTS_DELETE', id: target.id });
    record.externalDelete = await peer.evaluate(() => structuredClone(window.observerReceipts));
    record.peerAfterDeleteGuard = await peer.evaluate(() => ({ intact: observerGuard.intact(), calls: [...observerGuard.calls] }));
    assert(record.peerAfterDeleteGuard.intact && record.peerAfterDeleteGuard.calls.length === 0);
    assert.equal(record.externalDelete.filter(r => r.message.type === 'PROMPTS_DELETE' && r.reply?.ok).length, 1);
    await page.locator('[data-pd-editor-deleted]').waitFor(); await settle(page);
    record.retainedDeleted = await capture(page, target.id);
    assert(record.retainedDeleted.form.retainedDeleted && record.retainedDeleted.editor.body === spec.draft);
    assert(equal(record.retainedDeleted.document.fields, record.authored.document.fields));
    assert(equal(record.retainedDeleted.prompts, library.filter(p => p.id !== target.id)));
    record.expectedBefore = await expectedProbe(record.retainedDeleted.prompts, target.id);
  } else throw Error('Unregistered independent case');
  record.phase = 'prepared';
  record.beforeReload = await capture(page, target.id);
  assert(record.beforeReload.document.sticky);
  assert(exactData(record.beforeReload.fingerprints, record.expectedBefore ?? expected));
  if (kind !== 'held-save-later-input' && kind !== 'externally-deleted-dirty') {
    assert(equal(record.beforeReload.prompts, record.initial.prompts));
    assert(equal(record.beforeReload.settings, record.initial.settings) && equal(record.beforeReload.storage, record.initial.storage));
    assert.equal(mutationReceipts(record.beforeReload).length, 0);
  }
  return { deletionPeer };
}
