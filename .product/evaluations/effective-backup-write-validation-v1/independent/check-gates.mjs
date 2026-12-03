import vm from "node:vm";
import fs from "node:fs/promises";
import assert from "node:assert/strict";
import { assess, finalize, safetyKey, refusal, firstOutcomeReady } from "./gates.mjs";
import { expectedStoredPrompts } from "../../popup-library-readiness-discovery-v1/fixture-identity.mjs";
const fixture = JSON.parse(await fs.readFile(new URL("./fixture.json", import.meta.url)));
const fileText = await fs.readFile(new URL("./" + fixture.fileName, import.meta.url), "utf8");
const earlier = await fs.readFile(new URL("./earlier-recovery.json", import.meta.url), "utf8");
const incoming = JSON.parse(fileText).data.prompts;
assert.deepEqual(incoming, [fixture.malformedConflict, fixture.validNew]);
assert.equal(typeof fixture.malformedConflict.versions[0].changelog, "object");
assert.equal(fixture.validNew.versions.length, 2);
assert.equal(fixture.incumbent.versions.length, 2);
assert.equal((/* @__PURE__ */ new Set([fixture.incumbent.id, fixture.validNew.id])).size, 2);
const notice = "Invalid prompt version data. Choose Merge safely to retain your local copy.";
const modeClick = (title) => ({ type: "click", trusted: true, label: title });
const applyClick = () => modeClick("Apply import");
function state(prompts, recovery2, dialog2, gestures = []) {
  return { prompts: structuredClone(prompts), settings: structuredClone(fixture.settings), raw: { version: 2, stores: ["meta", "prompts"], meta: [{ key: "seeded", value: true }], prompts: expectedStoredPrompts(prompts) }, storage: { "promptdeck.settings": structuredClone(fixture.settings), [safetyKey]: recovery2 }, peerGuard: { intact: true, calls: [] }, ui: { text: "Manager", dialog: dialog2, gestures, receipts: [], guard: { intact: true, calls: [] }, ax: [{ id: "d", role: "dialog", ignored: false }, { id: "a", parentId: "d", role: "alert", backendDOMNodeId: 123, ignored: false }, { id: "t", parentId: "a", role: "StaticText", name: notice, ignored: false }] } };
}
const dialog = (mode) => ({ same: true, mode, promptCount: 2, versions: 4, text: fixture.fileName, settings: "Not included", plan: fixture.expectedPlan, focusInside: true, focus: { hitOwned: true }, notices: [] });
function recovery(at) {
  return JSON.stringify({ kind: "promptdeck.backup", schemaVersion: 1, appVersion: "0.1.0", exportedAt: new Date(at).toISOString(), data: { prompts: [fixture.incumbent], settings: fixture.settings } }, null, 2);
}
function sample() {
  const before = state([fixture.incumbent], earlier, null);
  const preview = state([fixture.incumbent], earlier, dialog("Merge and update"), [modeClick("Merge and update")]);
  const declined = state([fixture.incumbent], earlier, dialog("Merge and update"), [modeClick("Merge and update"), applyClick()]);
  declined.ui.dialog.notices = [{ role: "alert", backendDOMNodeId: 123, text: notice, visible: true, textFits: true, textRects: [{ left: 10, top: 10, right: 110, bottom: 30, width: 100, height: 20 }], clipping: [{ left: 0, top: 0, right: 1280, bottom: 900, clipX: true, clipY: true }, { left: 0, top: 0, right: 1200, bottom: 800, clipX: true, clipY: true }] }];
  const selectedSafe = state([fixture.incumbent], earlier, dialog("Merge safely"), [...declined.ui.gestures, modeClick("Merge safely")]);
  const completed = state([fixture.incumbent, fixture.validNew], recovery(3e3), null, [...selectedSafe.ui.gestures, applyClick()]);
  completed.ui.text = "Import complete: 1 added, 1 skipped";
  completed.ui.receipts = [{ message: { type: "PROMPTS_REPLACE_ALL", prompts: [fixture.incumbent, fixture.validNew], expectedPrompts: [fixture.incumbent] }, reply: { ok: true } }];
  return { before, preview, declined, selectedSafe, completed, fileReads: [{ name: fixture.fileName, text: fileText, bytes: Buffer.byteLength(fileText), startedAt: 1, completedAt: 2 }], firstApplyStartedAt: 1e3, declinedAt: 2e3, safeApplyStartedAt: 2500, completedAt: 3500, peerGuard: { denied: 4 }, importerGuard: { denied: 4 }, errors: [], dialogs: [], blockedRequests: [], closeEvent: true, closed: true, profileRemoved: true, deadlineAt: 1e4, finalizedAt: 5e3 };
}
let count = 0;
const good = sample();
good.assessment = assess(good, fixture, fileText, earlier);
assert(good.assessment.passed);
assert(finalize(good).passed);
count++;
for (const mutate of [
  (r) => r.declined.ui.dialog.same = false,
  (r) => r.declined.ui.dialog.focus.hitOwned = false,
  (r) => r.declined.ui.dialog.notices[0].textRects[0].right = 2e3,
  (r) => r.declined.ui.ax[1].backendDOMNodeId = 999,
  (r) => r.declined.ui.dialog.notices[0].textRects = [],
  (r) => r.declined.ui.dialog.notices[0].clipping.push({ left: 0, top: 0, right: 50, bottom: 100, clipX: true, clipY: true }),
  (r) => r.declined.ui.dialog.focusInside = false,
  (r) => r.declined.ui.dialog.notices[0].text = "Invalid prompt data. Reload the manager.",
  (r) => r.declined.ui.dialog.notices[0].visible = false,
  (r) => r.declined.ui.ax[1].role = "generic",
  (r) => r.declined.ui.ax[1].parentId = "outside-dialog",
  (r) => r.declined.ui.ax[1].ignored = true,
  (r) => r.declined.ui.ax[2].name = "Unrelated announcement",
  (r) => r.fileReads.push(r.fileReads[0]),
  (r) => r.fileReads[0].text = "different file",
  (r) => r.declined.storage[safetyKey] = recovery(1500),
  (r) => r.declined.ui.receipts.push(r.completed.ui.receipts[0]),
  (r) => r.declined.raw.prompts[0].versions[0].content = "damaged",
  (r) => r.selectedSafe.ui.dialog.same = false,
  (r) => r.selectedSafe.ui.dialog.mode = "Merge and update",
  (r) => r.selectedSafe.ui.gestures.push(applyClick()),
  (r) => r.selectedSafe.storage[safetyKey] = recovery(2e3),
  (r) => r.completed.ui.receipts.push(r.completed.ui.receipts[0]),
  (r) => r.completed.ui.receipts[0].message.prompts = [fixture.validNew],
  (r) => r.completed.ui.receipts[0].message.expectedPrompts = [],
  (r) => r.completed.ui.receipts[0].reply.ok = false,
  (r) => r.completed.prompts[1].versions[0].changelog = "invented",
  (r) => r.completed.raw.prompts[1].commandTokens = ["/wrong"],
  (r) => r.completed.storage[safetyKey] = earlier,
  (r) => r.completed.storage[safetyKey] = recovery(2400),
  (r) => r.completed.ui.text = "Import complete: 1 added, 0 skipped",
  (r) => r.completed.ui.gestures[3].trusted = false,
  (r) => r.preview.ui.dialog.plan.conflicts = 0,
  (r) => r.preview.ui.dialog.versions = 3
]) {
  const r = structuredClone(sample());
  mutate(r);
  assert(!assess(r, fixture, fileText, earlier).passed);
  count++;
}
const split = sample();
split.declined.ui.dialog.notices.push({ ...structuredClone(split.declined.ui.dialog.notices[0]), backendDOMNodeId: 999, text: "Review ready" });
split.declined.ui.ax[1].backendDOMNodeId = 999;
split.declined.ui.ax[2].name = "Review ready";
const splitAssessment = assess(split, fixture, fileText, earlier);
assert(splitAssessment.checks.declinedActionableNotice && !splitAssessment.checks.declinedStatusExposure && !splitAssessment.passed);
count++;
function baseline() {
  const r = sample();
  delete r.selectedSafe;
  delete r.completed;
  r.declined.ui.dialog = null;
  r.declined.ui.text = "The import outcome could not be confirmed. " + refusal;
  r.declined.storage[safetyKey] = recovery(1500);
  r.declined.ui.receipts = [{ message: { type: "PROMPTS_REPLACE_ALL", prompts: incoming, expectedPrompts: [fixture.incumbent] }, reply: { ok: false, error: refusal } }];
  r.safeBranchSkipped = "Known closed-preview refusal; no reopen, reselection or retry";
  return r;
}
const old = baseline();
old.assessment = assess(old, fixture, fileText, earlier);
assert(old.assessment.knownBaselineRefusal && !old.assessment.passed);
assert(finalize(old).validBaselineEvidence && !finalize(old).passed);
count++;
for (const mutate of [(r) => r.declined.ui.receipts[0].reply.error = "The library changed.", (r) => r.declined.storage[safetyKey] = earlier, (r) => r.declined.ui.receipts[0].message.prompts = [fixture.validNew], (r) => r.safeBranchSkipped = "Automatically reopened preview"]) {
  const r = baseline();
  mutate(r);
  assert(!assess(r, fixture, fileText, earlier).knownBaselineRefusal);
  count++;
}
for (const mutate of [(r) => r.failure = "fault", (r) => r.overallExpired = true, (r) => r.operationExpired = true, (r) => r.rawCapExceeded = true, (r) => r.expiredDuringLaunch = true, (r) => r.closeEvent = false, (r) => r.closed = false, (r) => r.profileRemoved = false, (r) => r.cleanupError = "fault", (r) => r.errors.push("pageerror"), (r) => r.blockedRequests.push("external"), (r) => r.dialogs.push("unexpected"), (r) => r.completed.ui.guard.calls.push("clipboard")]) {
  const r = sample();
  r.assessment = assess(r, fixture, fileText, earlier);
  mutate(r);
  assert(!finalize(r).passed);
  count++;
}
function ready({ open = true, disabled = false, busy = false, text = "Review finished", reply = false } = {}) {
  const dialog2 = {
    getAttribute: (name) => name === "aria-busy" && busy ? "true" : null,
    querySelector: () => null,
    querySelectorAll: (selector) => selector === "button" ? [{ textContent: "Apply import", disabled }] : [{ textContent: text }]
  };
  return vm.runInNewContext("(" + firstOutcomeReady.toString() + ")()", {
    document: { querySelector: () => open ? dialog2 : null },
    window: { o98Dialog: dialog2, observerReceipts: reply ? [{ message: { type: "PROMPTS_REPLACE_ALL" }, reply: { ok: false } }] : [] }
  });
}
assert(ready() && ready({ open: false, reply: true }));
count++;
for (const condition of [{ text: "Importing\u2026" }, { text: "Importing..." }, { text: "Importing prompts\u2026" }, { text: "Review finished", disabled: true }, { busy: true }, { open: false, reply: false }]) {
  assert(!ready(condition));
  count++;
}
const late = sample();
late.assessment = assess(late, fixture, fileText, earlier);
late.finalizedAt = late.deadlineAt;
assert(!finalize(late).passed);
count++;
console.log(JSON.stringify({ kind: "offline-only-independent-O98-scorer-controls", passed: count, total: count, browserLaunches: 0, productExecutions: 0 }));
