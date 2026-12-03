import { isDeepStrictEqual as equal } from 'node:util';
import { editorIdentity } from '../manager-dirty-reload-v1/gates.mjs';
import { mutationReceipts } from '../manager-dirty-reload-v1/probe.mjs';
const fingerprints = ['publicOrderedSha256','publicOwnShapeSha256','nativeOrderedSha256','nativeOwnShapeSha256','commandTokensSha256','nativeMetaSha256','nativeVersion','settingsSha256','storageSha256'];
export function reviewedDraftBeforeProceed(record) {
  const before = record.beforeProceed;
  return before?.document?.sticky === true && before.document.unsaved === true && before.document.id === record.afterReload?.document?.id &&
    equal(before.document.fields, record.afterReload.document.fields) && fingerprints.every(key => before.fingerprints[key] === record.beforeReload.fingerprints[key]) &&
    mutationReceipts(before).length === 0;
}
export function protectionChecks(record, target) {
  if (record.kind !== 'dirty') return { noProductControlWarning: record.dialogs.length === 0 };
  const first = record.dialogs.filter(dialog => dialog.phase === 'reload');
  const second = record.dialogs.filter(dialog => dialog.phase === 'reload-accept');
  const after = record.afterProceed, before = record.beforeProceed;
  return {
    exactFirstWarningStay: record.stayVerified === true && first.length === 1 && first[0].type === 'beforeunload' && first[0].policy === 'dismiss' && first[0].handled === true,
    exactReviewedDraftBeforeSecondAction: reviewedDraftBeforeProceed(record),
    separateSecondReloadWarning: second.length === 1 && second[0].type === 'beforeunload' && second[0].classification === 'product-dirty-beforeunload' && second[0].policy === 'accept' && second[0].handled === true && record.dialogs.length === 2,
    explicitProceedNewReloadDocument: record.proceed?.reloadAttempted === true && record.proceed.reloadResolved === true && record.proceed.reloadDisposition === 'new-document' &&
      record.proceed.afterAction.id !== before?.document?.id && record.proceed.afterAction.url === before?.document?.url && record.proceed.afterAction.navigationType === 'reload',
    exactOriginalDurableHistoryAfterProceed: record.proceedExpectedVerified === true && equal(after?.prompts, record.initial?.prompts) && fingerprints.every(key => after?.fingerprints?.[key] === record.initial?.fingerprints?.[key]),
    deliberateReopenedSavedEditor: editorIdentity(after, target, [target.body]) && after.editor.gestures.some(event => event.type === 'click' && event.trusted && event.label?.includes(target.title)),
    zeroWritesThroughStayAndProceed: mutationReceipts(before).length === 0 && mutationReceipts(after).length === 0,
    proceedGuard: after?.editor?.guard?.intact === true && after.editor.guard.calls.length === 0
  };
}
