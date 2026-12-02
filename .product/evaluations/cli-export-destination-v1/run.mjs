import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";

const [sourceArg, revision, output] = process.argv.slice(2);
if (!output) throw Error("Usage: run.mjs SOURCE FULL_REVISION OUTPUT_JSON");
const source = path.resolve(sourceArg), bundle = path.join(source, "bin/promptdeck.mjs"), here = path.dirname(fileURLToPath(import.meta.url));
const scenarioBytes = await fs.readFile(path.join(here, "scenarios.json")), scenarios = JSON.parse(scenarioBytes);
const temporary = await fs.mkdtemp(path.join(tmpdir(), "pd-export-path-fixed-"));
const children = new Set(), results = [];
const payload = "Reusable α\r\nsecond line without final newline";
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const exists = file => fs.access(file).then(() => true, () => false);
const json = file => fs.readFile(file, "utf8").then(JSON.parse);
let currentScenario = "fixture-preparation";
function cli(library, args, options = {}) {
  const env = { ...process.env, PROMPTDECK_LIBRARY: library, ...options.env };
  const child = spawn(process.execPath, [bundle, ...args, ...(options.environmentOnly ? [] : ["--library", library])], {
    env, cwd: options.cwd ?? temporary, stdio: ["ignore", "pipe", "pipe"]
  });
  children.add(child);
  const stdout = [], stderr = [];
  child.stdout.on("data", chunk => stdout.push(chunk)); child.stderr.on("data", chunk => stderr.push(chunk));
  return new Promise((resolve, reject) => {
    child.on("error", reject);
    child.on("close", (status, signal) => {
      children.delete(child);
      resolve({ args, environmentOnly: Boolean(options.environmentOnly), status, signal,
        stdout: Buffer.concat(stdout).toString("utf8"), stdoutHex: Buffer.concat(stdout).toString("hex"), stderr: Buffer.concat(stderr).toString("utf8") });
    });
  });
}
async function identity(file) {
  const link = await fs.lstat(file), target = await fs.stat(file);
  return {
    link: { dev: link.dev, ino: link.ino, mode: link.mode, nlink: link.nlink, size: link.size, symbolic: link.isSymbolicLink(),
      ...(link.isSymbolicLink() ? { destination: await fs.readlink(file) } : {}) },
    target: { dev: target.dev, ino: target.ino, mode: target.mode, nlink: target.nlink, size: target.size }
  };
}
const actionableRejection = receipt => receipt.status !== 0 && /library|destination|export|backup/i.test(receipt.stderr) && /different|another|choose|select|cannot|can.t|must|use /i.test(receipt.stderr);
const noSuccess = receipt => !/exported backup/i.test(receipt.stdout + receipt.stderr);
const normalized = rows => rows.map(prompt => ({ ...prompt, usageCount: prompt.usageCount || prompt.useCount || 0, useCount: prompt.useCount || prompt.usageCount || 0 }));

try {
  const base = path.join(temporary, "initial-library.json");
  const added = await cli(base, ["add", "/destination-check", "--content", "Earlier body", "--alias", "destination-short", "--tags", "backup,local", "--desc", "Synthetic export destination fixture"]);
  const edited = await cli(base, ["edit", "/destination-check", "--content", payload]);
  if (added.status !== 0 || edited.status !== 0) throw Error("Ordinary fixture authoring failed");
  const initialBytes = await fs.readFile(base), initial = JSON.parse(initialBytes);
  for (const scenario of scenarios.cases) {
    currentScenario = scenario.id;
    const directory = path.join(temporary, scenario.id); await fs.mkdir(directory);
    const library = path.join(directory, "library.json");
    const options = { cwd: directory };
    if (scenario.kind !== "rejectMissing") await fs.writeFile(library, initialBytes);
    let destination = library;
    if (scenario.id === "ordinary-relative-destination") destination = "./library.json";
    if (scenario.id === "environment-library-path") options.environmentOnly = true;
    if (scenario.id === "environment-home-path") {
      options.environmentOnly = true;
      options.env = { PROMPTDECK_LIBRARY: "", PROMPTDECK_HOME: directory };
    }
    if (scenario.link) {
      destination = path.join(directory, scenario.link + "-backup.json");
      try {
        if (scenario.link === "symlink") await fs.symlink(library, destination);
        else await fs.link(library, destination);
      } catch (error) {
        if (!["EPERM", "EACCES", "ENOTSUP", "EOPNOTSUPP", "EXDEV"].includes(error.code)) throw error;
        results.push({ id: scenario.id, supported: false, limitation: { code: error.code, message: error.message, platform: process.platform } });
        continue;
      }
    }
    if (["safe", "overwrite"].includes(scenario.kind)) {
      const backups = path.join(directory, "backups"); await fs.mkdir(backups);
      destination = path.join(backups, scenario.kind === "safe" ? "library.json" : "ordinary-backup.json");
      if (scenario.kind === "overwrite") await fs.writeFile(destination, "OLD synthetic backup contents\n");
    }
    if (scenario.kind === "stdout") destination = scenario.output;
    const beforeDirectory = await fs.readdir(directory);
    const sourceBefore = scenario.kind === "rejectMissing" ? null : await identity(library);
    const targetBefore = scenario.link ? await identity(destination) : null;
    const args = ["export", ...(destination === undefined ? [] : [destination])];
    const receipt = await cli(library, args, options);
    const afterDirectory = await fs.readdir(directory);
    let evidence, checks;
    if (scenario.kind === "rejectMissing") {
      evidence = { destination, beforeDirectory, afterDirectory, receipt, libraryExists: await exists(library) };
      checks = { nonzeroActionable: actionableRejection(receipt), noSuccess: noSuccess(receipt), remainsAbsent: !evidence.libraryExists,
        noInitializationArtifacts: isDeepStrictEqual(beforeDirectory, afterDirectory) };
    } else {
      const afterBytes = await fs.readFile(library), sourceAfter = await identity(library), targetAfter = scenario.link ? await identity(destination) : null;
      if (scenario.kind === "reject") {
        const print = await cli(library, ["print", "/destination-short", "--exact"], options);
        const list = await cli(library, ["list"], options);
        evidence = { destination, receipt, sourceBefore, sourceAfter, targetBefore, targetAfter, print, list,
          beforeBytesSha256: sha(initialBytes), afterBytesSha256: sha(afterBytes), afterReadBytesSha256: sha(await fs.readFile(library)) };
        checks = { nonzeroActionable: actionableRejection(receipt), noSuccess: noSuccess(receipt), wholeLibraryExact: initialBytes.equals(afterBytes) && initialBytes.equals(await fs.readFile(library)),
          sourceIdentityExact: isDeepStrictEqual(sourceBefore, sourceAfter), linkMetadataExact: isDeepStrictEqual(targetBefore, targetAfter),
          sameUnderlyingTargetEstablished: !scenario.link || (targetBefore.target.dev === sourceBefore.target.dev && targetBefore.target.ino === sourceBefore.target.ino),
          subsequentReuseExact: print.status === 0 && print.stdoutHex === Buffer.from(payload).toString("hex"), subsequentListUsable: list.status === 0 };
      } else {
        const backupBytes = scenario.kind === "stdout" ? Buffer.from(receipt.stdout) : await fs.readFile(destination);
        const backup = JSON.parse(backupBytes);
        const transportFile = scenario.kind === "stdout" ? path.join(directory, "stdout-backup.json") : destination;
        if (scenario.kind === "stdout") await fs.writeFile(transportFile, backupBytes);
        const restored = path.join(directory, "restored.json");
        const imported = await cli(restored, ["import", transportFile, "--mode", "replace"]);
        const restoredState = await json(restored), print = await cli(restored, ["print", "/destination-short", "--exact"]);
        evidence = { destination, receipt, sourceBefore, sourceAfter, backupKind: backup.kind, backupBytesSha256: sha(backupBytes), imported, print,
          restoredPrompt: restoredState.prompts.find(prompt => prompt.command === "/destination-check"), beforeDirectory, afterDirectory };
        checks = { successful: receipt.status === 0, validBackup: backup.kind === "promptdeck.backup", sourceBytesExact: initialBytes.equals(afterBytes),
          exactBackupPrompts: isDeepStrictEqual(backup.data.prompts, initial.prompts), exactBackupSettings: isDeepStrictEqual(backup.data.settings, initial.settings),
          importedRecordsExactAfterKnownNormalization: imported.status === 0 && isDeepStrictEqual(restoredState.prompts, normalized(initial.prompts)),
          importedSettingsExact: isDeepStrictEqual(restoredState.settings, initial.settings), importedReuseExact: print.status === 0 && print.stdoutHex === Buffer.from(payload).toString("hex") };
        if (scenario.kind === "stdout") {
          checks.normalStdoutFraming = receipt.stdout.endsWith("\n") && !receipt.stdout.endsWith("\n\n") && receipt.stderr === "";
          checks.noOutputFile = isDeepStrictEqual(beforeDirectory, afterDirectory);
        } else checks.outputAcknowledged = /exported backup/i.test(receipt.stderr);
      }
    }
    results.push({ id: scenario.id, supported: true, checks, passed: Object.values(checks).every(Boolean), evidence });
    await fs.writeFile(output, JSON.stringify({ revision, source, incomplete: true, results }, null, 2) + "\n");
  }
  const hashes = await Promise.all([bundle, path.join(source, "src/cli/run.ts"), path.join(source, "src/core/fileStore.ts"), fileURLToPath(import.meta.url)].map(async file => ({ path: file, sha256: sha(await fs.readFile(file)) })));
  const supported = results.filter(result => result.supported), allChecks = supported.flatMap(result => Object.values(result.checks));
  const report = { revision, source, evidenceType: scenarios.evidenceType, node: process.version, platform: process.platform,
    hashes, scenarioSha256: sha(scenarioBytes), initialLibrarySha256: sha(initialBytes), initialPrompt: initial.prompts.find(prompt => prompt.command === "/destination-check"),
    passed: supported.filter(result => result.passed).length, total: supported.length, unsupported: results.filter(result => !result.supported).length,
    assertions: { passed: allChecks.filter(Boolean).length, total: allChecks.length }, results };
  await fs.writeFile(output, JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify({ passed: report.passed, total: report.total, unsupported: report.unsupported, assertions: report.assertions, results: results.map(({ id, passed, checks, supported }) => ({ id, passed, checks, supported })) }, null, 2));
} catch (error) {
  await fs.writeFile(output, JSON.stringify({ revision, source, currentScenario, incomplete: true, results, observerError: { name: error.name, message: error.message, stack: error.stack } }, null, 2) + "\n");
  throw error;
} finally {
  for (const child of children) child.kill("SIGKILL");
  await Promise.all([...children].map(child => new Promise(resolve => child.once("close", resolve))));
  await fs.rm(temporary, { recursive: true, force: true });
}
