import fs from 'node:fs/promises';
import { isDeepStrictEqual as equal } from 'node:util';
import { createHash } from 'node:crypto';
const [input, output] = process.argv.slice(2);
if (!output) throw new Error('RAW_JSON NEW_SCORE_JSON required');
const bytes = await fs.readFile(input);
const raw = JSON.parse(bytes);
const shape = ['cancel-same-row', 'affirmative-discard', 'rail-discard', 'clean-navigation', 'completed-save-navigation'];
if (raw.observerFailure || !equal(raw.cases.map(c => c.kind), shape)) throw new Error('Observer fault or fixed shape differs');
const values = state => Object.fromEntries(Object.entries(state.ui.fields).map(([key, value]) => [key, value?.value]));
const results = raw.cases.map(c => {
  const state = label => c.states.find(s => s.label === label);
  const initial = c.states[0];
  const start = state('navigation-start');
  const afterB = state('after-select-B-or-dialog-dismissal');
  const final = state('after-return-A');
  const cancel = c.kind === 'cancel-same-row';
  const save = c.kind === 'completed-save-navigation';
  const dirtyDeparture = ['affirmative-discard', 'rail-discard', 'cancel-same-row'].includes(c.kind);
  const checks = {
    fixtureVerified: c.fixtureVerified,
    trustedGestures: c.observation.allObservedGesturesTrusted && c.observation.trustedClickCount >= 2,
    guardsAndCleanup: c.observation.guardIntact && c.observation.clipboardCalls === 0 &&
      c.errors.length === 0 && c.blockedRequests.length === 0 && c.contextCloseEventObserved && c.browserClosed && c.profileRemoved,
    writeOwnership: equal(c.observation.mutationAttempts, save ? ['PROMPTS_SAVE'] : []),
    savedState: save ? c.completedSaveVerified : equal(initial.saved, final.saved),
    queryRetained: [start, afterB, final].every(s => s.ui.query === 'o81'),
    destination: equal(afterB.ui.selectedCommands, [cancel ? '/o81-a' : '/o81-b']) &&
      afterB.ui.fields.Command.value === (cancel ? 'o81-a' : 'o81-b') && equal(final.ui.selectedCommands, ['/o81-a']),
    confirmationPolicy: c.dialogs.length === (dirtyDeparture ? 1 : 0) &&
      c.dialogs.every(d => d.type === 'confirm' && /discard|unsaved|changes/i.test(d.message))
  };
  if (cancel) {
    const same = state('after-same-row');
    checks.sameRowKeepsDraft = same.dialogCount === 0 && equal(values(same), values(start)) && same.ui.unsavedChangesVisible;
    checks.cancelKeepsDraft = equal(values(afterB), values(start)) && equal(values(final), values(start)) && afterB.ui.unsavedChangesVisible && final.ui.unsavedChangesVisible;
    checks.invokingRowFocus = afterB.ui.focusedCommand === '/o81-b';
  } else if (c.kind === 'rail-discard') {
    checks.railWasDirty = state('rail-only-edited').ui.unsavedChangesVisible && state('rail-only-edited').ui.railLabels.some(r => r.value === 'Discarded rail label');
    checks.railDiscarded = equal(final.ui.railLabels, initial.ui.railLabels) && equal(final.ui.defaultVersion, initial.ui.defaultVersion) && !final.ui.unsavedChangesVisible;
    checks.cleanOriginalReopened = equal(values(final), values(initial));
  } else if (save) {
    const persisted = final.saved.find(p => p.id === 'o81-a');
    checks.savedFieldsSurvive = final.ui.fields['Prompt title'].value === persisted.title && final.ui.fields['Prompt content'].value === persisted.body &&
      final.ui.fields.Aliases.value === persisted.aliases.join(', ') && !final.ui.unsavedChangesVisible;
  } else {
    checks.cleanOriginalReopened = equal(values(final), values(initial)) && !final.ui.unsavedChangesVisible;
  }
  return { kind: c.kind, checks, pass: Object.values(checks).every(Boolean) };
});
const all = results.flatMap(r => Object.values(r.checks));
const score = { kind: 'frozen-synthetic-saved-sidebar-protection-score', revision: raw.revision, optionsSha256: raw.optionsSha256,
  rawSha256: createHash('sha256').update(bytes).digest('hex'), results, passed: results.filter(r => r.pass).length,
  total: results.length, checksPassed: all.filter(Boolean).length, checksTotal: all.length };
await fs.writeFile(output, JSON.stringify(score, null, 2) + '\n', { flag: 'wx' });
console.log(JSON.stringify({ passed: score.passed, total: score.total, checks: `${score.checksPassed}/${score.checksTotal}` }));
