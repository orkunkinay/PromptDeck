import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync, execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { performance } from "node:perf_hooks";

const workspace = path.resolve(process.argv[2] ?? process.cwd());
const revision = execFileSync("git", ["rev-parse", process.argv[3] ?? "070a28f"], { cwd: workspace, encoding: "utf8" }).trim();
const resultPath = path.resolve(process.argv[4] ?? "/tmp/pd-workflow-reuse-pair-result.json");
const order = process.argv[5] ?? "candidate-first";
assert.ok(["candidate-first", "control-first"].includes(order), "Use candidate-first or control-first.");
const trackedFiles = execFileSync("git", ["ls-tree", "-rz", "--name-only", revision], { cwd: workspace }).toString("utf8").split("\0").filter(Boolean);
const archive = execFileSync("git", ["archive", revision], { cwd: workspace, maxBuffer: 64 * 1024 * 1024 });
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "pd-workflow-pair-"));
const logs = path.join(temporary, "logs");
fs.mkdirSync(logs);
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const result = {
  hypothesis: "One frozen v1 production build can feed package policy and E2E after an explicit TypeScript gate, making the separate npm build unnecessary in the same exact archive.",
  revision,
  archiveSha256: hash(archive),
  node: process.version,
  processOrder: order === "candidate-first" ? ["candidate", "control"] : ["control", "candidate"],
  conditions: {
    source: "Both independent source directories extracted from the same in-memory tracked archive.",
    dependencies: "Same existing root and VS Code node_modules directories linked into each archive.",
    timing: "Sequential " + order + ", no forced filesystem or runtime cache clearing.",
    heavyTaskCoordination: "PromptDeck cooperating agents hold heavy gates during this pair.",
    externalBackground: "Document background workload separately. This runner does not stop or manage unrelated processes.",
  },
  gates: [
    "root TypeScript",
    "root unit tests",
    "standalone CLI package build",
    "VS Code TypeScript",
    "VS Code build",
    "unchanged frozen v1 product suite and its two production Vite builds",
    "package policy validation",
    "Chromium E2E",
  ],
  workflows: [],
};
function digestTree(directory) {
  const entries = [];
  const visit = (folder, prefix = "") => {
    for (const item of fs.readdirSync(folder).sort()) {
      const absolute = path.join(folder, item);
      const relative = prefix ? prefix + "/" + item : item;
      const stats = fs.statSync(absolute);
      if (stats.isDirectory()) visit(absolute, relative);
      else entries.push({
        file: relative,
        bytes: stats.size,
        mode: stats.mode & 0o777,
        sha256: hash(fs.readFileSync(absolute)),
      });
    }
  };
  visit(directory);
  return { sha256: hash(JSON.stringify(entries)), entries };
}
function digestSource(source) {
  return hash(JSON.stringify(trackedFiles.map(file => ({
    file,
    sha256: hash(fs.readFileSync(path.join(source, file))),
  }))));
}
function stripTimings(value) {
  if (Array.isArray(value)) return value.map(stripTimings);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value)
    .filter(([key]) => !["elapsedMs", "searchToFirstResultMs"].includes(key))
    .map(([key, item]) => [key, stripTimings(item)]));
  return value;
}
try {
  for (const kind of result.processOrder) {
    const source = path.join(temporary, kind);
    fs.mkdirSync(source);
    const extracted = spawnSync("tar", ["-x", "-C", source], { input: archive });
    assert.equal(extracted.status, 0);
    fs.symlinkSync(path.join(workspace, "node_modules"), path.join(source, "node_modules"));
    fs.symlinkSync(path.join(workspace, "extensions/vscode/node_modules"), path.join(source, "extensions/vscode/node_modules"));
    const workflow = { kind, commands: [], snapshots: {}, source, sourceInputBefore: digestSource(source) };
    result.workflows.push(workflow);
    const gate = (id, command, args) => {
      const start = performance.now();
      const completed = spawnSync(command, args, {
        cwd: source,
        env: { ...process.env, PROMPTDECK_EVAL_COMMIT: revision, FORCE_COLOR: "0" },
        encoding: "utf8",
        maxBuffer: 32 * 1024 * 1024,
        timeout: 120000,
      });
      const elapsedMs = performance.now() - start;
      const output = (completed.stdout ?? "") + (completed.stderr ?? "");
      const log = path.join(logs, kind + "-" + id + ".log");
      fs.writeFileSync(log, output);
      workflow.commands.push({
        id,
        executable: command,
        args,
        exitCode: completed.status,
        elapsedMs,
        log,
        ...(id === "unit" ? { counts: output.match(/Tests\s+[^\n]+/)?.[0]?.trim() ?? null } : {}),
        ...(id === "e2e" ? { counts: output.match(/\d+ passed \([^)]+\)/)?.[0] ?? null } : {}),
      });
      if (completed.status !== 0) throw new Error(kind + "/" + id + " failed: " + (completed.error?.message ?? output.slice(-1500)));
    };
    const npm = (id, script, extra = []) => gate(id, "npm", ["run", script, ...extra]);

    npm("typecheck", "typecheck");
    npm("unit", "test");
    if (kind === "control") {
      npm("duplicate-build", "build");
      workflow.snapshots.preSuiteRawDist = digestTree(path.join(source, "dist"));
    }
    npm("cli-package-build", "build:cli");
    workflow.snapshots.cli = { sha256: hash(fs.readFileSync(path.join(source, "bin/promptdeck.mjs"))), mode: fs.statSync(path.join(source, "bin/promptdeck.mjs")).mode & 0o777 };
    gate("vscode-typecheck", "npm", ["run", "typecheck", "--prefix", "extensions/vscode"]);
    gate("vscode-build", "npm", ["run", "build", "--prefix", "extensions/vscode"]);
    workflow.snapshots.vscode = digestTree(path.join(source, "extensions/vscode/dist"));
    const evaluation = path.join(temporary, kind + "-v1.json");
    gate("v1", process.execPath, [path.join(source, ".product/evaluations/v1/run.mjs"), source, evaluation]);
    const product = JSON.parse(fs.readFileSync(evaluation, "utf8"));
    assert.equal(product.sourceCommit, revision);
    workflow.product = {
      sourceCommit: product.sourceCommit,
      sourceProvenance: product.sourceProvenance,
      scenariosSha256: product.scenariosSha256,
      sourceHashes: product.sourceHashes,
      summary: product.summary,
      search: product.search,
      cli: stripTimings(product.cli),
      browser: stripTimings(product.browser),
      performanceCoverage: product.performance.map(item => ({ size: item.size, repeats: item.repeats })),
    };
    workflow.rawProductArtifact = evaluation;
    workflow.snapshots.postSuiteRawDist = digestTree(path.join(source, "dist"));
    npm("package-policy", "validate:package");
    workflow.snapshots.validatedDist = digestTree(path.join(source, "dist"));
    npm("e2e", "test:e2e");
    workflow.snapshots.afterE2E = digestTree(path.join(source, "dist"));
    workflow.gateElapsedMs = workflow.commands.reduce((sum, item) => sum + item.elapsedMs, 0);
    workflow.sourceInputAfter = digestSource(source);
    assert.equal(workflow.sourceInputBefore, workflow.sourceInputAfter);
    assert.equal(workflow.snapshots.validatedDist.sha256, workflow.snapshots.afterE2E.sha256);
    if (kind === "control") assert.equal(workflow.snapshots.preSuiteRawDist.sha256, workflow.snapshots.postSuiteRawDist.sha256);
    fs.writeFileSync(resultPath, JSON.stringify(result, null, 2));
  }
  const candidate = result.workflows.find(workflow => workflow.kind === "candidate");
  const control = result.workflows.find(workflow => workflow.kind === "control");
  assert.equal(candidate.sourceInputBefore, control.sourceInputBefore);
  assert.deepEqual(candidate.product, control.product);
  assert.deepEqual(candidate.snapshots.postSuiteRawDist, control.snapshots.postSuiteRawDist);
  assert.deepEqual(candidate.snapshots.validatedDist, control.snapshots.validatedDist);
  assert.deepEqual(candidate.snapshots.cli, control.snapshots.cli);
  assert.deepEqual(candidate.snapshots.vscode, control.snapshots.vscode);
  assert.ok(candidate.commands.find(command => command.id === "unit").counts);
  assert.equal(candidate.commands.find(command => command.id === "unit").counts, control.commands.find(command => command.id === "unit").counts);
  assert.deepEqual(candidate.commands.map(command => command.id), control.commands.filter(command => command.id !== "duplicate-build").map(command => command.id));
  assert.match(candidate.commands.find(command => command.id === "e2e").counts ?? "", /^12 passed/);
  assert.match(control.commands.find(command => command.id === "e2e").counts ?? "", /^12 passed/);
  const omittedMs = control.commands.find(command => command.id === "duplicate-build").elapsedMs;
  result.outcome = {
    equivalent: true,
    rawDistSha256: candidate.snapshots.postSuiteRawDist.sha256,
    validatedDistSha256: candidate.snapshots.validatedDist.sha256,
    cliSha256: candidate.snapshots.cli.sha256,
    vscodeSha256: candidate.snapshots.vscode.sha256,
    candidateGateElapsedMs: candidate.gateElapsedMs,
    controlGateElapsedMs: control.gateElapsedMs,
    observedSavedMs: control.gateElapsedMs - candidate.gateElapsedMs,
    duplicateBuildMs: omittedMs,
    sourceBuildProcessesRemoved: { typescriptNoEmit: 1, viteProduction: 2 },
    retainedDeclaredGateKinds: result.gates.length,
    interpretation: "One paired observation. Cache order and unrelated background workload prevent a general speed claim.",
  };
  result.completed = true;
} catch (error) {
  result.error = String(error.stack ?? error);
  result.completed = false;
  process.exitCode = 1;
} finally {
  result.artifactsDirectory = temporary;
  fs.writeFileSync(resultPath, JSON.stringify(result, null, 2));
  console.log(JSON.stringify({ resultPath, completed: result.completed, outcome: result.outcome, error: result.error }, null, 2));
}
