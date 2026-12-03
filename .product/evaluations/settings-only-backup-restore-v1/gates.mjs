import { isDeepStrictEqual as equal } from "node:util";
import { expectedStoredPrompts } from "../popup-library-readiness-discovery-v1/fixture-identity.mjs";
const safetyKey = "promptdeck:last-pre-import-backup";
const sorted = (rows) => [...rows].sort((a, b) => a.id.localeCompare(b.id));
const writes = (state) => state.ui.receipts.filter((r) => !["PROMPTS_LIST", "SETTINGS_GET"].includes(r.message.type));
const clicks = (state, label) => state.ui.gestures.filter((e) => e.type === "click" &&
   e.trusted &&
   e.label.trim() === label).length;
const sameData = (a, b) => equal(a.raw, b.raw) &&
   equal(a.settings, b.settings) &&
   equal(a.storage, b.storage) &&
   equal(sorted(a.prompts), sorted(b.prompts)) &&
   equal(a.ui.editor, b.ui.editor);
function assess(record, protocol, backup, earlier) {
  const { before, preview, cancelled, confirmedPreview, applied, reloaded } = record;
  const ownerProof = (choice, state, hash = protocol.fixtureSha256, filename = protocol.fixture) => {
    const expected = { documentId: state.ui.documentId, url: record.managerUrl };
    return choice?.sha256 === hash &&
       choice.path.endsWith("/" + filename) &&
       choice.multiple === false &&
       choice.input?.tag === "INPUT" &&
       choice.input.type === "file" &&
       choice.input.accept === "application/json" &&
       choice.input.multiple === false &&
       choice.input.connected &&
       choice.input.sameInput &&
       choice.input.ownerDocumentMatches &&
       choice.input.ownerFrameIsMain &&
       choice.input.ownerUrl === record.managerUrl &&
       equal(choice.mainBefore, expected) &&
       equal(choice.mainAfterChooser, expected) &&
       equal(choice.mainAfterRead, expected) &&
       state.ui.url === record.managerUrl &&
       typeof expected.documentId === "string" &&
       expected.documentId.length > 0;
  };
  const previewProof = (state) => state?.ui.dialog?.filename === protocol.fixture &&
     state.ui.dialog.prompts === 0 &&
     state.ui.dialog.settings === "Included" &&
     state.ui.dialog.restoreButtons === 1 &&
     state.ui.dialog.cancelButtons === 2 &&
     state.ui.dialog.applyButtons === 0 &&
     /settings.only|only.*settings|no prompts|without.*prompts/i.test(state.ui.dialog.text);
  const native = (state) => equal(sorted(state.raw.prompts), sorted(expectedStoredPrompts(state.prompts))) &&
     equal(state.storage["promptdeck.settings"], state.settings);
  const mutation = writes(applied);
  const checks = {

    exactProfile: record.id === "empty" ? before.prompts.length === 0 &&
       equal(record.deleteWrites, [{
      message: { type: "PROMPTS_REPLACE_ALL", prompts: [], expectedPrompts: record.preDelete.prompts },
      reply: { ok: true }
    }]) &&
       record.deletion?.handled === true &&
       record.deletion.message === protocol.deleteQuestion &&
       record.deletion.type === "confirm" : before.prompts.length > 0 &&
       before.storage[safetyKey] === earlier,

    ordinaryPopulatedControl: record.id === "empty" ||
       Boolean(record.bankControl &&
       ownerProof(record.bankControl.choice, record.bankControl.before, protocol.recoverySha256, "populated-bank.json") &&
       record.bankControl.read.text === earlier &&
       record.bankControl.read.bytes === Buffer.byteLength(earlier) &&
       record.bankControl.preview.ui.dialog?.prompts === JSON.parse(earlier).data.prompts.length &&
       !record.bankControl.cancelled.ui.dialog &&
       sameData(record.bankControl.before, record.bankControl.cancelled) &&
       writes(record.bankControl.cancelled).length === 0 &&
       clicks(record.bankControl.cancelled, "Cancel") === 1),

    exactCurrent: before.settings.trigger === protocol.currentTrigger &&
       record.currentSettingsReceipt?.reply?.ok === true &&
       equal(record.currentSettingsReceipt.message.settings, before.settings) &&
       equal(record.currentSettingsReceipt.reply.data, before.settings),

    nativeSnapshots: [before, preview, cancelled, confirmedPreview, applied, reloaded].every(native),

    firstChooser: ownerProof(record.choices[0], before),

    secondChooser: ownerProof(record.choices[1], cancelled),

    exactFileReads: record.fileReads.length === 2 &&
       record.fileReads.every((r) => r.text === record.fixtureText &&
       r.bytes === protocol.fixtureBytes &&
       r.name === protocol.fixture &&
       r.completedAt >= r.startedAt),

    namedSettingsOnly: previewProof(preview) &&
       previewProof(confirmedPreview),

    noPreconsentWrites: writes(preview).length === 0 &&
       writes(cancelled).length === 0 &&
       writes(confirmedPreview).length === 0 &&
       sameData(before, preview) &&
       sameData(before, cancelled) &&
       sameData(before, confirmedPreview),

    realCancel: clicks(cancelled, "Cancel") === 1 &&
       !cancelled.ui.dialog &&
       record.cancelSelection.matchCount === 2 &&
       record.cancelSelection.selectedIndex === 0,

    explicitRestore: clicks(applied, "Restore settings") === 1 &&
       clicks(applied, "Apply import") === 0,

    settingsOnlyOnce: equal(mutation, [{
      message: { type: "SETTINGS_SAVE", settings: backup.data.settings },
      reply: { ok: true, data: backup.data.settings }
    }]),

    exactRestoredSettings: equal(applied.settings, backup.data.settings) &&
       equal(reloaded.settings, backup.data.settings) &&
       reloaded.ui.trigger === protocol.restoredTrigger &&
       reloaded.ui.triggerVisible === true &&
       writes(reloaded).length === 0,

    allPromptsAndRecoveryExact: [preview, cancelled, confirmedPreview, applied, reloaded].every((s) => equal(s.raw, before.raw) &&
       equal(sorted(s.prompts), sorted(before.prompts)) &&
       s.storage[safetyKey] === before.storage[safetyKey]),

    editorPreserved: [cancelled, applied, reloaded].every((s) => equal(s.ui.editor, before.ui.editor)),

    truthfulFeedback: !applied.ui.dialog &&
       /settings.*restored|restored.*settings/i.test(applied.ui.text) &&
       !/could not be confirmed|unconfirmed/i.test(applied.ui.text),

    genuineReload: reloaded.ui.documentId !== applied.ui.documentId,

    guarded: record.states.every((s) => s.ui.guard.intact &&
       !s.ui.guard.calls.length &&
       s.peerGuard.intact &&
       !s.peerGuard.calls.length) &&
       record.errors.length === 0 &&
       record.unexpectedDialogs.length === 0 &&
       record.blockedRequests.length === 0

  };
  return { checks, passed: Object.values(checks).every(Boolean) };
}
function finalize(record) {
  return Boolean(record.assessment?.passed &&
     !record.failure &&
     !record.cleanupError &&
     !record.expired &&
     record.closed &&
     record.closeEvent &&
     record.profileRemoved &&
     record.finalizedAt < record.deadlineAt);
}
export {
  assess,
  finalize,
  safetyKey
};
