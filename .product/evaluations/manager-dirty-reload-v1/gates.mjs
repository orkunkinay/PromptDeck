import { isDeepStrictEqual as equal } from 'node:util';
import { mutationReceipts } from './probe.mjs';
export function exactData(actual, expected) {
  return actual?.count === expected.count && actual.nativeCount === expected.nativeCount &&
    ['publicOwnShapeSha256','nativeOwnShapeSha256','commandTokensSha256','nativeMetaSha256'].every(key => actual[key] === expected[key]) &&
    Number.isInteger(actual.nativeVersion) && actual.nativeVersion >= 1 && equal([...actual.nativeStores].sort(), ['meta','prompts']);
}
export function savedEvolution(original, actual, spec) {
  const added = actual?.versions?.at(-1);
  if (!added || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(added.createdAt) || !Number.isFinite(Date.parse(added.createdAt))) return false;
  const expected = { ...original, body: spec.draft, updatedAt: added.createdAt, defaultVersionId: 'v3', versions: [
    ...original.versions.map(version => ({ ...version, isDefault: false })),
    { id: 'v3', promptId: original.id, label: 'Current default', content: spec.draft, changelog: spec.note,
      createdAt: added.createdAt, createdBy: 'local user', isDefault: true }
  ] };
  return equal(actual, expected);
}
export function editorIdentity(state, target, allowedBody) {
  return state?.editor?.title === target.title && state.editor.command === target.command.slice(1) &&
    allowedBody.includes(state.editor.body) && equal(state.editor.selectedCommands, [target.command]);
}
export function checks(record, spec, target) {
  const before = record.beforeReload, after = record.afterReload;
  const dialogs = record.dialogs.filter(dialog => dialog.phase === 'reload');
  const warning = dialogs.length === 1 && dialogs[0].type === 'beforeunload' && dialogs[0].handled === true;
  const sameDocument = before?.document?.id === record.afterAction?.id;
  const changedDocument = before?.document?.id !== record.afterAction?.id;
  const common = {
    exactPreReloadNativeAndPublic: record.beforeReloadVerified === true,
    trustedStickyActivation: before?.document?.sticky === true && before.editor.gestures.some(event => event.type === 'click' && event.trusted),
    actualReloadBoundary: record.reloadAttempted === true && (warning ? sameDocument && record.reloadDisposition === 'cancelled-after-known-beforeunload-dismiss' : changedDocument && record.afterAction?.navigationType === 'reload' && record.reloadResolved === true),
    sameOwnedUrl: record.afterAction?.url === before?.document?.url,
    noUnknownDialogs: record.dialogs.every(dialog => dialog.classification !== 'unknown' && dialog.handled === true),
    guardsAndErrors: record.errors.length === 0 && record.blockedRequests.length === 0 && [record.initial, before, after].every(state => state?.editor?.guard?.intact === true && state.editor.guard.calls.length === 0),
    exactLibraryAfterReload: record.expectedAfterVerified === true && equal(before?.prompts, after?.prompts),
    settingsAndOtherStorage: equal(before?.settings, after?.settings) && equal(before?.storage, after?.storage),
    noReloadWrites: mutationReceipts(after).length === (sameDocument ? mutationReceipts(before).length : 0),
    exactReopenedIdentity: editorIdentity(after, record.kind === 'explicit-save' ? record.savedRecord : target, record.kind === 'dirty' ? [target.body, spec.draft] : [record.kind === 'explicit-save' ? spec.draft : target.body]),
    trustedReopenOrSameDirtyDocument: warning ? sameDocument && equal(before?.document?.fields, after?.document?.fields) : after?.editor?.gestures.some(event => event.type === 'click' && event.trusted && event.label?.includes(target.title)) === true,
    closedAndDeadline: record.contextAssigned === true && record.closeEvent === true && record.closed === true && record.profileRemoved === true && !record.overallExpired
  };
  if (record.kind === 'dirty') Object.assign(common, {
    dirtyBeforeReload: before?.document?.unsaved === true && before.editor.body === spec.draft && before.editor.gestures.some(event => event.type === 'input' && event.trusted && event.label === 'Prompt content'),
    noSaveBeforeReload: mutationReceipts(before).length === 0,
    originalDurableDraftAbsent: equal(record.initial?.prompts, before?.prompts) && equal(record.initial?.prompts, after?.prompts)
  });
  if (record.kind === 'clean') Object.assign(common, { cleanControl: !warning && mutationReceipts(before).length === 0 && equal(record.initial?.prompts, after?.prompts) });
  if (record.kind === 'explicit-save') Object.assign(common, {
    explicitSaveControl: !warning && record.trustedSaveClick === true && record.saveAcknowledged === true && record.saveHistoryVerified === true && record.saveOtherStateVerified === true && before?.document?.saved === true && before.document.unsaved === false && before.editor.body === spec.draft,
    exactOneSave: mutationReceipts(before).length === 1 && mutationReceipts(before)[0].message.type === 'PROMPTS_SAVE' && mutationReceipts(before)[0].reply?.ok === true
  });
  return common;
}
