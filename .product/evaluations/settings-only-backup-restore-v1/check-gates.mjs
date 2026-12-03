import fs from "node:fs/promises";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { assess, finalize, safetyKey } from "./gates.mjs";
import { expectedStoredPrompts } from "../popup-library-readiness-discovery-v1/fixture-identity.mjs";
const protocol = JSON.parse(await fs.readFile(new URL("./protocol.json", import.meta.url)));
const text = await fs.readFile(new URL("./" + protocol.fixture, import.meta.url), "utf8");
const earlier = await fs.readFile(new URL("./" + protocol.recovery, import.meta.url), "utf8");
const backup = JSON.parse(text), bank = JSON.parse(earlier), hash = (v) => createHash("sha256").update(v).digest("hex");
assert.equal(Buffer.byteLength(text), 432);
assert.equal(hash(text), protocol.fixtureSha256);
assert.equal(hash(earlier), protocol.recoverySha256);
const url = "chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/src/options/index.html";
const current = { ...backup.data.settings, trigger: protocol.currentTrigger };
function state(label, prompts, settings, withRecovery = false) {
  return { label, prompts: structuredClone(prompts), settings: structuredClone(settings), raw: { version: 2, stores: ["meta", "prompts"], meta: [{ key: "seeded", value: true }], prompts: expectedStoredPrompts(prompts) }, storage: { "promptdeck.settings": structuredClone(settings), ...withRecovery ? { [safetyKey]: earlier } : {} }, peerGuard: { intact: true, calls: [] }, ui: { documentId: label === "reloaded" ? "new-document" : "owned-document", url, text: "Manager", trigger: settings.trigger, triggerVisible: true, editor: prompts.length ? { title: prompts[0].title, content: prompts[0].body, note: "Saved edit", minor: false } : {}, dialog: null, receipts: [], gestures: [], guard: { intact: true, calls: [] } } };
}
function choice(filename, sha256) {
  const documentId = "owned-document";
  return { path: "/tmp/owned-output/" + filename, sha256, multiple: false, input: { tag: "INPUT", type: "file", accept: "application/json", multiple: false, connected: true, sameInput: true, ownerDocumentMatches: true, ownerFrameIsMain: true, ownerUrl: url }, mainBefore: { documentId, url }, mainAfterChooser: { documentId, url }, mainAfterRead: { documentId, url } };
}
const click = (label) => ({ type: "click", trusted: true, label });
function sample(id = "populated") {
  const prompts = id === "empty" ? [] : bank.data.prompts, withRecovery = id === "populated";
  const before = state("before", prompts, current, withRecovery), preview = state("preview", prompts, current, withRecovery), cancelled = state("cancelled", prompts, current, withRecovery), confirmedPreview = state("confirmedPreview", prompts, current, withRecovery), applied = state("applied", prompts, backup.data.settings, withRecovery), reloaded = state("reloaded", prompts, backup.data.settings, withRecovery);
  const dialog = { filename: protocol.fixture, prompts: 0, settings: "Included", restoreButtons: 1, cancelButtons: 2, applyButtons: 0, text: "Restore settings only. No prompts will change." };
  preview.ui.dialog = structuredClone(dialog);
  confirmedPreview.ui.dialog = structuredClone(dialog);
  cancelled.ui.gestures = [click("Cancel")];
  applied.ui.gestures = [click("Cancel"), click("Restore settings")];
  applied.ui.text = "Settings restored.";
  applied.ui.receipts = [{ message: { type: "SETTINGS_SAVE", settings: backup.data.settings }, reply: { ok: true, data: backup.data.settings } }];
  const record = { id, managerUrl: url, before, preview, cancelled, confirmedPreview, applied, reloaded, states: [before, preview, cancelled, confirmedPreview, applied, reloaded], choices: [choice(protocol.fixture, protocol.fixtureSha256), choice(protocol.fixture, protocol.fixtureSha256)], fileReads: [0, 1].map(() => ({ name: protocol.fixture, bytes: 432, text, startedAt: 1, completedAt: 2 })), fixtureText: text, currentSettingsReceipt: { message: { type: "SETTINGS_SAVE", settings: current }, reply: { ok: true, data: current } }, cancelSelection: { matchCount: 2, selectedIndex: 0 }, errors: [], unexpectedDialogs: [], blockedRequests: [], closed: true, closeEvent: true, profileRemoved: true, deadlineAt: 20, finalizedAt: 10 };
  if (id === "empty") {
    record.preDelete = state("preDelete", bank.data.prompts, current);
    record.deletion = { handled: true, type: "confirm", message: protocol.deleteQuestion };
    record.deleteWrites = [{ message: { type: "PROMPTS_REPLACE_ALL", prompts: [], expectedPrompts: record.preDelete.prompts }, reply: { ok: true } }];
  } else {
    const bankBefore = state("bankBefore", prompts, current, true), bankPreview = state("bankPreview", prompts, current, true), bankCancelled = state("bankCancelled", prompts, current, true);
    bankPreview.ui.dialog = { filename: "populated-bank.json", prompts: bank.data.prompts.length, settings: "Included" };
    bankCancelled.ui.gestures = [click("Cancel")];
    record.bankControl = { before: bankBefore, preview: bankPreview, cancelled: bankCancelled, choice: choice("populated-bank.json", protocol.recoverySha256), read: { text: earlier, bytes: Buffer.byteLength(earlier) } };
  }
  return record;
}
let n = 0;
for (const id of ["empty", "populated"]) {
  const record = sample(id);
  record.assessment = assess(record, protocol, backup, earlier);
  assert(record.assessment.passed, id);
  assert(finalize(record));
  n++;
}
for (const mutate of [
  (r) => r.choices[0].input.ownerFrameIsMain = false,
  (r) => r.choices[0].input.ownerUrl = "wrong",
  (r) => r.choices[1].mainAfterRead.documentId = "drift",
  (r) => r.fileReads[0].text += " ",
  (r) => r.fileReads.push(r.fileReads[0]),
  (r) => r.fileReads[0].name = "other.json",
  (r) => r.preview.ui.dialog.restoreButtons = 2,
  (r) => r.confirmedPreview.ui.dialog.cancelButtons = 1,
  (r) => r.preview.ui.dialog.applyButtons = 1,
  (r) => r.preview.ui.receipts.push(r.applied.ui.receipts[0]),
  (r) => r.cancelled.storage.unknown = "write",
  (r) => r.cancelSelection.selectedIndex = 1,
  (r) => r.applied.ui.gestures[1].trusted = false,
  (r) => r.applied.ui.receipts.push(r.applied.ui.receipts[0]),
  (r) => r.applied.ui.receipts[0].message.settings = { ...backup.data.settings, trigger: "wrong" },
  (r) => r.reloaded.ui.triggerVisible = false,
  (r) => r.reloaded.settings.trigger = "wrong",
  (r) => r.reloaded.ui.trigger = "wrong",
  (r) => r.applied.raw.prompts[0].versions[0].content = "damaged",
  (r) => r.applied.storage[safetyKey] = "changed",
  (r) => r.cancelled.ui.editor.content = "lost",
  (r) => r.applied.ui.text = "The settings outcome could not be confirmed.",
  (r) => r.reloaded.ui.documentId = r.applied.ui.documentId,
  (r) => r.bankControl.read.text = "not original bank",
  (r) => r.bankControl.cancelled.ui.receipts.push(r.applied.ui.receipts[0]),
  (r) => r.errors.push("pageerror"),
  (r) => r.unexpectedDialogs.push("unknown"),
  (r) => r.applied.peerGuard.calls.push("clipboard")
]) {
  const record = sample();
  mutate(record);
  assert(!assess(record, protocol, backup, earlier).passed);
  n++;
}
const emptyInvalid = sample("empty");
emptyInvalid.deleteWrites.push(emptyInvalid.deleteWrites[0]);
assert(!assess(emptyInvalid, protocol, backup, earlier).passed);
n++;
for (const mutate of [(r) => r.failure = "fault", (r) => r.cleanupError = "fault", (r) => r.expired = true, (r) => r.closed = false, (r) => r.closeEvent = false, (r) => r.profileRemoved = false, (r) => r.finalizedAt = r.deadlineAt]) {
  const record = sample();
  record.assessment = assess(record, protocol, backup, earlier);
  mutate(record);
  assert(!finalize(record));
  n++;
}
console.log(JSON.stringify({ kind: "offline-only-settings-restore-browser-controls", passed: n, total: n, fixtureBytes: 432, browserLaunches: 0, productExecutions: 0 }));
