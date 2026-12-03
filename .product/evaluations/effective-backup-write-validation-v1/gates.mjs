import { isDeepStrictEqual as equal } from 'node:util';
import { evaluateArm as legacyEvaluate, safetyKey } from '../backup-validation-refusal-discovery-v1/gates.mjs';

const mutationTypes = new Set(['PROMPTS_SAVE', 'PROMPTS_REPLACE_ALL', 'PROMPTS_DELETE', 'PROMPTS_RECORD_USAGE', 'SETTINGS_SAVE']);
export function evaluateArm(input) {
  const { arm, record } = input;
  const old = legacyEvaluate(input);
  const before = record.before, after = record.after;
  const mutations = after?.ui?.receipts?.filter(r => mutationTypes.has(r.message?.type)) ?? [];
  const review = after?.ui?.review;
  const settledRetained = Boolean(after?.ui?.dialog && review?.sameNode && review.applyEnabled);
  const notices = review?.notices ?? [];
  const notice = notices.length === 1 ? notices[0] : null;
  const text = notice?.text ?? '';
  const fits = Boolean(notice && notice.rect.width > 1 && notice.rect.height > 1 &&
    notice.rect.x >= 0 && notice.rect.y >= 0 &&
    notice.rect.x + notice.rect.width <= review.viewport.width &&
    notice.rect.y + notice.rect.height <= review.viewport.height && notice.hitOwned);
  const bindings = record.noticeNodeBindings ?? [];
  const binding = bindings.length === 1 ? bindings[0] : null;
  const roleExposed = Boolean(notice && binding?.connected && binding.sameReview &&
    Number.isInteger(binding.backendNodeId) && binding.text === text && binding.role === notice.role &&
    ['alert', 'status'].includes(notice.role) && record.outcomeAX?.some(n =>
      n.backendNodeId === binding.backendNodeId && n.role === notice.role));
  // Fractional Range/layout edges allow0.75px; integer client/scroll rounding allows1px.
  const tolerance = 0.75;
  const inside = (r, b) => (!b.clipX || r.x >= b.x - tolerance && r.x + r.width <= b.x + b.width + tolerance) &&
    (!b.clipY || r.y >= b.y - tolerance && r.y + r.height <= b.y + b.height + tolerance);
  const textFullyVisible = Boolean(notice && notice.textRects?.length && notice.clippingBounds?.some(b => b.owner === 'active-dialog') &&
    notice.scrollWidth <= notice.clientWidth + 1 && notice.scrollHeight <= notice.clientHeight + 1 &&
    notice.textRects.every(r => r.width > 0 && r.height > 0 &&
      inside(r, { x: 0, y: 0, width: review.viewport.width, height: review.viewport.height, clipX: true, clipY: true }) &&
      notice.clippingBounds.every(b => inside(r, b))));
  const targeted = /invalid|malformed|not valid|damaged/i.test(text) &&
    (arm.id === 'new-invalid-safe'
      ? /(?:choose|select|use).*(?:another|different).*(?:backup|file)/i.test(text)
      : /merge safely/i.test(text));
  const noWriteObservation = Object.entries(old.observationChecks).every(([key, value]) =>
    key === 'deliveredSingleResult' || value) && settledRetained && mutations.length === 0;
  const observationValid = old.observationValid || Boolean(noWriteObservation);
  const invalidChecks = {
    validObservation: observationValid,
    zeroRuntimeMutation: mutations.length === 0,
    exactAllPriorRecordsAndNative: equal(after?.prompts, before?.prompts) && equal(after?.raw, before?.raw),
    exactAllSettings: equal(after?.settings, before?.settings) &&
      equal(after?.storage?.['promptdeck.settings'], before?.storage?.['promptdeck.settings']),
    earlierRecoveryByteIdentical: after?.storage?.[safetyKey] === input.earlierRecovery,
    sameActiveSettledReview: settledRetained,
    focusedVisibleAccessibleNotice: fits && textFullyVisible && roleExposed && review?.focusInside === true && notice?.focus === true,
    targetedGuidance: targeted,
    noUncertainOutcome: !/outcome could not be confirmed|unconfirmed/i.test(after?.ui?.text ?? '')
  };
  const checks = arm.outcome === 'success' ? {
    originalAcknowledgedSafeSuccess: old.valid,
    visibleAddedAndSkipCount: /Import complete: 1 added, 1 skipped/.test(after?.ui?.text ?? '')
  } : invalidChecks;
  return {
    observationValid,
    predictionMatches: Object.values(checks).every(Boolean),
    passed: observationValid && Object.values(checks).every(Boolean),
    expectedOutcome: arm.outcome === 'success' ? 'acknowledged-safe-skip' : 'no-write-retained-review',
    actualClass: settledRetained && !mutations.length ? 'retained-no-write'
      : old.actualReceipt?.ok === false ? 'delivered-runtime-refusal'
      : old.actualReceipt?.ok === true ? 'acknowledged-replacement' : 'other-captured-outcome',
    checks, originalO97Assessment: old
  };
}

export function completedSequenceValid(raw, outcomes, expectedCount) {
  return raw.outcome === 'three-valid-observations' && raw.cases?.length === expectedCount &&
    outcomes.length === expectedCount && outcomes.every(o => o.observationValid) &&
    raw.cleanup?.ownedProfilesRemoved === true && !raw.cleanup.error &&
    !raw.sequenceFailure && !raw.observerFailure && !raw.overallExpired && !raw.executionExpired &&
    !raw.operationCapObserved && !raw.rawCapExceeded &&
    raw.cases.every(r => !r.failure && !r.cleanupError && !r.caseExpired && !r.overallExpired && !r.expiredDuringLaunch);
}
