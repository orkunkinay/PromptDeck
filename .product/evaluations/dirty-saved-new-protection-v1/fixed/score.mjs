import fs from 'node:fs/promises';
import { isDeepStrictEqual as equal } from 'node:util';
import { createHash } from 'node:crypto';
const [input, output] = process.argv.slice(2);
if (!output) throw new Error('RAW_JSON NEW_SCORE_JSON required');
const bytes = await fs.readFile(input), raw = JSON.parse(bytes);
const shape = ['cancel', 'affirmative', 'failed-read', 'held-input', 'held-focus', 'clean'];
if (raw.observerFailure || !equal(raw.cases.map(c => c.kind), shape)) throw new Error('Fixed shape or observer fault');
const values = state => Object.fromEntries(Object.entries(state.ui.fields).map(([key, value]) => [key, value?.value]));
const results = raw.cases.map(c => {
  const state = label => c.states.find(s => s.label === label);
  const original = c.states[0], before = state('before-actual-New');
  const after = state('after-New-settled-or-dialog-dismissed'), final = c.states.at(-1);
  const stageCase = ['affirmative', 'clean'].includes(c.kind);
  const expectedDialogs = c.kind === 'clean' ? 0 : 1;
  const checks = {
    actualFixture: c.fixtureVerified && c.finalIdentityVerified,
    dialogPolicy: c.dialogs.length === expectedDialogs && c.dialogs.every(d => d.phase === 'actual-New' && d.type === 'confirm' && /discard|unsaved|changes/i.test(d.message)),
    noMutation: c.observation.mutationAttempts.length === 0,
    exactDurable: c.observation.savedLibraryExact && equal(original.saved, after.saved) && equal(original.saved, final.saved),
    trustedNewAndReturn: c.observation.allClicksTrusted && c.observation.trustedClicks >= 2,
    guardsAndCleanup: c.observation.guardIntact && c.observation.clipboardCalls === 0 && c.errors.length === 0 &&
      c.blockedRequests.length === 0 && c.closeEvent && c.closeCompleted && c.profileRemoved,
    noUnownedStage: stageCase ? c.stageObserved : !c.stageObserved
  };
  if (c.kind === 'cancel') {
    checks.noNewRead = c.newBoundary === null;
    checks.exactCancelDraft = equal(values(before), values(after)) && equal(values(before), values(final)) && after.ui.unsavedIndicator;
    checks.cancelRailAndQuery = equal(before.extra.rail, after.extra.rail) && equal(before.extra.defaultVersion, after.extra.defaultVersion) && after.extra.query === before.extra.query;
    checks.cancelFocus = after.extra.focusedNew;
  } else {
    checks.realFreshRead = c.newBoundary?.actualReply?.ok === true && equal(c.newBoundary.actualReply.data.map(p => p.id).sort(), ['o81-a', 'o81-b']) && c.newBoundary.delivered;
    if (stageCase) {
      const title = after.ui.fields['Prompt title'];
      checks.usableStageFocus = after.ui.active === 'Prompt title' && title.selection[0] === 0 && title.selection[1] === title.value.length && title.value.length > 0;
      checks.untouchedStageReturnsSaved = equal(values(final), values(original)) && equal(final.extra.rail, original.extra.rail) && equal(final.extra.defaultVersion, original.extra.defaultVersion) && !final.ui.unsavedIndicator;
    } else if (c.kind === 'failed-read') {
      checks.failureKeepsDraft = equal(values(before), values(after)) && equal(values(before), values(final)) && equal(before.extra.rail, after.extra.rail) && after.extra.query === before.extra.query && final.extra.query === before.extra.query && equal(after.ui.selectedCommands, ['/o81-a']);
      checks.failureFeedback = /could not read|failed|unavailable|try again/i.test(after.ui.bodyText) && c.newBoundary.deliveredReply?.ok === false;
    } else {
      const later = state('later-owned-state-before-release');
      checks.heldBeforeLaterAction = state('genuine-read-held-before-later-action')?.ui.newStageMarkerPresent === false;
      checks.laterDraftSurvives = equal(values(later), values(after)) && equal(values(later), values(final)) && after.ui.unsavedIndicator;
      checks.laterTargetSurvives = after.ui.active === later.ui.active && after.extra.query === later.extra.query && equal(after.extra.rail, later.extra.rail);
      if (c.kind === 'held-input') checks.actualLaterInput = later.ui.fields.Changelog.value === 'LATER NOTE86' && later.ui.gestures.some(g => g.type === 'input' && g.trusted && g.label === 'Changelog');
      else checks.actualLaterFocus = later.ui.active === 'Search prompts' && later.ui.gestures.some(g => g.type === 'focusin' && g.trusted && g.label === 'Search prompts');
    }
  }
  return { kind: c.kind, checks, pass: Object.values(checks).every(Boolean) };
});
const all = results.flatMap(r => Object.values(r.checks));
const report = { kind: 'frozen-synthetic-New-draft-protection-score', revision: raw.revision, optionsSha256: raw.optionsSha256,
  rawSha256: createHash('sha256').update(bytes).digest('hex'), results, passed: results.filter(r => r.pass).length,
  total: results.length, checksPassed: all.filter(Boolean).length, checksTotal: all.length };
await fs.writeFile(output, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
console.log(JSON.stringify({ passed: report.passed, total: report.total, checks: `${report.checksPassed}/${report.checksTotal}` }));
