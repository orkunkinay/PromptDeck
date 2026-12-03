import { isDeepStrictEqual as equal } from "node:util";
import { createHash } from "node:crypto";
import { expectedStoredPrompts } from "../popup-library-readiness-discovery-v1/fixture-identity.mjs";
const safetyKey = "promptdeck:last-pre-import-backup";
const sorted = (rows) => [...rows].sort((a, b) => a.id.localeCompare(b.id));
const sha = (text) => createHash("sha256").update(text).digest("hex");
const mutations = (state) => state.ui.receipts.filter((r) => ["PROMPTS_REPLACE_ALL", "SETTINGS_SAVE", "PROMPTS_SAVE", "PROMPTS_DELETE", "PROMPTS_DUPLICATE", "PROMPTS_RECORD_USAGE"].includes(r.message.type));
function sameStore(a, b) {
  return equal(a.raw, b.raw) &&
     equal(a.storage, b.storage) &&
     equal(a.settings, b.settings) &&
     equal(sorted(a.prompts), sorted(b.prompts));
}
function exportExact(file, state) {
  try {
    const parsed = JSON.parse(file.text);
    return equal(file.backup, parsed) &&
       file.bytes === Buffer.byteLength(file.text) &&
       file.sha256 === sha(file.text) &&
       file.mode === 256 &&
       typeof file.path === "string" &&
       file.path.endsWith("/" + file.filename) &&
       /^promptdeck-backup-\d{4}-\d{2}-\d{2}\.json$/.test(file.filename) &&
       [file.startedAt, file.completedAt].map((at) => `promptdeck-backup-${new Date(at).toISOString().slice(0, 10)}.json`).includes(file.filename) &&
       parsed.kind === "promptdeck.backup" &&
       parsed.schemaVersion === 1 &&
       parsed.appVersion === "0.1.0" &&
       Date.parse(parsed.exportedAt) >= file.startedAt &&
       Date.parse(parsed.exportedAt) <= file.completedAt &&
       equal(sorted(parsed.data.prompts), sorted(state.prompts)) &&
       equal(parsed.data.settings, state.settings);
  } catch {
    return false;
  }
}
function emptyTerminalEvidence({ filename, copy }) {
  const matches = [...document.querySelectorAll("p")].filter((element) => element.textContent.trim() === copy);
  if (matches.length) return { kind: "exact-empty-copy", text: copy, matchCount: matches.length };
  const dialog = document.querySelector("dialog[open]");
  const heading = dialog ? [...dialog.querySelectorAll("h2")].find((element) => element.textContent.trim() === "Backup file") : null;
  if (heading?.nextElementSibling?.textContent === filename) return { kind: "named-preview", filename };
  return false;
}
function assess(record, protocol) {
  const states = Object.fromEntries(record.states.map((state) => [state.label, state]));
  const { configured, populatedPreview, populatedCancelled, deleted, emptyReloaded, currentConfigured, emptyOutcome, emptyCancelled } = states;
  const exactNative = (state) => equal(sorted(state.raw.prompts), sorted(expectedStoredPrompts(state.prompts))) &&
     equal(state.storage["promptdeck.settings"], state.settings) &&
     equal(state.raw.meta, [{ key: "seeded", value: true }]);
  const choice = (index, file, state) => {
    const picked = record.choices[index], read = record.fileReads[index];
    return picked?.path === file.path &&
       picked.sha256 === file.sha256 &&
       picked.filename === file.filename &&
       picked.chooserType === "filechooser" &&
       picked.multiple === false &&
       picked.input?.tag === "INPUT" &&
       picked.input.type === "file" &&
       picked.input.accept === "application/json" &&
       picked.input.multiple === false &&
       picked.input.connected === true &&
       picked.input.sameInput === true &&
       picked.input.ownerDocumentMatches === true &&
       picked.input.ownerFrameIsMain === true &&
       (picked.input.documentId === undefined || picked.input.documentId === picked.documentId) &&
       typeof record.managerUrl === "string" && record.managerUrl.length > 0 &&
       picked.input.ownerUrl === record.managerUrl &&
       state.ui.url === record.managerUrl &&
       typeof state.ui.documentId === "string" && state.ui.documentId.length > 0 &&
       equal(picked.mainBefore, {documentId:state.ui.documentId,url:record.managerUrl}) &&
       equal(picked.mainAfterChooser, picked.mainBefore) &&
       equal(picked.mainAfterRead, picked.mainBefore) &&
       picked.documentId === state.ui.documentId &&
       read?.name === file.filename &&
       read.text === file.text &&
       read.bytes === file.bytes &&
       Number.isFinite(read.completedAt) &&
       read.completedAt >= read.startedAt;
  };
  const checks = {

    allNativeCaptures: record.states.every(exactNative),

    realConfiguredSettings: configured?.settings.trigger === protocol.exportedTrigger &&
       record.settingsWrites.length === 2 &&
       record.settingsWrites.every((r) => r.reply?.ok === true &&
       equal(r.message.settings, r.reply.data)) &&
       equal(record.settingsWrites[0].reply.data, configured.settings),

    populatedControlExport: configured?.prompts.length > 0 &&
       exportExact(record.exports.populated, configured),

    populatedOwnFileChoice: choice(0, record.exports.populated, configured),

    populatedPreview: populatedPreview?.ui.dialog?.filename === record.exports.populated.filename &&
       populatedPreview.ui.dialog.prompts === configured.prompts.length &&
       populatedPreview.ui.dialog.settings === "Included" &&
       populatedPreview.ui.dialog.cancelMatches === 2 &&
       populatedPreview.ui.dialog.trustedImportClicks === 1,

    populatedCancel: !populatedCancelled?.ui.dialog &&
       populatedCancelled.ui.cancelClicks === 1 &&
       equal(record.cancellations[0], { phase: "populated", matchCount: 2, selectedIndex: 0 }) &&
       sameStore(configured, populatedCancelled) &&
       mutations(populatedCancelled).length === 0,

    guardedNaturalDelete: record.deletionDialogs.length === 1 &&
       record.deletionDialogs[0].type === "confirm" &&
       record.deletionDialogs[0].message === protocol.deleteQuestion &&
       record.deletionDialogs[0].phase === "delete-library" &&
       record.deletionDialogs[0].handled === true &&
       equal(record.deleteWrites, [{
      message: { type: "PROMPTS_REPLACE_ALL", prompts: [], expectedPrompts: configured.prompts },
      reply: { ok: true }
    }]) &&
       deleted?.ui.deleteClicks === 1,

    naturalEmptyReload: deleted?.prompts.length === 0 &&
       emptyReloaded?.prompts.length === 0 &&
       equal(emptyReloaded.raw, deleted.raw) &&
       equal(emptyReloaded.settings, configured.settings) &&
       equal(emptyReloaded.storage, deleted.storage) &&
       record.emptyDocumentChanged === true,

    emptyOwnExport: record.exports.empty.backup.data.prompts.length === 0 &&
       exportExact(record.exports.empty, emptyReloaded),

    distinctCurrentSettings: currentConfigured?.prompts.length === 0 &&
       currentConfigured.settings.trigger === protocol.currentTrigger &&
       protocol.currentTrigger !== protocol.exportedTrigger &&
       equal({ ...configured.settings, trigger: protocol.currentTrigger }, currentConfigured.settings) &&
       equal(record.settingsWrites[1].reply.data, currentConfigured.settings),

    freshEmptyOwnChoice: choice(1, record.exports.empty, currentConfigured) &&
       record.fileReads.length === 2 &&
       currentConfigured.ui.emptyMatches.length === 0,

    terminalEvidence: record.emptyTerminal?.kind === "exact-empty-copy" ? record.emptyTerminal.text === protocol.emptyCopy &&
       record.emptyTerminal.matchCount > 0 &&
       record.emptyTerminal.matchCount === emptyOutcome.ui.emptyMatches.length : record.emptyTerminal?.kind === "named-preview" &&
       record.emptyTerminal.filename === record.exports.empty.filename &&
       emptyOutcome.ui.dialog?.filename === record.exports.empty.filename,

    emptyNoWritesOrRecovery: sameStore(currentConfigured, emptyOutcome) &&
       mutations(emptyOutcome).length === 0 &&
       emptyOutcome.ui.applyClicks === 0,

    neverApply: record.states.every((state) => state.ui.applyClicks === 0),

    emptyPreviewCancel: !emptyOutcome.ui.dialog ||
       Boolean(emptyCancelled &&
       !emptyCancelled.ui.dialog &&
       emptyCancelled.ui.cancelClicks === 1 &&
       equal(record.cancellations[1], { phase: "empty", matchCount: 2, selectedIndex: 0 }) &&
       sameStore(emptyOutcome, emptyCancelled)),

    guarded: record.states.every((s) => s.ui.guard.intact &&
       !s.ui.guard.calls.length &&
       s.peerGuard.intact &&
       !s.peerGuard.calls.length) &&
       record.errors.length === 0 &&
       record.blockedRequests.length === 0 &&
       record.unexpectedDialogs.length === 0

  };
  const visibleEmpty = emptyOutcome?.ui.emptyMatches.length === 1 &&
     emptyOutcome.ui.emptyMatches[0].text === protocol.emptyCopy &&
     emptyOutcome.ui.emptyMatches[0].visible === true;
  const namedPreview = emptyOutcome?.ui.dialog?.filename === record.exports.empty.filename;
  const contraryPreview = namedPreview &&
     emptyOutcome.ui.dialog.prompts === 0 &&
     emptyOutcome.ui.dialog.settings === "Included" &&
     emptyOutcome.ui.dialog.trustedImportClicks === 1;
  const classification = visibleEmpty &&
     !emptyOutcome.ui.dialog ? "visibly-sourced-empty-backup-rejection" : contraryPreview ? "contrary-empty-own-file-preview" : namedPreview ? "named-empty-preview-metadata-mismatch" : emptyOutcome?.ui.emptyMatches.length ? "empty-copy-present-visibility-unconfirmed" : "other-captured-outcome";
  return {
    checks,
    observationValid: Object.values(checks).every(Boolean),
    classification,
    visibleEmpty,
    contraryPreview
  };
}
function finalize(record) {
  const clean = record.closed === true &&
     record.closeEvent === true &&
     record.profileRemoved === true &&
     !record.failure &&
     !record.cleanupError &&
     !record.expired &&
     !record.operationExpired &&
    !record.rawCapExceeded &&
     record.finalizedAt < record.deadlineAt;
  return { clean, validObservation: clean &&
     record.assessment?.observationValid === true };
}
export {
  assess,
  emptyTerminalEvidence,
  exportExact,
  finalize,
  safetyKey,
  sameStore
};
