// Synthetic offline scorer controls; no product or browser runtime.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { evaluateArm, completedSequenceValid } from './gates.mjs';
import { safetyKey } from '../backup-validation-refusal-discovery-v1/gates.mjs';
const fixtures = JSON.parse(await fs.readFile(new URL('./fixtures.json', import.meta.url)));
const baseline = JSON.parse(await fs.readFile(new URL('../backup-validation-refusal-discovery-v1/first/raw.json', import.meta.url)));
const earlierRecovery = await fs.readFile(new URL('./earlier-recovery.json', import.meta.url), 'utf8');
let controls = 0;
for (const arm of fixtures.cases) {
  const fileText = await fs.readFile(new URL(arm.file, import.meta.url), 'utf8');
  const original = baseline.cases.find(r => r.id === arm.id);
  const run = record => evaluateArm({ fixtures, arm, record, fileText, earlierRecovery });
  assert.equal(run(original).observationValid, true); controls++;
  assert.equal(run(original).passed, arm.outcome === 'success'); controls++;
  if (arm.outcome === 'success') continue;
  const positive = structuredClone(original);
  positive.after.prompts = structuredClone(positive.before.prompts);
  positive.after.raw = structuredClone(positive.before.raw);
  positive.after.storage = structuredClone(positive.before.storage);
  positive.after.ui.receipts = [];
  positive.after.ui.dialog = 'Original review with a new notice';
  positive.after.ui.text = 'Original library, retained review and new notice';
  positive.after.ui.review = {
    sameNode: true, focusInside: true, applyEnabled: true, viewport: { width: 1280, height: 900 },
    notices: [{ role: 'status', focus: true, hitOwned: true,
      text: arm.id === 'new-invalid-safe' ? 'Invalid prompt data. Choose another backup.' : 'Invalid prompt data. Try Merge safely.',
      rect: { x: 100, y: 100, width: 500, height: 50 },
      textRects: [{ x: 100, y: 105, width: 450, height: 18 }],
      clientWidth: 500, clientHeight: 50, scrollWidth: 500, scrollHeight: 50,
      clippingBounds: [
        { owner: 'notice', x: 100, y: 100, width: 500, height: 50, clipX: true, clipY: true },
        { owner: 'active-dialog', x: 50, y: 50, width: 1000, height: 700, clipX: true, clipY: true }
      ] }]
  };
  positive.outcomeAX = [{ role: 'status', name: '', backendNodeId: 42 }];
  positive.noticeNodeBindings = [{ backendNodeId: 42, role: 'status',
    text: positive.after.ui.review.notices[0].text, connected: true, sameReview: true }];
  assert(run(positive).passed); controls++;
  const rejects = [
    ['new-recovery-write', r => { r.after.storage[safetyKey] += ' '; }],
    ['changed-native-index', r => { r.after.raw.prompts[0].commandTokens.push('/unexpected'); }],
    ['changed-setting', r => { r.after.settings.theme = 'dark'; }],
    ['runtime-usage-write', r => { r.after.ui.receipts.push({ message: { type: 'PROMPTS_RECORD_USAGE' } }); }],
    ['global-not-modal', r => { r.after.ui.dialog = null; }],
    ['different-modal', r => { r.after.ui.review.sameNode = false; }],
    ['busy', r => { r.after.ui.review.applyEnabled = false; }],
    ['focus-outside', r => { r.after.ui.review.focusInside = false; }],
    ['notice-not-focused', r => { r.after.ui.review.notices[0].focus = false; }],
    ['missing-role', r => { r.after.ui.review.notices[0].role = null; }],
    ['missing-AX-role', r => { r.outcomeAX = []; }],
    ['unrelated-AX-status', r => { r.outcomeAX[0].backendNodeId = 99; }],
    ['different-DOM-notice-text', r => { r.noticeNodeBindings[0].text = 'Unrelated status'; }],
    ['line-clamped-text-box-fits', r => { r.after.ui.review.notices[0].textRects.push({ x: 100, y: 160, width: 450, height: 18 }); }],
    ['hidden-overflow-text', r => { r.after.ui.review.notices[0].scrollHeight = 100; }],
    ['modal-clips-text', r => { r.after.ui.review.notices[0].clippingBounds[1].height = 60; }],
    ['duplicate-notice', r => { r.after.ui.review.notices.push(structuredClone(r.after.ui.review.notices[0])); }],
    ['hidden-notice', r => { r.after.ui.review.notices[0].rect.height = 0; }],
    ['clipped-notice', r => { r.after.ui.review.notices[0].rect.y = 899; }],
    ['covered-notice', r => { r.after.ui.review.notices[0].hitOwned = false; }],
    ['vague-guidance', r => { r.after.ui.review.notices[0].text = 'Could not import.'; }],
    ['uncertain-outcome', r => { r.after.ui.text += ' The import outcome could not be confirmed.'; }],
    ['repeat-Apply', r => { r.after.ui.gestures.push(structuredClone(r.after.ui.gestures.find(e => e.type === 'click' && e.label?.trim() === 'Apply import'))); }]
  ];
  for (const [label, mutate] of rejects) {
    const damaged = structuredClone(positive); mutate(damaged);
    assert.equal(run(damaged).passed, false, arm.id + ':' + label); controls++;
  }
}
const validOutcomes = fixtures.cases.map(() => ({ observationValid: true }));
assert(completedSequenceValid(baseline, validOutcomes, fixtures.cases.length)); controls++;
for (const change of [
  r => { r.outcome = 'inconclusive-overall-cap'; },
  r => { r.overallExpired = true; },
  r => { r.operationCapObserved = true; },
  r => { r.rawCapExceeded = true; },
  r => { r.observerFailure = 'First fault'; },
  r => { r.cleanup.error = 'Could not close'; },
  r => { r.cases[0].cleanupError = 'Case cleanup fault'; }
]) {
  const invalid = structuredClone(baseline); change(invalid);
  assert.equal(completedSequenceValid(invalid, validOutcomes, fixtures.cases.length), false); controls++;
}
console.log(JSON.stringify({ kind: 'Synthetic fixed scorer controls', controls, passed: controls, browserLaunches: 0, productExecutions: 0 }));
