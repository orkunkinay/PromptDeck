import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { assessArm, summarizeArms } from './gates.mjs';
const fixture = JSON.parse(await fs.readFile(new URL('./fixture.json', import.meta.url)));
const old = fixture.beforeSettings;
const newer = { ...old, ...fixture.externalChanges };
const beforePrompts = fixture.beforePrompts;
const incoming = fixture.backup.data.prompts;
const snapshot = (settings, prompts) => ({ settings: structuredClone(settings), prompts: structuredClone(prompts),
  storage: { stored: { 'promptdeck.settings': structuredClone(settings) }, rawPrompts: prompts.map(p => ({...structuredClone(p), commandTokens: [p.command, ...p.aliases]})) },
  ui: { receipts: [], specific: [], guard: { intact: true, calls: [] } },
  peer: { specific: [], guard: { intact: true, calls: [] } } });
function sample({ write = 'stale', rawMismatch = false, mode = 'merge-update' } = {}) {
  const before = snapshot(old, beforePrompts);
  const preview = snapshot(old, beforePrompts);
  preview.ui.settingsIncludedText = 'Not included';
  preview.ui.settingsChangeCount = '0';
  preview.ui.selectedModeTitles = [mode === 'merge-update' ? 'Merge and update' : 'Merge safely'];
  preview.ui.receipts = [
    { message: { type: 'SETTINGS_GET' }, reply: { ok: true, data: structuredClone(old) } },
    { message: { type: 'PROMPTS_LIST' }, reply: { ok: true, data: structuredClone(beforePrompts) } }
  ];
  const preApply = snapshot(newer, beforePrompts);
  preApply.ui.selectedModeTitles = [...preview.ui.selectedModeTitles];
  const finalSettings = write === 'stale' ? old : newer;
  const after = snapshot(finalSettings, [...beforePrompts, ...incoming]);
  after.ui.receipts = [{ message: { type: 'PROMPTS_REPLACE_ALL', expectedPrompts: beforePrompts, prompts: after.prompts }, reply: { ok: true } }];
  if (write !== 'none') after.ui.receipts.push({ message: { type: 'SETTINGS_SAVE', settings: write === 'stale' ? old : { ...old, trigger: 'fuzzy-only' } }, reply: { ok: true } });
  after.storage.recovery = { data: { prompts: beforePrompts, settings: newer } };
  after.ui.specific = [
    { control: 'mode', title: preview.ui.selectedModeTitles[0], trusted: true },
    { control: 'apply', trusted: true }
  ];
  after.peer.specific = [
    { control: 'trigger', type: 'input', value: fixture.externalChanges.trigger, trusted: true },
    { control: 'theme', type: 'change', value: fixture.externalChanges.theme, trusted: true },
    { control: 'theme', type: 'keydown', key: 'ArrowDown', trusted: true }
  ];
  if (rawMismatch) after.storage.stored['promptdeck.settings'] = { ...finalSettings, theme: 'system' };
  return { mode, externalEdit: true, previewStartReceipt: 0, receiptsBeforeApply: 0,
    errors: [], blockedRequests: [], dialogs: [], states: [before, preview, preApply, after] };
}
const support = assessArm(sample(), fixture);
assert(support.valid && support.supportsStaleReplay);
const zeroWrite = assessArm(sample({ write: 'none' }), fixture);
assert(zeroWrite.valid && !zeroWrite.supportsStaleReplay && zeroWrite.expectedPreferencesPreserved);
const fuzzyWrite = assessArm(sample({ write: 'fuzzy' }), fixture);
assert(fuzzyWrite.valid && !fuzzyWrite.supportsStaleReplay);
const mismatch = assessArm(sample({ rawMismatch: true }), fixture);
assert(!mismatch.valid && !mismatch.supportsStaleReplay && !mismatch.validity.rawSettingsAgreeEveryCheckpoint);
const safe = assessArm(sample({ write: 'none', mode: 'merge-safe' }), fixture);
assert(safe.valid && !safe.supportsStaleReplay);
const extraWrite = sample();
extraWrite.states[3].ui.receipts.push(extraWrite.states[3].ui.receipts[1]);
assert(!assessArm(extraWrite, fixture).valid);
const badTrust = sample();
badTrust.states[3].peer.specific[1].trusted = false;
assert(!assessArm(badTrust, fixture).valid);
const stalePreviewRead = sample();
stalePreviewRead.states[1].ui.receipts[0].reply.data = newer;
assert(!assessArm(stalePreviewRead, fixture).valid);
const rawPromptMismatch = sample();
rawPromptMismatch.states[3].storage.rawPrompts[0].title = 'Unexpected raw record';
assert(!assessArm(rawPromptMismatch, fixture).valid);
function threeArms(primaryWrite = 'stale') {
  const primary = sample({write: primaryWrite});
  primary.id = 'merge-update-external';
  const noEdit = sample();
  noEdit.id = 'merge-update-no-edit';
  noEdit.externalEdit = false;
  noEdit.states[2].settings = structuredClone(old);
  noEdit.states[2].storage.stored['promptdeck.settings'] = structuredClone(old);
  noEdit.states[3].storage.recovery.data.settings = structuredClone(old);
  const safeArm = sample({write: 'none', mode: 'merge-safe'});
  safeArm.id = 'merge-safe-external';
  const arms = [primary, noEdit, safeArm];
  for (const arm of arms) arm.assessment = assessArm(arm, fixture);
  return arms;
}
assert(summarizeArms(threeArms(), fixture).supportsScopedStaleReplay);
const validFalsification = summarizeArms(threeArms('none'), fixture);
assert(validFalsification.allArmsValid && validFalsification.outcome.startsWith('valid-falsification'));
const failingControl = threeArms();
failingControl[2].assessment.expectedPreferencesPreserved = false;
assert(!summarizeArms(failingControl, fixture).supportsScopedStaleReplay);
assert(!summarizeArms(threeArms().slice(0, 2), fixture).allArmsValid);
console.log(JSON.stringify({ kind: 'offline-independent-observation-gate-controls', passed: 13, total: 13,
  controls: ['exact-support', 'zero-write-valid-falsification', 'fuzzy-write-no-support', 'raw-mismatch-invalid', 'merge-safe-zero-valid', 'extra-write-invalid', 'specific-untrusted-theme-invalid', 'wrong-preview-read-invalid', 'raw-prompt-mismatch-invalid', 'all-controls-required-for-support', 'valid-zero-write-summary-falsification', 'failed-control-blocks-support', 'incomplete-summary-invalid'], browserLaunches: 0 }));
