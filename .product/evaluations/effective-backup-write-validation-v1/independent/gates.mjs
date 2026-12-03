import { isDeepStrictEqual as equal } from "node:util";
import { createHash } from "node:crypto";
import { expectedStoredPrompts } from "../../popup-library-readiness-discovery-v1/fixture-identity.mjs";
const safetyKey = "promptdeck:last-pre-import-backup";
const refusal = "Invalid PROMPTS_REPLACE_ALL message: prompts must be valid prompts.";
const hash = (value) => createHash("sha256").update(value).digest("hex");
const sorted = (records) => [...records || []].sort((a, b) => a.id.localeCompare(b.id));
const writes = (state) => state.ui.receipts.filter((receipt) => ["PROMPTS_REPLACE_ALL", "SETTINGS_SAVE", "PROMPTS_SAVE", "PROMPTS_DELETE", "PROMPTS_RECORD_USAGE"].includes(receipt.message.type));
const clicks = (state, label) => state.ui.gestures.filter((event) => event.type === "click" && event.trusted && event.label.trim() === label).length;
const modes = (state) => state.ui.gestures.filter((event) => event.type === "click" && event.trusted && /^(Merge safely|Merge and update)/.test(event.label.trim())).map((event) => event.label.trim().startsWith("Merge safely") ? "Merge safely" : "Merge and update");
function noticeFits(notice) {
  const rectangles = (notice.textRects || []).filter((rect) => rect.width > 0 && rect.height > 0);
  const clips = notice.clipping || [];
  return rectangles.length > 0 && clips.length >= 2 && clips.slice(0, 2).every((clip) => clip.clipX === true && clip.clipY === true) && rectangles.every((rect) => clips.every((clip) => (!clip.clipX || Number.isFinite(rect.left) && Number.isFinite(rect.right) && rect.left >= clip.left - 1 && rect.right <= clip.right + 1) && (!clip.clipY || Number.isFinite(rect.top) && Number.isFinite(rect.bottom) && rect.top >= clip.top - 1 && rect.bottom <= clip.bottom + 1)));
}
function exposedNotice(state, notice) {
  const nodes = state.ui.ax;
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const normalized = (text) => (text || "").replace(/\s+/g, " ").trim();
  const dialogAncestor = (node) => {
    for (let parent = byId.get(node.parentId); parent; parent = byId.get(parent.parentId)) {
      if (parent.role === "dialog" && !parent.ignored) return true;
    }
    return false;
  };
  const descendantText = (node) => {
    const descendants = nodes.filter((child) => child.parentId === node.id);
    return [node.ignored ? "" : node.name, ...descendants.map(descendantText)].join(" ");
  };
  return nodes.some((node) => !node.ignored && Number.isInteger(notice.backendDOMNodeId) && node.backendDOMNodeId === notice.backendDOMNodeId && node.role === notice.role && dialogAncestor(node) && normalized(descendantText(node)).includes(normalized(notice.text)));
}
function exactState(state, prompts, fixture, before) {
  return equal(sorted(state.prompts), sorted(prompts)) && equal(sorted(state.raw.prompts), sorted(expectedStoredPrompts(prompts))) && equal(state.settings, fixture.settings) && equal(state.storage["promptdeck.settings"], fixture.settings) && equal(state.raw.meta, before.raw.meta) && equal(state.raw.stores, before.raw.stores) && state.raw.version === before.raw.version;
}
function freshRecovery(state, before, earliest, start, end) {
  try {
    const text = state.storage[safetyKey], backup = JSON.parse(text);
    const expected = { kind: "promptdeck.backup", schemaVersion: 1, appVersion: "0.1.0", exportedAt: backup.exportedAt, data: { prompts: before.prompts, settings: before.settings } };
    return text !== earliest && text === JSON.stringify(expected, null, 2) && equal(backup, expected) && Date.parse(backup.exportedAt) >= start && Date.parse(backup.exportedAt) <= end;
  } catch {
    return false;
  }
}
function actionableNotice(notice) {
  return notice.visible && noticeFits(notice) && /invalid|malformed|not valid|cannot|unsupported|unusable|incompatible|missing/i.test(notice.text) && /prompt|backup|history|version/i.test(notice.text) && /merge safely/i.test(notice.text);
}
function firstOutcomeReady() {
  const dialog = document.querySelector("dialog[open]");
  const delivered = window.observerReceipts.some((receipt) => receipt.message.type === "PROMPTS_REPLACE_ALL" && Object.hasOwn(receipt, "reply"));
  if (!dialog) return delivered;
  if (dialog !== window.o98Dialog || dialog.getAttribute("aria-busy") === "true" || dialog.querySelector('[aria-busy="true"]')) return false;
  const apply = [...dialog.querySelectorAll("button")].find((button) => button.textContent.trim() === "Apply import");
  const notices = [...dialog.querySelectorAll('[role="alert"],[role="status"],[aria-live]')].map((element) => element.textContent.trim());
  return Boolean(apply && !apply.disabled && notices.some((text) => text && !/^Importing(?:\s+(?:backup|prompts))?(?:…|\.\.\.)?$/i.test(text)));
}
function assess(record, fixture, fileText, earlier) {
  const { before, preview, declined, selectedSafe, completed } = record;
  const checks = {
    exactSetup: Boolean(before) && exactState(before, [fixture.incumbent], fixture, before) && equal(before.raw.meta, [{ key: "seeded", value: true }]) && equal([...before.raw.stores].sort(), ["meta", "prompts"]) && before.storage[safetyKey] === earlier,
    exactSingleFile: hash(fileText) === fixture.files[fixture.fileName] && record.fileReads?.length === 1 && record.fileReads[0].name === fixture.fileName && record.fileReads[0].text === fileText && record.fileReads[0].bytes === Buffer.byteLength(fileText) && Number.isFinite(record.fileReads[0].startedAt) && Number.isFinite(record.fileReads[0].completedAt) && record.fileReads[0].completedAt >= record.fileReads[0].startedAt,
    actualUpdatePreview: preview?.ui.dialog?.same === true && preview.ui.dialog.mode === "Merge and update" && equal(preview.ui.dialog.plan, fixture.expectedPlan) && preview.ui.dialog.settings === "Not included" && preview.ui.dialog.promptCount === 2 && preview.ui.dialog.versions === 4 && preview.ui.dialog.text.includes(fixture.fileName),
    trustedFirstApply: Boolean(declined) && clicks(declined, "Apply import") === 1 && equal(modes(declined), ["Merge and update"]),
    samePreviewDecline: declined?.ui.dialog?.same === true && declined.ui.dialog.mode === "Merge and update",
    declinedInsideFocus: declined?.ui.dialog?.focusInside === true && declined.ui.dialog.focus?.hitOwned === true,
    declinedActionableNotice: declined?.ui.dialog?.notices.some(actionableNotice) === true,
    declinedStatusExposure: declined?.ui.dialog?.notices.some((notice) => actionableNotice(notice) && ["alert", "status"].includes(notice.role) && exposedNotice(declined, notice)) === true,
    declinedNoWrite: Boolean(declined) && writes(declined).length === 0,
    declinedDataExact: Boolean(declined) && exactState(declined, [fixture.incumbent], fixture, before),
    earlierRecoveryPreserved: declined?.storage[safetyKey] === earlier,
    samePreviewSafeChoice: selectedSafe?.ui.dialog?.same === true && selectedSafe.ui.dialog.mode === "Merge safely" && selectedSafe.ui.dialog.focusInside === true && selectedSafe.ui.dialog.focus?.hitOwned === true && equal(selectedSafe.ui.dialog.plan, fixture.expectedPlan) && selectedSafe.ui.dialog.settings === "Not included" && equal(modes(selectedSafe), ["Merge and update", "Merge safely"]) && clicks(selectedSafe, "Apply import") === 1 && writes(selectedSafe).length === 0,
    safeChoiceStateUnchanged: Boolean(selectedSafe) && exactState(selectedSafe, [fixture.incumbent], fixture, before) && selectedSafe.storage[safetyKey] === earlier,
    trustedSecondApply: Boolean(completed) && clicks(completed, "Apply import") === 2 && equal(modes(completed), ["Merge and update", "Merge safely"]),
    onlyExactSafeReplacement: Boolean(completed) && equal(writes(completed), [{ message: { type: "PROMPTS_REPLACE_ALL", prompts: [fixture.incumbent, fixture.validNew], expectedPrompts: [fixture.incumbent] }, reply: { ok: true } }]),
    completedDataExact: Boolean(completed) && exactState(completed, [fixture.incumbent, fixture.validNew], fixture, before),
    freshTruthfulRecovery: Boolean(completed) && freshRecovery(completed, before, earlier, record.safeApplyStartedAt, record.completedAt),
    truthfulCompletion: !completed?.ui.dialog && completed?.ui.text.includes("Import complete: 1 added, 1 skipped") === true && !/outcome could not be confirmed/i.test(completed.ui.text)
  };
  const knownBaselineRefusal = Boolean(declined && !declined.ui.dialog && checks.exactSetup && checks.exactSingleFile && checks.actualUpdatePreview && checks.trustedFirstApply && equal(writes(declined), [{ message: { type: "PROMPTS_REPLACE_ALL", prompts: [fixture.malformedConflict, fixture.validNew], expectedPrompts: [fixture.incumbent] }, reply: { ok: false, error: refusal } }]) && exactState(declined, [fixture.incumbent], fixture, before) && freshRecovery(declined, before, earlier, record.firstApplyStartedAt, record.declinedAt) && declined.ui.text.includes(refusal) && declined.ui.text.includes("The import outcome could not be confirmed.") && record.safeBranchSkipped === "Known closed-preview refusal; no reopen, reselection or retry");
  return { checks, passed: Object.values(checks).every(Boolean), knownBaselineRefusal };
}
function finalize(record) {
  const states = [record.before, record.preview, record.declined, record.selectedSafe, record.completed].filter(Boolean);
  const guards = states.length >= 3 && states.every((state) => state.ui.guard.intact && state.ui.guard.calls.length === 0 && state.peerGuard.intact && state.peerGuard.calls.length === 0) && record.peerGuard?.denied === 4 && record.importerGuard?.denied === 4 && record.errors.length === 0 && record.dialogs.length === 0 && record.blockedRequests.length === 0;
  const deadlineMet = Number.isFinite(record.deadlineAt) && Number.isFinite(record.finalizedAt) && record.finalizedAt < record.deadlineAt;
  const clean = deadlineMet && guards && !record.failure && !record.overallExpired && !record.operationExpired && !record.rawCapExceeded && !record.expiredDuringLaunch && record.closeEvent === true && record.closed === true && record.profileRemoved === true && !record.cleanupError;
  return { guards, clean, passed: clean && record.assessment?.passed === true, validBaselineEvidence: clean && record.assessment?.knownBaselineRefusal === true };
}
export {
  assess,
  exactState,
  finalize,
  firstOutcomeReady,
  freshRecovery,
  noticeFits,
  refusal,
  safetyKey
};
