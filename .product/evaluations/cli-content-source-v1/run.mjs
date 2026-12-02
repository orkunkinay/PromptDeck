import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual as equal } from "node:util";

const [source, revision, output] = process.argv.slice(2);
if (!source || !revision || !output) throw new Error("Usage: node run.mjs SOURCE REVISION OUTPUT.json");
const here = path.dirname(fileURLToPath(import.meta.url));
const binary = path.resolve(source, "bin/promptdeck.mjs");
const observer = path.join(here, "observe.cjs");
const spec = JSON.parse(fs.readFileSync(path.join(here, "scenarios.json"), "utf8"));
const fixture = fs.readFileSync(path.join(here, "source-library.json"), "utf8");
const originalLibrary = JSON.parse(fixture);
const originalPrompt = originalLibrary.prompts[0];
const root = fs.mkdtempSync(path.join(os.tmpdir(), "pd-content-source-fixed-"));
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const observations = path.join(root, "observations");
fs.mkdirSync(observations);
const results = [];
let observerFailure;

function tree(directory) {
  return fs.readdirSync(directory).sort().map(name => {
    const file = path.join(directory, name);
    const stat = fs.statSync(file);
    return stat.isDirectory()
      ? { name, directory: true, children: tree(file) }
      : { name, directory: false, sha256: hash(fs.readFileSync(file)) };
  });
}

function run(args, data, input, id, library = path.join(data, "library.json")) {
  const log = path.join(observations, `${id}.jsonl`);
  const marker = path.join(observations, `${id}-editor.jsonl`);
  const editor = path.join(root, "editor.cjs");
  const execution = spawnSync(process.execPath, ["--require", observer, binary, ...args], {
    cwd: data,
    env: {
      PATH: path.join(root, "empty-path"),
      TMPDIR: path.join(data, "tmp"),
      PROMPTDECK_LIBRARY: library,
      LANG: "C.UTF-8",
      EDITOR: `"${process.execPath}" "${editor}"`,
      VISUAL: `"${process.execPath}" "${editor}"`,
      PD_SOURCE_EDITOR_MARKER: marker,
      PD_SOURCE_OBSERVER_ROOT: data,
      PD_SOURCE_OBSERVER_LOG: log
    },
    input,
    encoding: "utf8",
    timeout: 15000
  });
  const events = fs.existsSync(log)
    ? fs.readFileSync(log, "utf8").trim().split("\n").filter(Boolean).map(line => JSON.parse(line))
    : [];
  const editorInvocations = fs.existsSync(marker)
    ? fs.readFileSync(marker, "utf8").trim().split("\n").filter(Boolean).length
    : 0;
  return {
    args, input, status: execution.status, signal: execution.signal,
    stdout: execution.stdout, stderr: execution.stderr, error: execution.error?.message,
    events, editorInvocations,
    stdinRequests: events.filter(event => event.kind === "fs" && event.method === "readFileSync" && event.stdin).length
  };
}

try {
  fs.mkdirSync(path.join(root, "empty-path"));
  fs.writeFileSync(path.join(root, "editor.cjs"), `
const fs = require("node:fs");
fs.appendFileSync(process.env.PD_SOURCE_EDITOR_MARKER, "invoked\\n");
const file = process.argv.at(-1);
const text = fs.readFileSync(file, "utf8");
const end = text.indexOf("\\n---\\n");
if (end < 0) process.exit(2);
fs.writeFileSync(file, text.slice(0, end + 5) + "Scripted editor Ω\\r\\nExact final line");
`);

  const calibrationData = path.join(root, "calibration");
  fs.mkdirSync(calibrationData);
  const calibrationLog = path.join(observations, "calibration.jsonl");
  const calibration = spawnSync(process.execPath, ["--require", observer, "-e", `
const fs = require("node:fs");
fs.readFileSync(0);
fs.existsSync(process.env.PD_SOURCE_OBSERVER_ROOT + "/calibration-file");
require("node:child_process").spawnSync(process.execPath, ["-e", ""], { stdio: "ignore" });
`], {
    env: { PD_SOURCE_OBSERVER_ROOT: calibrationData, PD_SOURCE_OBSERVER_LOG: calibrationLog },
    input: "Calibration input", encoding: "utf8", timeout: 10000
  });
  const calibrationEvents = fs.existsSync(calibrationLog)
    ? fs.readFileSync(calibrationLog, "utf8").trim().split("\n").filter(Boolean).map(line => JSON.parse(line))
    : [];
  const calibrationChecks = {
    completed: calibration.status === 0 && calibration.stderr === "",
    stdinObserved: calibrationEvents.some(event => event.kind === "fs" && event.method === "readFileSync" && event.stdin),
    ownedAccessObserved: calibrationEvents.some(event => event.kind === "fs" && event.method === "existsSync" && event.owned.length === 1),
    childObserved: calibrationEvents.some(event => event.kind === "child" && event.method === "spawnSync")
  };
  const observerCalibration = { checks: calibrationChecks, status: calibration.status, stdout: calibration.stdout, stderr: calibration.stderr, events: calibrationEvents };
  if (!Object.values(calibrationChecks).every(Boolean)) {
    observerFailure = observerCalibration;
  } else {
    for (const scenario of spec.cases) {
      const data = path.join(root, scenario.id);
      fs.mkdirSync(data);
      fs.mkdirSync(path.join(data, "tmp"));
      const library = path.join(data, "library.json");
      if (!scenario.absent) fs.writeFileSync(library, fixture);
      const file = path.join(data, "source.md");
      const earlierFile = path.join(data, "earlier.md");
      fs.writeFileSync(file, spec.markdownBody);
      fs.writeFileSync(earlierFile, "Earlier file body");
      fs.writeFileSync(path.join(data, "--draft.md"), spec.markdownBody);
      const before = tree(data);
      const args = (scenario.args || []).map(argument => argument.replace("@earlierFile", earlierFile).replace("@file", file));
      let receipt;
      let checks;
      let backupReceipts;

      if (scenario.kind === "backup") {
        const exported = run(["export"], data, "", `${scenario.id}-export`);
        const target = path.join(data, "imported.json");
        fs.writeFileSync(target, `${JSON.stringify({ ...originalLibrary, prompts: [] }, null, 2)}\n`);
        const imported = run(["import", "--stdin", "--mode", "replace", "--library", target], data, exported.stdout, `${scenario.id}-import`, target);
        const restored = JSON.parse(fs.readFileSync(target, "utf8"));
        receipt = imported;
        backupReceipts = { exported, imported, restored };
        checks = {
          exportSucceeded: exported.status === 0,
          importSucceeded: imported.status === 0,
          exactPrompts: equal(restored.prompts, originalLibrary.prompts),
          exactSettings: equal(restored.settings, originalLibrary.settings),
          sourceBytesExact: fs.readFileSync(library, "utf8") === fixture,
          stdinObserverReached: imported.stdinRequests === 1,
          noEditor: imported.editorInvocations === 0 && exported.editorInvocations === 0
        };
      } else {
        receipt = run(args, data, scenario.input || "", scenario.id);
        const after = tree(data);
        const savedBytes = fs.existsSync(library) ? fs.readFileSync(library, "utf8") : null;
        const saved = savedBytes ? JSON.parse(savedBytes) : null;
        const fsAccesses = receipt.events.filter(event => event.kind === "fs" && event.owned.length);
        const childEvents = receipt.events.filter(event => event.kind === "child");
        const unchanged = savedBytes === (scenario.absent ? null : fixture) && equal(before, after);

        if (scenario.kind === "reject") {
          checks = {
            rejected: receipt.status === 1 && receipt.stdout === "" && !/Added|Updated/.test(receipt.stderr),
            actionable: receipt.stderr.includes(scenario.errorFlag) && /value|argument|path|text/i.test(receipt.stderr),
            equalsGuidance: !scenario.equalsGuidance || /--content=/.test(receipt.stderr),
            exactStorageAndNamespace: unchanged,
            noStdinRead: receipt.stdinRequests === 0 && !receipt.events.some(event => event.stdin),
            noOwnedStorageOrSourceAccess: fsAccesses.length === 0,
            noEditorOrChild: receipt.editorInvocations === 0 && childEvents.length === 0
          };
        } else if (scenario.kind === "conflict") {
          checks = {
            conflictReceiptExact: receipt.status === 1 && receipt.stdout === "" && receipt.stderr === scenario.expectedError,
            exactStorageAndNamespace: unchanged,
            noStdinRead: receipt.stdinRequests === 0,
            noEditorOrChild: receipt.editorInvocations === 0 && childEvents.length === 0
          };
        } else if (scenario.kind === "target-reject") {
          checks = {
            targetReceipt: receipt.status === 1 && receipt.stdout === "" && /--library/.test(receipt.stderr),
            exactStorageAndNamespace: unchanged,
            noStdinRead: receipt.stdinRequests === 0,
            noOwnedStorageOrSourceAccess: fsAccesses.length === 0,
            noEditorOrChild: receipt.editorInvocations === 0 && childEvents.length === 0
          };
        } else if (scenario.kind === "noop") {
          checks = {
            observationalReceipt: receipt.status === 0 && receipt.stdout === "" && /No changes submitted/.test(receipt.stderr),
            exactStorageAndNamespace: unchanged,
            noStdinRead: receipt.stdinRequests === 0,
            noEditorOrChild: receipt.editorInvocations === 0 && childEvents.length === 0
          };
        } else {
          const selected = saved?.prompts.find(prompt => prompt.command === (scenario.operation === "add" ? "/captured" : originalPrompt.command));
          const current = selected?.versions.find(version => version.id === selected.defaultVersionId);
          const expectedEditors = scenario.editorInvocations || 0;
          checks = {
            successReceipt: receipt.status === 0 && receipt.stdout === "" && new RegExp(scenario.operation === "add" ? "Added" : "Updated").test(receipt.stderr),
            exactBody: current?.content === scenario.expectedBody,
            expectedPromptCount: saved?.prompts.length === originalLibrary.prompts.length + (scenario.operation === "add" ? 1 : 0),
            historyPreserved: scenario.operation === "add"
              ? equal(saved?.prompts.find(prompt => prompt.id === originalPrompt.id), originalPrompt)
              : originalPrompt.versions.every(version => equal(selected?.versions.find(candidate => candidate.id === version.id), { ...version, isDefault: false })),
            versionsCount: selected?.versions.length === (scenario.operation === "add" ? 1 : originalPrompt.versions.length + 1),
            settingsPreserved: equal(saved?.settings, originalLibrary.settings),
            authoredMetadataPreserved: scenario.operation === "add" || (equal(selected?.variants, originalPrompt.variants) && equal(selected?.aliases, originalPrompt.aliases) && equal(selected?.tags, originalPrompt.tags) && selected?.usageCount === originalPrompt.usageCount && selected?.useCount === originalPrompt.useCount),
            stdinRequests: receipt.stdinRequests === scenario.stdinReads,
            editorInvocations: receipt.editorInvocations === expectedEditors && childEvents.length === expectedEditors
          };
        }
      }
      results.push({ id: scenario.id, checks, receipt, before, after: tree(data), savedBytes: fs.existsSync(library) ? fs.readFileSync(library, "utf8") : null, backupReceipts });
    }
  }

  const report = {
    revision, bundleSha256: hash(fs.readFileSync(binary)), nodeVersion: process.version,
    evidenceType: "synthetic actual packaged CLI; owned stores and process descriptors; transparent JS-boundary observers",
    hashes: Object.fromEntries(["run.mjs", "observe.cjs", "scenarios.json", "source-library.json"].map(file => [file, hash(fs.readFileSync(path.join(here, file)))])),
    observerCalibration, observerFailure,
    passed: results.filter(result => Object.values(result.checks).every(Boolean)).length,
    total: spec.cases.length,
    assertions: {
      passed: results.reduce((total, result) => total + Object.values(result.checks).filter(Boolean).length, 0),
      total: results.reduce((total, result) => total + Object.values(result.checks).length, 0)
    },
    results
  };
  const serialized = `${JSON.stringify(report, null, 2)}\n`
    .replaceAll(root, "${OWNED}").replaceAll(here, "${SUITE}").replaceAll(path.resolve(source), "${SOURCE}");
  fs.writeFileSync(output, serialized);
  console.log(JSON.stringify({ passed: report.passed, total: report.total, assertions: report.assertions, observerFailure: Boolean(observerFailure), failures: results.filter(result => !Object.values(result.checks).every(Boolean)).map(result => ({ id: result.id, checks: result.checks })) }, null, 2));
} finally {
  fs.rmSync(root, { recursive: true, force: true });
  if (fs.existsSync(root)) throw new Error("Owned temporary assets remain");
}
