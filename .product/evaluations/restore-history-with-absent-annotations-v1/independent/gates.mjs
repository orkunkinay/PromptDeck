import { isDeepStrictEqual as equal } from 'node:util';
import { exactRaw } from '../../restored-title-preservation-v1/independent/calibration-v2/gates.mjs';

const canonical = records => [...records].sort((a, b) => a.id.localeCompare(b.id));
export const same = (actual, expected) => equal(canonical(actual), canonical(expected));
export const absent = version => !Object.hasOwn(version, 'changelog') && !Object.hasOwn(version, 'createdBy');
const trustedClick = (state, text) => state.ui.gestures.filter(event =>
  event.type === 'click' && event.label.trim() === text && event.trusted).length === 1;

export function exactState(state, prompts, settings, guarded = []) {
  // O94's helper adds the known own-undefined usage keys for guarded existing saves.
  const nativeInputs = prompts.map(prompt => {
    const record = { ...prompt };
    if (guarded.includes(prompt.id)) {
      for (const key of ['hostUseStats', 'lastUsedAt']) {
        if (record[key] === undefined) delete record[key];
      }
    }
    return record;
  });
  const versionShapes = canonical(prompts).map(prompt => ({
    id: prompt.id,
    versions: prompt.versions.map(version => ({
      id: version.id,
      ownKeys: Object.keys(version).sort(),
      undefinedKeys: Object.keys(version).filter(key => version[key] === undefined).sort()
    }))
  }));
  return same(state.prompts, prompts) &&
    exactRaw(state.raw.prompts, nativeInputs, guarded, state.raw.ownShapes) &&
    equal(state.settings, settings) &&
    equal(state.raw.preferences['promptdeck.settings'], settings) &&
    equal(state.raw.versionShapes, versionShapes);
}

export function assessImport(data, fixture) {
  const incoming = fixture.backup.data.prompts[0];
  const original = [fixture.incumbent];
  const expected = [...original, incoming];
  const { imported, preview, fileReads } = data;
  const mutations = imported.ui.receipts.filter(receipt =>
    ['PROMPTS_REPLACE_ALL', 'SETTINGS_SAVE'].includes(receipt.message.type));
  const writes = mutations.filter(receipt => receipt.message.type === 'PROMPTS_REPLACE_ALL');
  const requestExact = writes.length === 1 &&
    same(writes[0].message.expectedPrompts, original) && same(writes[0].message.prompts, expected);
  const recovery = imported.raw.preferences['promptdeck:last-pre-import-backup'];
  const parsedRecovery = typeof recovery === 'string' ? JSON.parse(recovery) : null;
  const exactRecovery = same(parsedRecovery?.data.prompts || [], original) &&
    equal(parsedRecovery?.data.settings, fixture.settings);
  const truthfulPreview = preview?.ui.terms?.Settings === 'Not included' &&
    preview.ui.terms.Prompts === '1' && preview.ui.terms.Versions === '2' &&
    equal(preview.ui.selectedModes, ['Merge safely']) &&
    preview.ui.dialog.includes(fixture.fileName) &&
    fileReads?.length === 1 && fileReads[0].complete === true &&
    fileReads[0].name === fixture.fileName && fileReads[0].size === Buffer.byteLength(JSON.stringify(fixture.backup)) &&
    imported.ui.gestures.filter(event => event.type === 'click' && event.trusted && event.label.trim().startsWith('Merge safely')).length === 1 &&
    trustedClick(imported, 'Apply import');
  const checks = {
    truthfulPreview,
    oneAcknowledgedReplacement: requestExact && writes[0].reply?.ok === true,
    noSettingsWrite: mutations.length === 1,
    exactImported: exactState(imported, expected, fixture.settings),
    ancestorTrulyAbsent: absent(imported.prompts.find(prompt => prompt.id === incoming.id)?.versions[0] || { changelog: 'missing-record' }),
    successNotUncertain: imported.ui.text.includes('Import complete:') && !imported.ui.text.includes('could not be confirmed'),
    exactRecovery
  };
  const validRejectedBaseline = truthfulPreview && requestExact && mutations.length === 1 &&
    writes[0].reply?.ok === false &&
    writes[0].reply.error === 'Invalid PROMPTS_REPLACE_ALL message: prompts must be valid prompts.' &&
    exactState(imported, original, fixture.settings) && exactRecovery &&
    imported.ui.text.includes('The import outcome could not be confirmed.') &&
    imported.ui.text.includes(writes[0].reply.error) &&
    equal(imported.raw.meta, preview.raw.meta);
  return { checks, passed: Object.values(checks).every(Boolean), validRejectedBaseline };
}

export function assessEdit(data, fixture) {
  const incoming = fixture.backup.data.prompts[0];
  const saved = data.saved.prompts.find(prompt => prompt.id === incoming.id);
  const version = saved?.versions.at(-1);
  // nextVersionId/createVersion at accepted 9a58bdc: v3, Current default, local user.
  const expected = version ? {
    ...incoming,
    body: fixture.authoredContent,
    defaultVersionId: 'v3',
    updatedAt: version.createdAt,
    versions: [
      ...incoming.versions.map(ancestor => ({ ...ancestor, isDefault: false })),
      {
        id: 'v3', promptId: incoming.id, label: 'Current default',
        content: fixture.authoredContent, changelog: fixture.authoredNote,
        createdAt: version.createdAt, createdBy: 'local user', isDefault: true
      }
    ]
  } : null;
  const receipts = data.saveReceipts;
  const authoredInput = label => data.saved.ui.gestures.some(event =>
    event.type === 'input' && event.label === label && event.trusted);
  const normalizeExport = prompts => prompts.map(prompt => JSON.parse(JSON.stringify(prompt)));
  const checks = {
    oneGuardedNormalSave: receipts.length === 1 && receipts[0].reply?.ok === true &&
      receipts[0].message.minorEdit === false && equal(receipts[0].message.expectedPrompt, incoming) &&
      receipts[0].message.content === fixture.authoredContent && receipts[0].message.changelog === fixture.authoredNote,
    actualAuthoredEditorActions: authoredInput('Prompt content') && authoredInput('Changelog') && trustedClick(data.saved, 'Save'),
    validNewTimestamp: Boolean(version) && Number.isFinite(Date.parse(version.createdAt)) && Date.parse(version.createdAt) >= Date.parse(incoming.updatedAt),
    exactSaved: Boolean(expected) && exactState(data.saved, [fixture.incumbent, expected], fixture.settings, [incoming.id]),
    exactReloaded: Boolean(expected) && exactState(data.reloaded, [fixture.incumbent, expected], fixture.settings, [incoming.id]),
    ancestorExact: Boolean(saved) && equal(saved.versions[0], incoming.versions[0]) && absent(saved.versions[0]),
    exactExport: Boolean(expected) && same(normalizeExport(data.exported.data.prompts), normalizeExport([fixture.incumbent, expected])) && equal(data.exported.data.settings, fixture.settings),
    exportedEnvelope: data.exported.kind === fixture.backup.kind && data.exported.schemaVersion === 1 && data.exported.appVersion === fixture.backup.appVersion && Number.isFinite(Date.parse(data.exported.exportedAt)),
    ancestorAbsentInExport: absent(data.exported.data.prompts.find(prompt => prompt.id === incoming.id)?.versions[0] || { changelog: 'missing-record' }),
    metaUnchanged: equal(data.saved.raw.meta, data.imported.raw.meta) && equal(data.reloaded.raw.meta, data.imported.raw.meta)
  };
  return { checks, passed: Object.values(checks).every(Boolean) };
}

export function assessNegative(data) {
  return {
    passed: data.actualMutations?.length === 1 && equal(data.actualMutations[0].message, data.message) &&
      equal(data.actualMutations[0].reply, data.reply) &&
      data.reply?.ok === false && data.reply.error === data.expectedError &&
      typeof data.expectedError === 'string' && data.expectedError.length > 0 &&
      equal(data.before.prompts, data.after.prompts) && equal(data.before.settings, data.after.settings) &&
      equal(data.before.raw, data.after.raw),
    reply: data.reply
  };
}

export function negativeCases(incumbent) {
  const cases = [];
  const mutations = [
    ['present-bad-note', prompt => { prompt.versions[0].changelog = 42; }],
    ['present-bad-creator', prompt => { prompt.versions[0].createdBy = 'unknown'; }],
    ...['id', 'promptId', 'label', 'createdAt', 'content'].map(key =>
      ['missing-version-' + key, prompt => { delete prompt.versions[0][key]; }]),
    ['missing-prompt-id', prompt => { delete prompt.id; }],
    // Top-level body is optional by design; present non-text body remains invalid.
    ['present-nonstring-prompt-body', prompt => { prompt.body = 42; }]
  ];
  for (const [id, mutate] of mutations) {
    for (const type of ['PROMPTS_SAVE', 'PROMPTS_REPLACE_ALL']) {
      const prompt = structuredClone(incumbent);
      mutate(prompt);
      cases.push({
        id: id + '-' + type,
        expectedError: type === 'PROMPTS_SAVE'
          ? 'Invalid PROMPTS_SAVE message: prompt must be a valid prompt.'
          : 'Invalid PROMPTS_REPLACE_ALL message: prompts must be valid prompts.',
        message: type === 'PROMPTS_SAVE'
          ? { type, prompt, expectedPrompt: incumbent, minorEdit: true }
          : { type, prompts: [prompt], expectedPrompts: [incumbent] }
      });
    }
  }
  for (const key of ['changelog', 'createdBy']) {
    const expected = structuredClone(incumbent);
    expected.versions[0][key] = key === 'changelog' ? 42 : 'unknown';
    cases.push({
      id: 'invalid-expected-' + key,
      expectedError: 'Invalid PROMPTS_SAVE message: expectedPrompt must match the prompt.',
      message: { type: 'PROMPTS_SAVE', prompt: incumbent, expectedPrompt: expected, minorEdit: true }
    });
  }
  for (const key of ['changelog', 'createdBy']) {
    const expected = structuredClone(incumbent);
    expected.versions[0][key] = key === 'changelog' ? 42 : 'unknown';
    cases.push({
      id: 'invalid-replacement-expected-' + key,
      malformedExpectedReplacement: true,
      expectedError: 'Invalid PROMPTS_REPLACE_ALL message: expectedPrompts must be valid prompts.',
      message: { type: 'PROMPTS_REPLACE_ALL', prompts: [incumbent], expectedPrompts: [expected] }
    });
  }
  return cases;
}

export function finalizeRun(report) {
  const productRefusal = report.importAssessment?.validRejectedBaseline === true;
  const requiredStages = productRefusal
    ? Boolean(report.editSkipped) && !report.editAssessment
    : report.importAssessment?.passed === true && Boolean(report.editAssessment);
  const cleanControlledRun = Boolean(
    requiredStages && report.guards === true && report.complete === true &&
    report.negatives.length === 22 && report.negatives.every(test => test.assessment?.passed && !test.fault) &&
    !report.observerFailure && !report.importSetupFault && !report.editFault && !report.negativesStopped &&
    !report.overallExpired && !report.executionExpired && !report.expiredDuringLaunch &&
    !report.operationCapObserved && !report.rawCapExceeded &&
    report.closeEvent === true && report.cleanup.closed === true &&
    report.cleanup.profilesRemoved === true && !report.cleanup.error
  );
  return {
    productRefusal,
    cleanControlledRun,
    validRejectedBaselineEvidence: cleanControlledRun && productRefusal,
    passed: cleanControlledRun && report.importAssessment?.passed === true && report.editAssessment?.passed === true
  };
}
