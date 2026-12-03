import { isDeepStrictEqual as equal } from 'node:util';
import { mutationReceipts } from './probe.mjs';
import { exactData } from '../../manager-dirty-reload-v1/gates.mjs';
export function assess(record, protocol) {
  const before = record.beforeReload, after = record.afterReload;
  const dialogs = record.dialogs.filter(d => d.phase === 'reload');
  const knownWarning = dialogs.length === 1 && dialogs[0].type === 'beforeunload' && dialogs[0].handled && dialogs[0].policy === 'dismiss';
  const same = before?.document.id === after?.document.id;
  const expectedWarning = protocol.warnCases.includes(record.kind);
  const unchanged = Boolean(before && after && equal(before.prompts, after.prompts) &&
    equal(before.native, after.native) && equal(before.settings, after.settings) && equal(before.storage, after.storage) &&
    exactData(after.fingerprints, before.fingerprints));
  const guarded = [record.initial, before, after].every(s => s?.editor.guard.intact && !s.editor.guard.calls.length);
  const common = {
    preconditionReached: record.preconditionsVerified === true,
    stickyTrustedActivation: before?.document.sticky === true && before.editor.gestures.some(e => e.type === 'click' && e.trusted),
    typedDialogAndNavigation: record.boundaryAction?.checks && Object.values(record.boundaryAction.checks).every(value => value === true) && (record.disposition === 'cancelled-known-warning' || record.disposition === 'new-document'),
    sameUrl: record.afterAction?.url === before?.document.url,
    noUnknownDialog: record.dialogs.every(d => d.classification !== 'unknown' && d.handled && !d.error),
    exactDurableState: unchanged,
    zeroReloadWrites: mutationReceipts(after).length === (same ? mutationReceipts(before).length : 0),
    noErrors: record.errors.length === 0 && record.blockedRequests.length === 0 && !record.boundaryDisposeError,
    guarded,
    deletionPeerGuard: record.kind !== 'externally-deleted-dirty' ||
      record.peerAfterDeleteGuard?.intact === true && record.peerAfterDeleteGuard.calls.length === 0 &&
      record.peerAfterReloadGuard?.intact === true && record.peerAfterReloadGuard.calls.length === 0,
    closed: record.contextAssigned === true && record.closed && record.closeEvent && record.profileRemoved && !record.overallExpired
  };
  if (record.kind === 'calibration') {
    const accepted = dialogs.length === 1 && dialogs[0].classification === 'synthetic-calibration-beforeunload' &&
      dialogs[0].policy === 'accept' && record.disposition === 'new-document' && record.calibrationDismissVerified === true &&
      record.reloadActions?.some(action => action.phase === 'calibration-dismiss' && action.checks && Object.keys(action.checks).length > 0 && Object.values(action.checks).every(value => value === true));
    return { observationValid: Object.values(common).every(Boolean), passed: Object.values(common).every(Boolean) && accepted, checks: { ...common, calibrated: accepted } };
  }
  const product = {
    correctWarningPolicy: expectedWarning ? knownWarning && same && record.disposition === 'cancelled-known-warning'
      : dialogs.length === 0 && !same && record.disposition === 'new-document',
    exactFieldsOnStay: !knownWarning || equal(before.document.fields, after.document.fields) &&
      equal(before.form.controls, after.form.controls) && before.form.versionRail === after.form.versionRail &&
      before.form.newDraft === after.form.newDraft && before.form.retainedDeleted === after.form.retainedDeleted,
    exactQuietReopen: expectedWarning || record.deliberateReopenVerified === true && after?.document.unsaved === false,
    oneHeldRealSave: record.kind !== 'held-save-later-input' ||
      mutationReceipts(before).length === 1 && mutationReceipts(before)[0].message.type === 'PROMPTS_SAVE' &&
      mutationReceipts(before)[0].reply?.ok === true && before.editor.body === record.specLaterDraft && before.document.unsaved,
    heldPreAckStay: !record.heldStayRequired || record.heldStay?.disposition === 'cancelled-known-warning' &&
      equal(record.heldStay.before.document.fields, record.heldStay.after.document.fields) &&
      equal(record.heldStay.before.form.controls, record.heldStay.after.form.controls) &&
      equal(record.heldStay.before.native, record.heldStay.after.native) &&
      record.heldStay.after.form.saveGate.held && !record.heldStay.after.form.saveGate.released && !record.heldStay.after.form.saveGate.expired &&
      record.reloadActions?.some(action => action.phase === 'reload-held' && action.expect === 'dismiss' &&
        action.checks && Object.keys(action.checks).length > 0 && Object.values(action.checks).every(value => value === true)),
    deletionWasActual: record.kind !== 'externally-deleted-dirty' || record.retainedDeleted?.form.retainedDeleted === true &&
      record.externalDelete?.filter(r => r.message.type === 'PROMPTS_DELETE' && r.reply?.ok).length === 1
  };
  const observationValid = Object.values(common).every(Boolean);
  return { observationValid, passed: observationValid && Object.values(product).every(Boolean), checks: { ...common, ...product } };
}
