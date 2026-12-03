// Prospective pure controls. Do not execute until the named freeze is released.
import fs from 'node:fs/promises';
import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateArm, expectedOutgoing, refusal, safetyKey } from './gates.mjs';
import { expectedStoredPrompts } from '../popup-library-readiness-discovery-v1/fixture-identity.mjs';
import { createHash } from 'node:crypto';
const fixtures = JSON.parse(await fs.readFile(new URL('./fixtures.json', import.meta.url)));
const earlierRecovery = await fs.readFile(new URL('./earlier-recovery.json', import.meta.url), 'utf8');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
async function completeEvidence(arm) {
  const outgoing = expectedOutgoing(fixtures, arm);
  const fileText = await fs.readFile(new URL(arm.file, import.meta.url), 'utf8');
  const stamp = '2026-03-01T00:00:00.000Z';
  const state = prompts => ({ prompts, settings: fixtures.settings,
    raw: { version: 1, stores: ['meta', 'prompts'], meta: [{ key: 'seeded', value: true }], prompts: expectedStoredPrompts(prompts) },
    storage: { 'promptdeck.settings': fixtures.settings, [safetyKey]: earlierRecovery },
    ui: { text: '', dialog: null, receipts: [], gestures: [], guard: { intact: true, calls: [] } } });
  const before = state([fixtures.incumbent]);
  const after = state(arm.outcome === 'success' ? outgoing : [fixtures.incumbent]);
  after.storage[safetyKey] = JSON.stringify({ kind: 'promptdeck.backup', schemaVersion: 1, appVersion: '0.1.0',
    exportedAt: stamp, data: { prompts: before.prompts, settings: fixtures.settings } }, null, 2);
  after.ui.text = arm.outcome === 'success' ? 'Import complete: 1 added' : 'The import outcome could not be confirmed. Review the library.';
  after.ui.receipts = [{ message: { type: 'PROMPTS_REPLACE_ALL', prompts: outgoing, expectedPrompts: [fixtures.incumbent] },
    reply: arm.outcome === 'success' ? { ok: true } : { ok: false, error: refusal } }];
  after.ui.gestures = [{ type: 'click', trusted: true, label: arm.mode === 'merge-safe' ? 'Merge safely' : 'Merge and update' },
    { type: 'click', trusted: true, label: 'Apply import' }];
  const record = { before, after, fileSha256: sha(fileText), fileReads: [{ name: arm.file, bytes: Buffer.byteLength(fileText), text: fileText, startedAt: 1, completedAt: 2 }],
    previewVisible: true, previewMode: arm.mode, previewPlan: { newPrompts: 1, unchanged: 0, versionMerges: 0,
      conflicts: arm.id === 'new-invalid-safe' ? 0 : 1, settings: 'Not included' },
    applyStartedAt: Date.parse(stamp), afterAt: Date.parse(stamp) + 1,
    peerGuard: { denied: 4 }, importerGuard: { denied: 4 }, errors: [], dialogs: [], blockedRequests: [],
    profilePath: "/owned-synthetic/profile", contextAssigned: true, closed: true, closeEvent: true, profileRemoved: true };
  return { fixtures, arm, record, fileText, earlierRecovery };
}
for (const arm of fixtures.cases) test(`${arm.id}: complete receipt and nonvacuous negative controls`, async () => {
  const complete = await completeEvidence(arm);
  assert.equal(evaluateArm(complete).valid, true);
  for (const corrupt of [
    value => { value.record.fileReads[0].text += ' '; },
    value => { delete value.record.fileReads[0].completedAt; },
    value => { value.record.after.ui.gestures = []; },
    value => { value.record.after.ui.gestures.at(-1).trusted = false; },
    value => { value.record.previewMode = 'replace'; },
    value => { value.record.after.ui.receipts = []; },
    value => { delete value.record.after.ui.receipts[0].reply; },
    value => { value.record.after.ui.receipts[0].message.prompts = []; },
    value => { value.record.after.raw.prompts = []; },
    value => { value.record.after.storage[safetyKey] = earlierRecovery; },
    value => { value.record.after.ui.guard.calls.push('writeText'); },
    value => { value.record.closed = false; },
    value => { value.record.contextAssigned = false; },
    value => { delete value.record.profilePath; },
    value => { value.record.overallExpired = true; }
  ]) {
    const damaged = structuredClone(complete);
    corrupt(damaged);
    assert.equal(evaluateArm(damaged).valid, false);
  }
  const unexpectedState = structuredClone(complete);
  unexpectedState.record.after.prompts = [];
  unexpectedState.record.after.raw.prompts = [];
  const unexpected = evaluateArm(unexpectedState);
  assert.equal(unexpected.observationValid, true);
  assert.equal(unexpected.predictionMatches, false);
  assert.equal(unexpected.classification, 'unexpected-trustworthy-product-result');
  const differentWording = structuredClone(complete);
  differentWording.record.after.ui.text = 'Import refused: invalid version note. Review the original file.';
  if (arm.outcome === 'refusal') {
    const result = evaluateArm(differentWording);
    assert.equal(result.valid, true);
    assert.equal(result.unconfirmedWordingObserved, false);
  }
});
