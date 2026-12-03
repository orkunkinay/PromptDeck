import { isDeepStrictEqual as equal } from 'node:util';
const canonical = records => Array.isArray(records) ? [...records].sort((a, b) => a.id.localeCompare(b.id)) : null;
export function assessArm(arm, fixture) {
  const [before, preview, preApply, after] = arm.states;
  const desiredMode = arm.mode === 'merge-update' ? 'Merge and update' : 'Merge safely';
  const previewReads = preview.ui.receipts.slice(arm.previewStartReceipt);
  const settingsReads = previewReads.filter(r => r.message.type === 'SETTINGS_GET');
  const promptReads = previewReads.filter(r => r.message.type === 'PROMPTS_LIST');
  const actualMutations = after.ui.receipts.slice(arm.receiptsBeforeApply)
    .filter(r => ['PROMPTS_REPLACE_ALL', 'SETTINGS_SAVE'].includes(r.message.type));
  const replacements = actualMutations.filter(r => r.message.type === 'PROMPTS_REPLACE_ALL');
  const writes = actualMutations.filter(r => r.message.type === 'SETTINGS_SAVE');
  const expectedPeer = arm.externalEdit ? { ...fixture.beforeSettings, ...fixture.externalChanges } : fixture.beforeSettings;
  const incoming = fixture.backup.data.prompts[0];
  const trustedMode = after.ui.specific.some(e => e.control === 'mode' && e.title === desiredMode && e.trusted);
  const trustedApply = after.ui.specific.some(e => e.control === 'apply' && e.trusted);
  const peerTrigger = after.peer.specific.some(e => e.control === 'trigger' && e.type === 'input' && e.value === fixture.externalChanges.trigger && e.trusted);
  const peerTheme = after.peer.specific.some(e => e.control === 'theme' && e.type === 'change' && e.value === fixture.externalChanges.theme && e.trusted) &&
    after.peer.specific.some(e => e.control === 'theme' && e.type === 'keydown' && e.key === 'ArrowDown' && e.trusted);
  const validity = {
    exactOriginalPreferences: equal(before.settings, fixture.beforeSettings),
    rawPromptRecordsAgreeEveryCheckpoint: arm.states.every(s => equal(canonical(s.prompts), canonical(s.storage.rawPrompts.map(({commandTokens, ...publicRecord}) => publicRecord)))),
    rawSettingsAgreeEveryCheckpoint: arm.states.every(s => equal(s.settings, s.storage.stored['promptdeck.settings'])),
    actualPreviewSettingsRead: settingsReads.length > 0 && settingsReads.every(r => r.reply?.ok === true && equal(r.reply.data, fixture.beforeSettings)),
    actualPreviewPromptRead: promptReads.length > 0 && promptReads.every(r => r.reply?.ok === true && equal(canonical(r.reply.data), canonical(before.prompts))),
    settingsFreePreview: preview.ui.settingsIncludedText === 'Not included' && preview.ui.settingsChangeCount === '0',
    actualSelectedMode: equal(preview.ui.selectedModeTitles, [desiredMode]) && equal(preApply.ui.selectedModeTitles, [desiredMode]),
    actualSpecificTrustedActions: trustedMode && trustedApply && (!arm.externalEdit || (peerTrigger && peerTheme)),
    exactPeerPreferencesBeforeApply: equal(preApply.settings, expectedPeer),
    unchangedReviewedPromptsBeforeApply: equal(canonical(preApply.prompts), canonical(preview.prompts)),
    completeRecords: after.prompts.length === fixture.beforePrompts.length + 1 && equal(after.prompts.find(p => p.id === incoming.id), incoming) &&
      fixture.beforePrompts.every(p => equal(after.prompts.find(q => q.id === p.id), p)),
    exactRecovery: equal(canonical(after.storage.recovery?.data.prompts || []), canonical(preApply.prompts)) && equal(after.storage.recovery?.data.settings, preApply.settings),
    actualReplacement: replacements.length === 1 && replacements[0].reply?.ok === true &&
      equal(canonical(replacements[0].message.expectedPrompts), canonical(preview.prompts)) &&
      equal(canonical(replacements[0].message.prompts), canonical(after.prompts)),
    boundedSettingsWriteAccounting: writes.length <= (arm.mode === 'merge-update' ? 1 : 0) && writes.every(r => r.reply?.ok === true),
    guardedNoErrors: after.ui.guard.intact && after.peer.guard.intact && after.ui.guard.calls.length === 0 && after.peer.guard.calls.length === 0 &&
      arm.errors.length === 0 && arm.blockedRequests.length === 0 && arm.dialogs.length === 0
  };
  const valid = Object.values(validity).every(Boolean);
  const exactStalePayload = writes.length === 1 && equal(writes[0].message.settings, fixture.beforeSettings);
  const exactOldDurable = equal(after.settings, fixture.beforeSettings);
  const changedFromGenuineNewer = !equal(after.settings, preApply.settings);
  const support = valid && arm.mode === 'merge-update' && arm.externalEdit && exactStalePayload && exactOldDurable && changedFromGenuineNewer;
  return { validity, valid, exactStalePayload, exactOldDurable, changedFromGenuineNewer,
    supportsStaleReplay: support, outcome: !valid ? 'invalid-observation' : support ? 'supports-stale-replay' : 'valid-no-stale-replay-support',
    actualSettingsWrites: writes, actualApplyMutations: actualMutations,
    expectedPreferencesPreserved: equal(after.settings, expectedPeer) };
}


export function summarizeArms(arms, fixture) {
  const byId = id => arms.find(arm => arm.id === id);
  const shape = fixture.arms.map(arm => arm.id);
  const actual = arms.map(arm => arm.id);
  const complete = equal(actual, shape);
  const allValid = complete && arms.every(arm => arm.assessment?.valid);
  const noEdit = byId('merge-update-no-edit');
  const safe = byId('merge-safe-external');
  const primary = byId('merge-update-external');
  const noEditControlPreserved = noEdit?.assessment?.valid === true && noEdit.assessment.expectedPreferencesPreserved;
  const mergeSafeControlPreserved = safe?.assessment?.valid === true && safe.assessment.expectedPreferencesPreserved;
  return { complete, allArmsValid: allValid, noEditControlPreserved: Boolean(noEditControlPreserved),
    mergeSafeControlPreserved: Boolean(mergeSafeControlPreserved),
    supportsScopedStaleReplay: Boolean(allValid && noEditControlPreserved && mergeSafeControlPreserved && primary.assessment.supportsStaleReplay),
    outcome: !allValid ? 'incomplete-or-invalid-discovery' : !noEditControlPreserved || !mergeSafeControlPreserved ? 'controls-failed-no-supported-conclusion' :
      primary.assessment.supportsStaleReplay ? 'supports-settings-free-merge-update-stale-replay' : 'valid-falsification-of-settings-free-stale-replay' };
}
