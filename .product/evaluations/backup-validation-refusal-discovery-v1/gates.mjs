import { isDeepStrictEqual as equal } from 'node:util';
import { createHash } from 'node:crypto';
import { expectedStoredPrompts } from '../popup-library-readiness-discovery-v1/fixture-identity.mjs';
export const safetyKey = 'promptdeck:last-pre-import-backup';
export const expectedOutgoing = (fixtures, arm) => arm.expectedRecordKeys.map(key => fixtures[key]);
export const refusal = 'Invalid PROMPTS_REPLACE_ALL message: prompts must be valid prompts.';
const sha = value => createHash('sha256').update(value).digest('hex');
const sorted = prompts => [...(prompts ?? [])].sort((a, b) => a.id.localeCompare(b.id));

export function setupChecks(fixtures, before, earlierRecovery) {
  return {
    exactCommonSetup: equal(before?.prompts, [fixtures.incumbent]) && equal(before?.settings, fixtures.settings) &&
      equal(before?.storage?.['promptdeck.settings'], fixtures.settings) &&
      equal(before?.raw?.prompts, expectedStoredPrompts([fixtures.incumbent])) &&
      equal(before?.raw?.meta, [{ key: 'seeded', value: true }]) &&
      equal([...(before?.raw?.stores ?? [])].sort(), ['meta', 'prompts']) &&
      Number.isInteger(before?.raw?.version) && before.raw.version >= 1,
    exactEarlierRecovery: before?.storage?.[safetyKey] === earlierRecovery,
    setupGuardIntact: before?.ui?.guard?.intact === true && before.ui.guard.calls.length === 0
  };
}
export const expectedPreviewPlan = arm => ({ newPrompts: 1, unchanged: 0, versionMerges: 0,
  conflicts: arm.id === 'new-invalid-safe' ? 0 : 1, settings: 'Not included' });

export function evaluateArm({ fixtures, arm, record, fileText, earlierRecovery }) {
  const before = record.before, after = record.after;
  const outgoing = expectedOutgoing(fixtures, arm);
  const writes = after?.ui?.receipts?.filter(item => item.message?.type === 'PROMPTS_REPLACE_ALL') ?? [];
  const settingsWrites = after?.ui?.receipts?.filter(item => item.message?.type === 'SETTINGS_SAVE') ?? [];
  const request = writes[0];
  const expectedAfter = arm.outcome === 'success' ? outgoing : [fixtures.incumbent];
  let recovery, recoveryExact = false;
  try {
    const text = after.storage[safetyKey];
    recovery = JSON.parse(text);
    const expected = { kind: 'promptdeck.backup', schemaVersion: 1, appVersion: '0.1.0',
      exportedAt: recovery.exportedAt, data: { prompts: before.prompts, settings: fixtures.settings } };
    const when = Date.parse(recovery.exportedAt);
    recoveryExact = text !== earlierRecovery && text === JSON.stringify(expected, null, 2) &&
      equal(recovery, expected) && Number.isFinite(when) && when >= record.applyStartedAt && when <= record.afterAt;
  } catch { /* Malformed recovery remains an explicit failed predicate. */ }
  const reads = record.fileReads ?? [];
  const expectedPlan = expectedPreviewPlan(arm);
  const checks = {
    ...setupChecks(fixtures, before, earlierRecovery),
    exactFileBytes: record.fileSha256 === fixtures.files[arm.file] && sha(fileText) === fixtures.files[arm.file] &&
      reads.length === 1 && reads[0].name === arm.file && reads[0].bytes === Buffer.byteLength(fileText) &&
      reads[0].text === fileText && !reads[0].error && Number.isFinite(reads[0].startedAt) && Number.isFinite(reads[0].completedAt) && reads[0].completedAt >= reads[0].startedAt,
    realPreviewAndMode: record.previewVisible === true && record.previewMode === arm.mode && equal(record.previewPlan, expectedPlan),
    trustedSingleApply: (after?.ui?.gestures ?? []).filter(event => event.type === 'click' && event.trusted === true &&
      event.label?.trim() === 'Apply import').length === 1,
    trustedMode: (after?.ui?.gestures ?? []).some(event => event.type === 'click' && event.trusted === true &&
      event.label?.includes(arm.mode === 'merge-safe' ? 'Merge safely' : 'Merge and update')),
    exactEffectiveRequest: writes.length === 1 && equal(request?.message, {
      type: 'PROMPTS_REPLACE_ALL', prompts: outgoing, expectedPrompts: [fixtures.incumbent]
    }),
    exactRealReceipt: Boolean(request && Object.hasOwn(request, 'reply')) && (arm.outcome === 'success'
      ? equal(request.reply, { ok: true }) : equal(request.reply, { ok: false, error: refusal })),
    exactPublicAndNativeState: equal(sorted(after?.prompts), sorted(expectedAfter)) &&
      equal(sorted(after?.raw?.prompts), sorted(expectedStoredPrompts(expectedAfter))) &&
      equal(after?.raw?.meta, before?.raw?.meta) && equal(after?.raw?.stores, before?.raw?.stores) &&
      after?.raw?.version === before?.raw?.version,
    settingsExactNoImporterWrite: settingsWrites.length === 0 && equal(after?.settings, fixtures.settings) &&
      equal(after?.storage?.['promptdeck.settings'], fixtures.settings),
    exactFreshRecovery: recoveryExact,
    settledVisibleOutcome: !after?.ui?.dialog && typeof after?.ui?.text === 'string' && after.ui.text.length > 0 &&
      (arm.outcome !== 'success' || after.ui.text.includes('Import complete:')),
    guardsAndNoExternalRequests: [before, after].every(state => state?.ui?.guard?.intact === true && state.ui.guard.calls.length === 0) &&
      record.peerGuard?.denied === 4 && record.importerGuard?.denied === 4 &&
      record.blockedRequests?.length === 0 && record.errors?.length === 0 && record.dialogs?.length === 0,
    ownedCleanup: typeof record.profilePath === "string" && record.profilePath.length > 0 &&
      record.contextAssigned === true && record.closed === true && record.closeEvent === true &&
      record.profileRemoved === true && !record.caseExpired && !record.overallExpired
  };
  const observationChecks = {
    exactSetup: Object.values(setupChecks(fixtures, before, earlierRecovery)).every(Boolean),
    completedInput: checks.exactFileBytes,
    reviewedModeAndPlan: checks.realPreviewAndMode,
    trustedActions: checks.trustedSingleApply && checks.trustedMode,
    deliveredSingleResult: writes.length === 1 && request && Object.hasOwn(request, 'reply') && typeof request.reply?.ok === 'boolean',
    actualNativeCapture: Array.isArray(after?.prompts) && Array.isArray(after?.raw?.prompts) &&
      Array.isArray(after?.raw?.meta) && Array.isArray(after?.raw?.stores) && Number.isInteger(after?.raw?.version) &&
      typeof after?.settings === 'object' && typeof after?.storage?.[safetyKey] === 'string',
    visibleCapture: typeof after?.ui?.text === 'string' && after.ui.text.length > 0,
    guarded: checks.guardsAndNoExternalRequests,
    cleanup: checks.ownedCleanup
  };
  const observationValid = Object.values(observationChecks).every(Boolean);
  const predictionMatches = Object.values(checks).every(Boolean);
  return { valid: observationValid && predictionMatches, observationValid, predictionMatches, checks, observationChecks,
    classification: !observationValid ? 'incomplete-observation'
      : predictionMatches ? 'trustworthy-predicted-result' : 'unexpected-trustworthy-product-result',
    expectedOutcome: arm.outcome, actualReceipt: request?.reply ?? null,
    finding: request?.reply?.ok === false && request.reply.error === refusal ? 'definite-background-validation-refusal'
      : request?.reply?.ok === true ? 'acknowledged-replacement' : 'other-actual-result',
    unconfirmedWordingObserved: request?.reply?.error === refusal && /outcome could not be confirmed|unconfirmed/i.test(after?.ui?.text ?? ''),
    actualVisibleOutcome: after?.ui?.text ?? null, actualRecovery: recovery ?? null };
}
