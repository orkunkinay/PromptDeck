import fs from "node:fs/promises";
import assert from "node:assert/strict";
import { assessImport, assessEdit, assessNegative, negativeCases, absent, finalizeRun } from "./gates.mjs";
import { expectedNative, expectedShapes } from "../../restored-title-preservation-v1/independent/calibration-v2/gates.mjs";
const f = JSON.parse(await fs.readFile(new URL("./fixture.json", import.meta.url))), incoming = f.backup.data.prompts[0], old = [f.incumbent], all = [...old, incoming];
assert.equal(incoming.versions.length, 2);
assert(absent(incoming.versions[0]));
assert.equal(incoming.versions[1].createdBy, "local user");
assert.equal(incoming.versions[1].content, incoming.body);
assert.equal(f.limits.overallMs, 9e4);
function state(prompts, guarded = []) {
  const records = prompts.map((p) => {
    const q = {
      ...p
    };
    if (guarded.includes(p.id)) {
      delete q.hostUseStats;
      delete q.lastUsedAt;
    }
    return expectedNative(q, guarded);
  }).sort((a, b) => a.id.localeCompare(b.id));
  return {
    prompts: structuredClone(prompts),
    settings: structuredClone(f.settings),
    raw: {
      prompts: records,
      ownShapes: expectedShapes(records),
      versionShapes: records.map((p) => ({
        id: p.id,
        versions: p.versions.map((v2) => ({
          id: v2.id,
          ownKeys: Object.keys(v2).sort(),
          undefinedKeys: Object.keys(v2).filter((k) => v2[k] === void 0).sort()
        }))
      })),
      preferences: {
        "promptdeck.settings": structuredClone(f.settings),
        "promptdeck:last-pre-import-backup": JSON.stringify({
          data: {
            prompts: old,
            settings: f.settings
          }
        })
      },
      meta: [{
        key: "seeded",
        value: true
      }]
    },
    ui: {
      text: "Import complete:",
      receipts: [],
      gestures: [{
        type: "click",
        label: "Apply import",
        trusted: true
      }, {
        type: "input",
        label: "Prompt content",
        trusted: true
      }, {
        type: "input",
        label: "Changelog",
        trusted: true
      }, {
        type: "click",
        label: "Save",
        trusted: true
      }]
    }
  };
}
const preview = state(old);
preview.ui.terms = {
  Settings: "Not included",
  Prompts: "1",
  Versions: "2"
};
preview.ui.selectedModes = ["Merge safely"];
preview.ui.dialog = f.fileName;
const fileReads = [{
  name: f.fileName,
  size: Buffer.byteLength(JSON.stringify(f.backup)),
  complete: true
}];
const imported = state(all);
imported.ui.gestures.push({ type: "click", label: "Merge safely", trusted: true });
imported.ui.receipts = [{
  message: {
    type: "PROMPTS_REPLACE_ALL",
    expectedPrompts: old,
    prompts: all
  },
  reply: {
    ok: true
  }
}];
const v = {
  id: "v3",
  promptId: incoming.id,
  label: "Current default",
  content: f.authoredContent,
  changelog: f.authoredNote,
  createdAt: "2026-12-03T12:00:00.000Z",
  createdBy: "local user",
  isDefault: true
};
const savedPrompt = {
  ...incoming,
  body: f.authoredContent,
  defaultVersionId: "v3",
  updatedAt: v.createdAt,
  versions: [...incoming.versions.map((v2) => ({
    ...v2,
    isDefault: false
  })), v]
};
const edit = {
  imported,
  saved: state([f.incumbent, savedPrompt], [incoming.id]),
  reloaded: state([f.incumbent, savedPrompt], [incoming.id]),
  saveReceipts: [{
    message: {
      type: "PROMPTS_SAVE",
      prompt: {
        ...incoming,
        body: f.authoredContent
      },
      expectedPrompt: incoming,
      minorEdit: false,
      content: f.authoredContent,
      changelog: f.authoredNote
    },
    reply: {
      ok: true
    }
  }],
  exported: {
    kind: f.backup.kind,
    schemaVersion: 1,
    appVersion: f.backup.appVersion,
    exportedAt: "2026-12-03T12:00:00.000Z",
    data: {
      prompts: JSON.parse(JSON.stringify([f.incumbent, savedPrompt])),
      settings: f.settings
    }
  }
};
let n = 0;
assert(assessImport({
  imported,
  preview,
  fileReads
}, f).passed);
n++;
assert(assessEdit(edit, f).passed);
n++;
for (const mutate of [(x) => x.imported.prompts[1].versions[0].changelog = "", (x) => x.imported.ui.receipts[0].reply.ok = false, (x) => x.imported.ui.receipts[0].message.expectedPrompts = [], (x) => x.imported.raw.prompts[1].commandTokens = ["wrong"], (x) => x.imported.raw.versionShapes[1].versions[0].ownKeys.push("createdBy"), (x) => x.imported.ui.text = "The outcome could not be confirmed", (x) => x.imported.ui.receipts.push(x.imported.ui.receipts[0]), (x) => x.preview.ui.terms.Settings = "Included", (x) => x.imported.ui.gestures[0].trusted = false, (x) => x.imported.raw.preferences["promptdeck:last-pre-import-backup"] = JSON.stringify({
  data: {
    prompts: [],
    settings: f.settings
  }
})]) {
  const x = structuredClone({
    imported,
    preview,
    fileReads
  });
  mutate(x);
  assert(!assessImport(x, f).passed);
  n++;
}
for (const mutate of [(x) => x.saved.prompts[1].versions[0].createdBy = "local user", (x) => x.saved.prompts[1].versions[2].changelog = "invented", (x) => x.saved.prompts[1].versions[2].createdBy = "unknown", (x) => x.saveReceipts[0].message.minorEdit = true, (x) => x.saveReceipts[0].message.expectedPrompt.versions[0].changelog = "", (x) => x.saveReceipts.push(x.saveReceipts[0]), (x) => x.reloaded.raw.ownShapes[1].undefinedKeys = [], (x) => x.reloaded.raw.prompts[1].unknown = true, (x) => x.exported.data.prompts[1].versions[0].changelog = null, (x) => x.exported.data.prompts[1].versions[0].content = "changed", (x) => x.exported.data.settings.theme = "dark", (x) => x.exported.kind = "wrong", (x) => x.saved.ui.gestures[2].trusted = false, (x) => x.reloaded.raw.meta = []]) {
  const x = structuredClone(edit);
  mutate(x);
  assert(!assessEdit(x, f).passed);
  n++;
}
const rejected = state(old);
rejected.ui.text = "The import outcome could not be confirmed. Invalid PROMPTS_REPLACE_ALL message: prompts must be valid prompts.";
rejected.ui.gestures.push({ type: "click", label: "Merge safely", trusted: true });
rejected.ui.receipts = [{
  message: {
    type: "PROMPTS_REPLACE_ALL",
    prompts: all,
    expectedPrompts: old
  },
  reply: {
    ok: false,
    error: "Invalid PROMPTS_REPLACE_ALL message: prompts must be valid prompts."
  }
}];
assert(assessImport({
  imported: rejected,
  preview,
  fileReads
}, f).validRejectedBaseline);
n++;
for (const mutate of [
  (x) => x.imported.ui.receipts[0].reply.error = "The prompt changed elsewhere.",
  (x) => x.imported.ui.receipts[0].message.expectedPrompts = [],
  (x) => x.imported.ui.receipts[0].message.prompts[1].versions[0].content = "different body",
  (x) => x.imported.raw.preferences["promptdeck:last-pre-import-backup"] = JSON.stringify({ data: { prompts: old, settings: { ...f.settings, theme: "dark" } } }),
  (x) => x.imported.raw.prompts[0].body = "changed",
  (x) => x.preview.ui.terms.Versions = "1"
]) {
  const data = structuredClone({ imported: rejected, preview, fileReads });
  mutate(data);
  assert(!assessImport(data, f).validRejectedBaseline);
  n++;
}
const before = state(old), negative = {
  expectedError: "Invalid prompt",
  before,
  after: structuredClone(before),
  reply: {
    ok: false,
    error: "Invalid prompt"
  }
};
negative.message = { type: "PROMPTS_SAVE", prompt: { id: "offline-negative-placeholder" } };
negative.actualMutations = [{ message: structuredClone(negative.message), reply: structuredClone(negative.reply) }];
assert(assessNegative(negative).passed);
n++;
for (const mutate of [(x) => x.reply.ok = true, (x) => x.reply.error = "", (x) => x.reply.error = "The saved library changed. Review it before saving again.", (x) => x.after.raw.ownShapes[0].ownKeys.push("changelog"), (x) => x.after.settings.theme = "dark", (x) => x.after.prompts[0].body = "corrupt"]) {
  const x = structuredClone(negative);
  mutate(x);
  assert(!assessNegative(x).passed);
  n++;
}
for (const mutate of [
  (x) => x.actualMutations.push(structuredClone(x.actualMutations[0])),
  (x) => x.actualMutations[0].message.prompt.id = "different-request",
  (x) => x.actualMutations[0].reply.error = "different-response"
]) {
  const data = structuredClone(negative);
  mutate(data);
  assert(!assessNegative(data).passed);
  n++;
}
const negatives = negativeCases(f.incumbent);
assert.equal(negatives.length, 22);
assert.equal(new Set(negatives.map((n2) => n2.id)).size, 22);
assert.equal(negatives.filter((n2) => n2.message.type === "PROMPTS_REPLACE_ALL").length, 11);
n++;
const clean = {
  importAssessment: { passed: true },
  editAssessment: { passed: true },
  guards: true,
  complete: true,
  negatives: Array.from({ length: 22 }, () => ({ assessment: { passed: true } })),
  closeEvent: true,
  cleanup: { closed: true, profilesRemoved: true }
};
assert(finalizeRun(clean).passed);
n++;
const cleanRefusal = { ...clean, importAssessment: { passed: false, validRejectedBaseline: true }, editAssessment: void 0, editSkipped: "Explicit baseline refusal" };
assert(finalizeRun(cleanRefusal).validRejectedBaselineEvidence && !finalizeRun(cleanRefusal).passed);
n++;
for (const mutate of [
  (r) => r.observerFailure = "fault",
  (r) => r.importSetupFault = "timeout",
  (r) => r.editFault = "failed",
  (r) => r.negativesStopped = "stopped",
  (r) => r.overallExpired = true,
  (r) => r.executionExpired = true,
  (r) => r.expiredDuringLaunch = true,
  (r) => r.operationCapObserved = true,
  (r) => r.rawCapExceeded = true,
  (r) => r.cleanup.error = "close failed",
  (r) => r.closeEvent = false,
  (r) => r.cleanup.closed = false,
  (r) => r.cleanup.profilesRemoved = false,
  (r) => r.guards = false,
  (r) => r.complete = false,
  (r) => r.negatives[0].fault = "operation",
  (r) => r.negatives[0].assessment.passed = false,
  (r) => delete r.editAssessment
]) {
  const report = structuredClone(clean);
  mutate(report);
  assert(!finalizeRun(report).passed);
  n++;
}
const invalidRefusal = structuredClone(cleanRefusal);
invalidRefusal.cleanup.profilesRemoved = false;
assert(finalizeRun(invalidRefusal).productRefusal && !finalizeRun(invalidRefusal).validRejectedBaselineEvidence);
n++;
console.log(JSON.stringify({
  kind: "offline-only-independent-O96-scorer-controls",
  passed: n,
  total: n,
  negativeRuntimeCases: 22,
  browserLaunches: 0,
  fixtureTrueAbsence: true
}));
