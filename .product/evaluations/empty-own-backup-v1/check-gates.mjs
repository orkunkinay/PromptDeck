import {freezePath} from "./preflight.mjs";
import vm from "node:vm";
import fs from "node:fs/promises";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { assess, finalize, exportExact, emptyTerminalEvidence } from "./gates.mjs";
import { expectedStoredPrompts } from "../popup-library-readiness-discovery-v1/fixture-identity.mjs";
const protocol = JSON.parse(await fs.readFile(new URL("./protocol.json", import.meta.url)));
const managerUrl = "chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/src/options/index.html";
const sha = (text) => createHash("sha256").update(text).digest("hex");
const prompt = { id: "pure-owned-control", title: "Pure scorer control", command: "/pure-control", aliases: [], body: "EXACT PURE BODY", tags: [], description: "", defaultVersionId: "v1", versions: [{ id: "v1", promptId: "pure-owned-control", label: "Original", content: "EXACT PURE BODY", changelog: "Pure fixture", createdBy: "local user", createdAt: "2026-01-01T00:00:00.000Z", isDefault: true }], variables: {}, variants: [], createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", usageCount: 0 };
const prefs = { schemaVersion: 1, theme: "light", trigger: protocol.exportedTrigger, insertionMode: "ask", disabledHosts: [], favoritePromptIdsByHost: {}, rememberVariableValues: false, telemetryEnabled: false };
function state(label, prompts, settings = prefs) {
  return { label, prompts: structuredClone(prompts), settings: structuredClone(settings), raw: { version: 2, stores: ["meta", "prompts"], meta: [{ key: "seeded", value: true }], prompts: expectedStoredPrompts(prompts) }, storage: { "promptdeck.settings": structuredClone(settings), "synthetic-owned-signal": "stable" }, peerGuard: { intact: true, calls: [] }, ui: { url: managerUrl, documentId: ["emptyReloaded", "currentConfigured", "emptyOutcome", "emptyCancelled"].includes(label) ? "doc-after" : "doc-before", text: "Manager", dialog: null, emptyMatches: [], cancelClicks: 0, deleteClicks: 0, applyClicks: 0, receipts: [], guard: { intact: true, calls: [] }, ax: [] } };
}
const start = Date.parse("2026-12-03T12:00:00.000Z");
function exported(name, state2) {
  const backup = { kind: "promptdeck.backup", schemaVersion: 1, appVersion: "0.1.0", exportedAt: new Date(start + 1).toISOString(), data: { prompts: state2.prompts, settings: state2.settings } }, text = JSON.stringify(backup, null, 2), filename = "promptdeck-backup-2026-12-03.json";
  return { path: "/tmp/owned-output/downloads/" + name + "/" + filename, filename, text, backup, bytes: Buffer.byteLength(text), sha256: sha(text), mode: 256, startedAt: start, completedAt: start + 100 };
}
function sample() {
  const configured = state("configured", [prompt]);
  const populatedPreview = state("populatedPreview", [prompt]);
  const populatedCancelled = state("populatedCancelled", [prompt]);
  populatedCancelled.ui.cancelClicks = 1;
  const deleted = state("deleted", []);
  deleted.ui.deleteClicks = 1;
  const emptyReloaded = state("emptyReloaded", []);
  const currentConfigured = state("currentConfigured", [], { ...prefs, trigger: protocol.currentTrigger });
  const emptyOutcome = state("emptyOutcome", [], currentConfigured.settings);
  emptyOutcome.ui.emptyMatches = [{ text: protocol.emptyCopy, visible: true, role: null, live: null, rect: { width: 100, height: 20 } }];
  emptyOutcome.ui.text = protocol.emptyCopy;
  const exports = { populated: exported("populated", configured), empty: exported("empty", emptyReloaded) };
  populatedPreview.ui.dialog = { filename: exports.populated.filename, prompts: 1, settings: "Included", cancelMatches: 2, trustedImportClicks: 1 };
  const record = { managerUrl, states: [configured, populatedPreview, populatedCancelled, deleted, emptyReloaded, currentConfigured, emptyOutcome], exports, choices: [], cancellations: [{ phase: "populated", matchCount: 2, selectedIndex: 0 }], fileReads: [], settingsWrites: [prefs, currentConfigured.settings].map((settings) => ({ message: { type: "SETTINGS_SAVE", settings: structuredClone(settings) }, reply: { ok: true, data: structuredClone(settings) } })), deletionDialogs: [{ phase: "delete-library", type: "confirm", message: protocol.deleteQuestion, handled: true }], deleteWrites: [{ message: { type: "PROMPTS_REPLACE_ALL", prompts: [], expectedPrompts: [prompt] }, reply: { ok: true } }], emptyTerminal: { kind: "exact-empty-copy", text: protocol.emptyCopy, matchCount: 1 }, emptyDocumentChanged: true, errors: [], blockedRequests: [], unexpectedDialogs: [], closed: true, closeEvent: true, profileRemoved: true, finalizedAt: 10, deadlineAt: 20 };
  for (const file2 of Object.values(exports)) {
    const documentId = record.choices.length === 0 ? "doc-before" : "doc-after";
    record.choices.push({ mainBefore:{documentId,url:managerUrl},mainAfterChooser:{documentId,url:managerUrl},mainAfterRead:{documentId,url:managerUrl},documentId, input: { tag: "INPUT", type: "file", accept: "application/json", multiple: false, connected: true, sameInput: true, ownerDocumentMatches: true, ownerFrameIsMain:true, ownerUrl:managerUrl, documentId }, path: file2.path, sha256: file2.sha256, filename: file2.filename, chooserType: "filechooser", multiple: false });
    record.fileReads.push({ name: file2.filename, text: file2.text, bytes: file2.bytes, startedAt: 1, completedAt: 2 });
  }
  return record;
}
let count = 0;
const good = sample();
good.assessment = assess(good, protocol);
assert(good.assessment.observationValid && good.assessment.classification === "visibly-sourced-empty-backup-rejection");
assert(finalize(good).validObservation);
count++;
for (const mutate of [
  (r) => r.emptyTerminal = void 0,
  (r) => r.choices[1].input.documentId = "wrong-document",
  (r) => r.choices[1].input.type = "text",
  (r) => r.choices[1].input.ownerDocumentMatches = false,
  (r) => r.deleteWrites.push({ message: { type: "SETTINGS_SAVE", settings: prefs }, reply: { ok: true } }),
  (r) => r.exports.populated.filename = "promptdeck-backup.json",
  (r) => r.exports.empty.mode = 384,
  (r) => r.exports.empty.text += " ",
  (r) => r.exports.populated.backup.data.prompts[0].body = "changed",
  (r) => r.fileReads[0].text = "different file",
  (r) => r.choices[1].path = r.choices[0].path,
  (r) => r.settingsWrites[0].reply.ok = false,
  (r) => r.states[1].ui.dialog.cancelMatches = 1,
  (r) => r.cancellations[0].selectedIndex = 1,
  (r) => r.states[2].storage.unknown = "extra",
  (r) => r.deletionDialogs[0].type = "beforeunload",
  (r) => r.deletionDialogs[0].message = "Other deletion",
  (r) => r.deleteWrites[0].message.expectedPrompts = [],
  (r) => r.states[4].raw.meta = [],
  (r) => r.emptyDocumentChanged = false,
  (r) => r.states[5].settings.trigger = protocol.exportedTrigger,
  (r) => r.states[5].ui.emptyMatches = [{ text: protocol.emptyCopy }],
  (r) => r.states[6].ui.receipts.push({ message: { type: "SETTINGS_SAVE" } }),
  (r) => r.states[6].storage.unexpected = "notification",
  (r) => r.states[6].ui.applyClicks = 1,
  (r) => r.fileReads.push(r.fileReads[1]),
  (r) => r.states[6].raw.prompts = [{ id: "reseeded" }],
  (r) => r.states[0].raw.prompts[0].commandTokens = ["/wrong"],
  (r) => r.unexpectedDialogs.push({ type: "confirm" }),
  (r) => r.states[6].peerGuard.calls.push("clipboard")
]) {
  const r = structuredClone(sample());
  mutate(r);
  assert(!assess(r, protocol).observationValid);
  count++;
}
const contrary = sample();
contrary.emptyTerminal = { kind: "named-preview", filename: contrary.exports.empty.filename };
const outcome = contrary.states.at(-1);
outcome.ui.emptyMatches = [];
outcome.ui.dialog = { filename: contrary.exports.empty.filename, prompts: 0, settings: "Included", trustedImportClicks: 1 };
const cancelled = state("emptyCancelled", [], outcome.settings);
cancelled.ui.cancelClicks = 1;
contrary.states.push(cancelled);
contrary.cancellations.push({ phase: "empty", matchCount: 2, selectedIndex: 0 });
const alternative = assess(contrary, protocol);
assert(alternative.observationValid && alternative.contraryPreview && alternative.classification === "contrary-empty-own-file-preview");
count++;
for (const mutate of [r=>r.states.find(s=>s.label==='emptyOutcome').ui.dialog.prompts=1,r=>r.states.find(s=>s.label==='emptyOutcome').ui.dialog.settings='Not included']) {
  const mismatch=structuredClone(contrary);mutate(mismatch);
  const result=assess(mismatch,protocol);
  assert(result.observationValid && !result.contraryPreview && result.classification==='named-empty-preview-metadata-mismatch');count++;
}
const offscreen = sample();
offscreen.states.at(-1).ui.emptyMatches[0].visible = false;
const hidden = assess(offscreen, protocol);
assert(hidden.observationValid && !hidden.visibleEmpty && hidden.classification === "empty-copy-present-visibility-unconfirmed");
count++;
for (const mutate of [(r) => r.closed = false, (r) => r.closeEvent = false, (r) => r.profileRemoved = false, (r) => r.failure = "fault", (r) => r.cleanupError = "fault", (r) => r.expired = true, (r) => r.operationExpired = true, (r) => r.finalizedAt = r.deadlineAt]) {
  const r = sample();
  r.assessment = assess(r, protocol);
  mutate(r);
  assert(!finalize(r).validObservation);
  count++;
}
const midnight = sample();
const file = midnight.exports.empty;
file.startedAt = Date.parse("2026-12-03T23:59:59.990Z");
file.completedAt = Date.parse("2026-12-04T00:00:00.010Z");
file.backup.exportedAt = new Date(file.startedAt + 1).toISOString();
file.text = JSON.stringify(file.backup, null, 2);
file.bytes = Buffer.byteLength(file.text);
file.sha256 = sha(file.text);
assert(exportExact(file, midnight.states[4]));
count++;
function terminal({ copy = false, preview = false } = {}) {
  const heading = { textContent: "Backup file", nextElementSibling: { textContent: "own.json" } };
  return vm.runInNewContext("(" + emptyTerminalEvidence.toString() + ')({filename:"own.json",copy:"This backup is empty."})', {
    document: { querySelectorAll: () => copy ? [{ textContent: "This backup is empty." }] : [], querySelector: () => preview ? { querySelectorAll: () => [heading] } : null },
    fileReadCompleted: true
  });
}
assert(terminal() === false);
count++;
assert(terminal({ copy: true }).kind === "exact-empty-copy");
count++;
assert(terminal({ preview: true }).kind === "named-preview");
count++;
const utilityWorldMissing = sample();
for(const picked of utilityWorldMissing.choices) delete picked.input.documentId;
assert(assess(utilityWorldMissing,protocol).observationValid);count++;
for(const mutate of [
 r=>r.choices[1].input.ownerUrl='chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/wrong.html',
 r=>r.choices[1].mainBefore.documentId='different-before',
 r=>r.choices[1].mainAfterChooser.documentId='different-after-chooser',
 r=>r.choices[1].mainAfterRead.documentId='different-after-read',
 r=>r.choices[1].mainAfterChooser.url='chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/wrong.html',
 r=>r.states.find(s=>s.label==='currentConfigured').ui.url='chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/wrong.html',
 r=>r.choices[1].input.ownerFrameIsMain=false,
 r=>delete r.choices[1].mainBefore
]) {
 const record=sample();delete record.choices[1].input.documentId;mutate(record);
 assert(!assess(record,protocol).observationValid);count++;
}
assert.equal(freezePath('One calibrated O105 headless own-backup discovery'),'./freeze-v2.json');count++;
assert.equal(freezePath('One calibrated O105 headless own-backup discovery '),'./freeze.json');count++;
assert.equal(freezePath(protocol.kind),'./freeze.json');count++;
console.log(JSON.stringify({ kind: "offline-only-own-empty-backup-scorer-controls", passed: count, total: count, browserLaunches: 0, productExecutions: 0 }));
