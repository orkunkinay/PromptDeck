import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";

const here = path.dirname(fileURLToPath(import.meta.url));
const source = path.resolve(process.argv[2] ?? process.cwd());
const output = path.resolve(process.argv[3] ?? "/tmp/promptdeck-cli-exact-output.json");
const cli = path.join(source, "bin/promptdeck.mjs");
const scenariosBytes = fs.readFileSync(path.join(here, "scenarios.json"));
const scenarios = JSON.parse(scenariosBytes);
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "pd-cli-exact-"));
const library = path.join(temporary, "library.json");
const valuesFile = path.join(temporary, "values.json");
const invalidFile = path.join(temporary, "invalid.json");
const timestamp = "2026-01-01T00:00:00.000Z";
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const makePrompt = fixture => ({
  id: fixture.id,
  title: "Exact output " + fixture.id,
  command: "/" + fixture.id,
  aliases: [],
  tags: [],
  description: "Synthetic byte fixture",
  body: fixture.body,
  defaultVersionId: fixture.defaultVersionId ?? "v1",
  versions: (fixture.versions ?? [{ id: "v1", content: fixture.body }]).map(version => ({
    ...version,
    promptId: fixture.id,
    label: "Version " + version.id,
    changelog: "Fixture",
    createdAt: timestamp,
    createdBy: "local user",
    isDefault: version.id === (fixture.defaultVersionId ?? "v1"),
  })),
  variants: (fixture.variants ?? []).map(variant => ({
    ...variant,
    promptId: fixture.id,
    createdAt: timestamp,
    updatedAt: timestamp,
  })),
  variables: fixture.variables ?? {},
  createdAt: timestamp,
  updatedAt: timestamp,
  usageCount: 0,
});
const results = [];
const report = {
  kind: "cli-exact-output-v1",
  evidenceType: "synthetic",
  sourceRevision: process.env.PROMPTDECK_EVAL_COMMIT ?? null,
  node: process.version,
  packagedCliSha256: hash(fs.readFileSync(cli)),
  sourceSha256: hash(fs.readFileSync(path.join(source, "src/cli/run.ts"))),
  scenariosSha256: hash(scenariosBytes),
  runnerSha256: hash(fs.readFileSync(fileURLToPath(import.meta.url))),
  ptyDriverSha256: hash(fs.readFileSync(path.join(here, "pty_capture.py"))),
  cases: results,
};
const substitute = argument => argument === "$valuesFile" ? valuesFile : argument === "$invalidFile" ? invalidFile : argument;
const invoke = (args, input, targetLibrary = library) => {
  const result = spawnSync(process.execPath, [cli, ...args.map(substitute)], {
    cwd: source,
    env: { ...process.env, PROMPTDECK_LIBRARY: targetLibrary },
    input,
    timeout: 10000,
    maxBuffer: 4 * 1024 * 1024,
  });
  if (result.error) throw result.error;
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
};
const bytesRecord = (result, expected, status) => ({
  status: result.status,
  expectedStatus: status,
  stdoutHex: result.stdout.toString("hex"),
  expectedStdoutHex: expected.toString("hex"),
  stdoutBytes: result.stdout.length,
  expectedBytes: expected.length,
  stderr: result.stderr.toString("utf8"),
  passed: result.status === status && result.stdout.equals(expected),
});

try {
  fs.writeFileSync(library, JSON.stringify({
    kind: "promptdeck.library",
    schemaVersion: 1,
    updatedAt: timestamp,
    prompts: scenarios.prompts.map(makePrompt),
  }), { mode: 0o600 });
  fs.writeFileSync(valuesFile, JSON.stringify({ name: "JSON 😀" + String.fromCharCode(10) }));
  fs.writeFileSync(invalidFile, "{ malformed");
  const originalLibraryHash = hash(fs.readFileSync(library));

  for (const scenario of scenarios.cases) {
    if (scenario.type === "bytes") {
      const actual = invoke(scenario.args);
      const result = bytesRecord(actual, Buffer.from(scenario.expectedStdout, "utf8"), scenario.expectedStatus);
      result.passed &&= !scenario.stderrRequired || actual.stderr.length > 0;
      results.push({ id: scenario.id, type: scenario.type, category: scenario.category, args: scenario.args, ...result });
    } else if (scenario.type === "json") {
      const actual = invoke(scenario.args);
      let parsed;
      let parseError;
      try { parsed = JSON.parse(actual.stdout.toString("utf8")); } catch (error) { parseError = error.message; }
      const semantic = scenario.assertion === "list fixtures"
        ? Array.isArray(parsed) && parsed.length === scenarios.prompts.length
        : parsed?.command === "/versions" && parsed?.resolved?.kind === "variant"
          && parsed?.resolved?.content === scenarios.prompts.find(prompt => prompt.id === "versions").variants[0].content;
      const stdoutSha256 = hash(actual.stdout);
      results.push({
        id: scenario.id,
        type: scenario.type,
        status: actual.status,
        stdoutHex: actual.stdout.toString("hex"),
        stdoutSha256,
        stderr: actual.stderr.toString("utf8"),
        passed: actual.status === scenario.expectedStatus && semantic
          && (!scenario.expectedStdoutSha256 || stdoutSha256 === scenario.expectedStdoutSha256),
        ...(parseError ? { parseError } : {}),
      });
    } else if (scenario.type === "pty") {
      const pty = spawnSync("python3", [path.join(here, "pty_capture.py")], {
        cwd: source,
        env: { ...process.env, PROMPTDECK_LIBRARY: library },
        input: JSON.stringify({ argv: [process.execPath, cli, ...scenario.args] }),
        encoding: "utf8",
        timeout: 15000,
      });
      if (pty.status !== 0) throw new Error("PTY driver failed: " + pty.stderr);
      const actual = JSON.parse(pty.stdout);
      const result = bytesRecord({
        status: actual.status,
        stdout: Buffer.from(actual.stdoutBase64, "base64"),
        stderr: Buffer.from(actual.stderrBase64, "base64"),
      }, Buffer.from(scenario.expectedStdout, "utf8"), scenario.expectedStatus);
      result.passed &&= actual.stdoutIsTty && !actual.outputPostProcessing;
      results.push({ id: scenario.id, type: scenario.type, stdoutIsTty: actual.stdoutIsTty, outputPostProcessing: actual.outputPostProcessing, ...result });
    } else if (scenario.type === "roundtrip") {
      const roundtripLibrary = path.join(temporary, "roundtrip.json");
      fs.writeFileSync(roundtripLibrary, JSON.stringify({ kind: "promptdeck.library", schemaVersion: 1, prompts: [] }), { mode: 0o600 });
      const original = Buffer.from(scenario.body, "utf8");
      const added = invoke(["add", "/roundtrip-source", "--file", "-"], original, roundtripLibrary);
      const printed = invoke(["print", "/roundtrip-source", "--exact"], undefined, roundtripLibrary);
      const readded = invoke(["add", "/roundtrip-copy", "--file", "-"], printed.stdout, roundtripLibrary);
      const shown = invoke(["show", "/roundtrip-copy", "--json"], undefined, roundtripLibrary);
      const restored = Buffer.from(JSON.parse(shown.stdout.toString("utf8")).resolved.content, "utf8");
      results.push({
        id: scenario.id,
        type: scenario.type,
        statuses: [added.status, printed.status, readded.status, shown.status],
        originalHex: original.toString("hex"),
        printedHex: printed.stdout.toString("hex"),
        restoredHex: restored.toString("hex"),
        passed: [added, printed, readded, shown].every(result => result.status === 0) && printed.stdout.equals(original) && restored.equals(original),
      });
    } else if (scenario.type === "library integrity") {
      const finalHash = hash(fs.readFileSync(library));
      results.push({ id: scenario.id, type: scenario.type, originalHash: originalLibraryHash, finalHash, passed: originalLibraryHash === finalHash });
    } else {
      throw new Error("Unknown fixed scenario type: " + scenario.type);
    }
  }
  assert.equal(results.length, scenarios.cases.length);
  report.completed = true;
} catch (error) {
  report.error = String(error.stack ?? error);
  report.completed = false;
  process.exitCode = 1;
} finally {
  report.passed = results.filter(result => result.passed).length;
  report.total = results.length;
  fs.writeFileSync(output, JSON.stringify(report, null, 2) + String.fromCharCode(10));
  fs.rmSync(temporary, { recursive: true, force: true });
  console.log(JSON.stringify({ output, completed: report.completed, passed: report.passed, total: report.total, error: report.error }, null, 2));
}
