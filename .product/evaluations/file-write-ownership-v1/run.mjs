import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const [sourceArg, revision, output] = process.argv.slice(2);
if (!output) throw Error("Usage: run.mjs SOURCE REVISION OUTPUT_JSON");
const source = path.resolve(sourceArg), here = path.dirname(fileURLToPath(import.meta.url));
const bundle = path.join(source, "bin/promptdeck.mjs"), observer = path.join(here, "fs-observer.cjs");
const temporary = await fs.mkdtemp(path.join(tmpdir(), "pd-file-ownership-"));
const controlled = path.join(temporary, "controlled.mjs");
const specBytes = await fs.readFile(path.join(here, "spec.json"));
const spec = JSON.parse(specBytes), results = [], children = new Set();
let sequence = 0;
let currentScenario = "fixture-preparation";
const pause = ms => new Promise(done => setTimeout(done, ms));
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const exists = file => fs.access(file).then(() => true, () => false);
const json = file => fs.readFile(file, "utf8").then(JSON.parse);
const bytes = file => fs.readFile(file);
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);
const row = (library, command) => library.prompts.find(item => item.command === command);
const exactBody = (library, command, text) => {
  const prompt = row(library, command);
  return prompt?.body === text && prompt.defaultVersionId === "v1" && prompt.versions.length === 1 && prompt.versions[0].id === "v1" && prompt.versions[0].content === text;
};
const basePreserved = (initial, current) => initial.prompts.every(prompt => same(prompt, current.prompts.find(item => item.id === prompt.id)));

function start(library, args, mode = "observe", options = {}) {
  const marker = path.join(temporary, "child-" + ++sequence);
  const task = options.task;
  const command = task ? [controlled, task, library, marker + ".copies.json"] : [bundle, ...args, "--library", options.libraryArgument ?? library];
  const child = spawn(process.execPath, ["--require", observer, ...command], {
    cwd: options.cwd ?? temporary,
    env: { ...process.env, PROMPTDECK_LIBRARY: library, PD_FIXED_LIBRARY: library, PD_FIXED_MARKER: marker, PD_FIXED_MODE: mode },
    stdio: ["ignore", "pipe", "pipe"]
  });
  children.add(child);
  let stdout = "", stderr = "";
  child.stdout.on("data", data => { stdout += data; });
  child.stderr.on("data", data => { stderr += data; });
  const handle = { child, marker, args, mode, task, finished: false };
  handle.completion = new Promise((resolve, reject) => {
    child.on("error", reject);
    child.on("close", (status, signal) => {
      children.delete(child);
      handle.finished = true;
      resolve({ args, task, mode, status, signal, stdout, stderr });
    });
  });
  return handle;
}
const trace = async handle => await exists(handle.marker + ".trace.json") ? json(handle.marker + ".trace.json") : null;
async function observe(handle, suffix) {
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    if (await exists(handle.marker + suffix)) return { kind: "boundary", suffix };
    if (handle.finished) return { kind: "completed", receipt: await handle.completion };
    await pause(10);
  }
  throw Error("Observer timed out at " + suffix);
}
const release = (handle, suffix = ".release") => fs.writeFile(handle.marker + suffix, "one explicit release\n");
const finished = async handle => ({ receipt: await handle.completion, trace: await trace(handle) });
const busy = result => result.receipt.status !== 0 && /busy|another.*(writer|process)|in use/i.test(result.receipt.stderr + result.receipt.stdout) && !/Added |Imported \(/.test(result.receipt.stderr) && result.trace?.renames.length === 0;
const passed = checks => Object.values(checks).every(Boolean);
let initialBytes, initialLibrary, backup;

async function fixture(id) {
  const directory = path.join(temporary, id);
  await fs.mkdir(directory);
  const library = path.join(directory, "library.json");
  await fs.writeFile(library, initialBytes);
  return library;
}
const add = (name, text = name.toUpperCase() + " exact\n") => ["add", "/" + name, "--content", text];
async function retry(library, args, options = {}) { return finished(start(library, args, "observe", options)); }
async function pair(id, firstName, secondName, secondArgs = add(secondName), secondOptions = {}) {
  const library = await fixture(id);
  const first = start(library, add(firstName), "hold");
  const firstBoundary = await observe(first, ".ready");
  if (firstBoundary.kind !== "boundary") throw Error("Owner never reached native rename");
  const heldBytes = await bytes(library);
  const second = start(library, secondArgs, "hold-first", secondOptions);
  const competingObservation = await observe(second, ".ready");
  const secondBeforeRelease = competingObservation.kind === "completed" ? await finished(second) : null;
  await release(first);
  const firstResult = await finished(first);
  const afterFirst = await json(library);
  if (competingObservation.kind === "boundary") await release(second);
  const secondResult = secondBeforeRelease ?? await finished(second);
  const explicitRetry = busy(secondResult) ? await retry(library, secondArgs, secondOptions) : null;
  const final = await json(library);
  return { library, heldBytesExact: heldBytes.equals(initialBytes), firstResult, secondResult, competingObservation,
    afterFirst, explicitRetry, final, finalBytesSha256: sha(await bytes(library)),
    checks: {
      heldBytesExact: heldBytes.equals(initialBytes),
      firstAcknowledged: firstResult.receipt.status === 0,
      contenderOutcome: busy(secondResult) || secondResult.receipt.status === 0,
      explicitRetrySucceeded: !explicitRetry || explicitRetry.receipt.status === 0,
      firstRecordRetained: exactBody(final, "/" + firstName, firstName.toUpperCase() + " exact\n"),
      initialRowsExact: basePreserved(initialLibrary, final)
    } };
}

try {
  const template = await fs.readFile(path.join(here, "controlled-driver.template.mjs"), "utf8");
  const contents = template.replace('"__PD_CORE__"', JSON.stringify(path.join(source, "src/core/index.ts"))).replace('"__PD_CLI__"', JSON.stringify(path.join(source, "src/cli/run.ts")));
  await build({ stdin: { contents, resolveDir: source, sourcefile: "file-ownership-controlled.mjs" }, bundle: true, platform: "node", format: "esm", target: "node20", outfile: controlled, logLevel: "silent" });
  const initialPath = path.join(temporary, "initial.json");
  await finished(start(initialPath, ["list"]));
  const baseAdd = await finished(start(initialPath, add("fixed-base", "BASE exact\n")));
  if (baseAdd.receipt.status !== 0) throw Error("Synthetic base fixture failed");
  initialBytes = await bytes(initialPath); initialLibrary = JSON.parse(initialBytes);
  const exported = await finished(start(initialPath, ["export", "-"]));
  backup = JSON.parse(exported.receipt.stdout);
  const imported = structuredClone(row(initialLibrary, "/fixed-base"));
  Object.assign(imported, { id: "fixed-imported", command: "/fixed-imported", title: "Imported fixture", aliases: [], body: "IMPORTED exact\n" });
  imported.versions = imported.versions.map(version => ({ ...version, promptId: imported.id, content: imported.body }));
  backup.data.prompts.push(imported);
  const backupPath = path.join(temporary, "incoming.json");
  await fs.writeFile(backupPath, JSON.stringify(backup));

  for (const scenario of spec.cases) {
    const { id } = scenario;
    currentScenario = id;
    let evidence, checks;
    if (id.startsWith("held-add-")) {
      const reverse = id.includes("beta-first"), first = reverse ? "fixed-beta" : "fixed-alpha", second = reverse ? "fixed-alpha" : "fixed-beta";
      evidence = await pair(id, first, second);
      checks = { ...evidence.checks, secondRecordRetained: exactBody(evidence.final, "/" + second, second.toUpperCase() + " exact\n") };
    } else if (id === "settled-collision-distinct-from-busy") {
      const library = await fixture(id);
      const success = await retry(library, add("fixed-alpha")), before = await bytes(library);
      const collision = await retry(library, add("fixed-alpha", "DO NOT REPLACE"));
      evidence = { success, collision, before: sha(before), after: sha(await bytes(library)) };
      checks = { firstSuccess: success.receipt.status === 0, collisionFailure: collision.receipt.status !== 0 && /already exists|collision/i.test(collision.receipt.stderr), distinctFromBusy: !busy(collision), exactBytes: before.equals(await bytes(library)) };
    } else if (id === "merge-safe-import-after-later-add" || id === "settings-and-add") {
      const settings = id === "settings-and-add";
      evidence = await pair(id, "fixed-later", "fixed-imported", settings ? [] : ["import", backupPath, "--mode", "merge-safe"], settings ? { task: "settings" } : {});
      checks = { ...evidence.checks, intendedMutation: settings ? evidence.final.settings.trigger === "!!" : exactBody(evidence.final, "/fixed-imported", "IMPORTED exact\n") };
    } else if (id === "first-use-seedless-control") {
      const library = path.join(temporary, id + ".json");
      const result = await finished(start(library, [], "observe", { task: "seedless" }));
      evidence = { result, stored: await json(library) };
      checks = { successful: result.receipt.status === 0, empty: evidence.stored.prompts.length === 0 };
    } else if (id === "first-use-seed-and-writer") {
      const library = path.join(temporary, id + ".json"), initializer = start(library, ["list"], "hold-first");
      const ready = await observe(initializer, ".ready");
      if (ready.kind !== "boundary") throw Error("Initializer did not reach rename");
      const pending = await trace(initializer), intendedSeeds = JSON.parse(pending.renames[0].payload).prompts;
      const writer = start(library, add("fixed-startup"), "hold-first"), observation = await observe(writer, ".ready");
      await release(initializer); const initialized = await finished(initializer);
      if (observation.kind === "boundary") await release(writer);
      const firstWriter = await finished(writer), explicitRetry = busy(firstWriter) ? await retry(library, add("fixed-startup")) : null;
      const final = await json(library);
      evidence = { initialized, observation, firstWriter, explicitRetry, intendedSeeds, final };
      checks = { initialized: initialized.receipt.status === 0, outcome: busy(firstWriter) || firstWriter.receipt.status === 0, retry: !explicitRetry || explicitRetry.receipt.status === 0,
        savedPrompt: exactBody(final, "/fixed-startup", "FIXED-STARTUP exact\n"), seedsExact: intendedSeeds.every(seed => same(seed, final.prompts.find(prompt => prompt.id === seed.id))) };
    } else {
      const library = await fixture(id);
      if (id === "rename-exception-release") {
        const failure = await finished(start(library, add("fixed-error"), "rename-error"));
        const retained = initialBytes.equals(await bytes(library)), next = await retry(library, add("fixed-after-error"));
        evidence = { failure, retained, next, final: await json(library) };
        checks = { injected: failure.trace?.injections.length === 1, failedBeforeCommit: failure.receipt.status !== 0 && failure.trace.renames.every(item => !item.committed), oldBytes: retained, nextSucceeds: next.receipt.status === 0 };
      } else if (id === "cleanup-failure-after-native-commit") {
        const result = await finished(start(library, add("fixed-cleanup"), "cleanup-error"));
        const beforeRecovery = await json(library), recovery = await retry(library, add("fixed-after-cleanup")), final = await json(library);
        evidence = { result, beforeRecovery, recovery, final };
        checks = { cleanupActuallyFailed: result.trace?.injections.includes("owned claim cleanup error after native commit"), commitProven: result.trace?.renames.some(item => item.committed), truthfulAcknowledgement: result.receipt.status === 0 || /committed|saved.*cleanup|written.*cleanup/i.test(result.receipt.stderr + result.receipt.stdout), committedData: exactBody(beforeRecovery, "/fixed-cleanup", "FIXED-CLEANUP exact\n"), recovery: recovery.receipt.status === 0 && Boolean(row(final, "/fixed-cleanup")) };
      } else if (id === "simultaneous-published-claims") {
        const alpha = start(library, add("fixed-dual-alpha"), "dual-scan"), first = await observe(alpha, ".before-scan");
        const beta = start(library, add("fixed-dual-beta"), "dual-scan"), second = await observe(beta, ".before-scan");
        let snapshots = false;
        if (first.kind === "boundary" && second.kind === "boundary") {
          await Promise.all([release(alpha, ".release-scan"), release(beta, ".release-scan")]);
          const scanned = await Promise.all([observe(alpha, ".scanned"), observe(beta, ".scanned")]);
          snapshots = scanned.every(item => item.kind === "boundary");
          await Promise.all([release(alpha, ".release-snapshot"), release(beta, ".release-snapshot")]);
        }
        const outcomes = await Promise.all([finished(alpha), finished(beta)]), beforeRetry = await bytes(library);
        const retries = [await retry(library, add("fixed-dual-alpha")), await retry(library, add("fixed-dual-beta"))];
        evidence = { first, second, snapshots, outcomes, retries, final: await json(library) };
        checks = { bothSnapshots: snapshots, bothDeclineSafely: outcomes.every(busy), oldBytes: beforeRetry.equals(initialBytes), explicitRetries: retries.every(item => item.receipt.status === 0) };
      } else {
        const afterCommit = id === "killed-after-native-commit";
        const owner = start(library, add("fixed-owner"), afterCommit ? "hold-after" : "hold");
        const boundary = await observe(owner, afterCommit ? ".committed" : ".ready");
        if (boundary.kind !== "boundary") throw Error("Owner boundary not reached");
        if (id === "existing-read-only-during-write") {
          const reads = [];
          for (const args of [["list"], ["export", "-"], ["import", backupPath, "--dry-run"]]) reads.push(await retry(library, args));
          const beforeRelease = await bytes(library); await release(owner); const ownerResult = await finished(owner);
          evidence = { reads, ownerResult };
          checks = { readsSucceed: reads.every(item => item.receipt.status === 0), noReadClaims: reads.every(item => item.trace?.claims.length === 0), noReadRenames: reads.every(item => item.trace?.renames.length === 0), exactBytes: beforeRelease.equals(initialBytes) };
        } else if (id === "successful-copy-usage-busy") {
          const copyHandle = start(library, [], "observe", { task: "copy" });
          const copy = await finished(copyHandle);
          const copies = await exists(copyHandle.marker + ".copies.json") ? await json(copyHandle.marker + ".copies.json") : [];
          const heldExact = initialBytes.equals(await bytes(library)); await release(owner); const ownerResult = await finished(owner);
          evidence = { copy, copies, heldExact, ownerResult };
          checks = { oneCopy: same(copies, ["BASE exact\n"]), successfulOutcome: copy.receipt.status === 0, noUsageRename: copy.trace?.renames.length === 0, heldExact };
        } else if (id === "path-aliases-and-independent-library") {
          const linkedParent = path.join(temporary, "linked-parent"); await fs.symlink(path.dirname(library), linkedParent, "dir");
          const attempts = [];
          for (const options of [{ cwd: path.dirname(library), libraryArgument: "library.json" }, { libraryArgument: path.join(linkedParent, "library.json") }]) attempts.push(await retry(library, add("fixed-path"), options));
          const different = await fixture(id + "-separate"), unrelated = await retry(different, add("fixed-independent"));
          const heldExact = initialBytes.equals(await bytes(library)); await release(owner); const ownerResult = await finished(owner), explicitRetry = await retry(library, add("fixed-path"));
          evidence = { attempts, unrelated, heldExact, ownerResult, explicitRetry, final: await json(library) };
          checks = { sameTargetDeclines: attempts.every(busy), independentSucceeds: unrelated.receipt.status === 0, heldExact, retrySucceeds: explicitRetry.receipt.status === 0, ownerRetained: Boolean(row(evidence.final, "/fixed-owner")) };
        } else if (id === "malformed-owner-stays-busy") {
          const observed = await trace(owner), claim = observed.claims[0];
          const malformed = claim ? path.join(path.dirname(claim), "unresolved-owner-fixed-fixture") : null;
          if (malformed) await fs.mkdir(malformed);
          await release(owner); const ownerResult = await finished(owner), contender = await retry(library, add("fixed-unresolved"));
          evidence = { observed, malformed, ownerResult, contender, malformedRemains: malformed ? await exists(malformed) : false };
          checks = { protocolObserved: Boolean(claim), conservativelyBusy: busy(contender), malformedRemains: evidence.malformedRemains };
          if (malformed) await fs.rmdir(malformed);
        } else if (id === "paused-live-owner") {
          owner.child.kill("SIGSTOP"); const contender = await retry(library, add("fixed-paused"));
          const retained = initialBytes.equals(await bytes(library)); owner.child.kill("SIGCONT"); await release(owner); const ownerResult = await finished(owner);
          evidence = { contender, retained, ownerResult, platform: process.platform };
          checks = { refusesPausedOwner: busy(contender), oldBytes: retained, ownerSucceeds: ownerResult.receipt.status === 0 };
        } else if (id.startsWith("killed-")) {
          const prior = await bytes(library); owner.child.kill("SIGKILL"); const killed = await finished(owner);
          const recoveryNames = afterCommit ? ["fixed-recovery"] : ["fixed-recovery-a", "fixed-recovery-b"];
          const outcomes = await Promise.all(recoveryNames.map(name => finished(start(library, add(name)))));
          const retries = [];
          for (let index = 0; index < outcomes.length; index++) if (busy(outcomes[index])) retries.push(await retry(library, add(recoveryNames[index])));
          const final = await json(library), originalClaimsRemoved = (await Promise.all((killed.trace?.claims ?? []).map(exists))).every(value => !value);
          evidence = { killed, outcomes, retries, priorSha256: sha(prior), final, originalClaimsRemoved };
          checks = { killed: killed.receipt.signal === "SIGKILL", ownerData: afterCommit ? exactBody(final, "/fixed-owner", "FIXED-OWNER exact\n") : !row(final, "/fixed-owner"), oldStateBeforeRecovery: afterCommit || prior.equals(initialBytes), recoveryRecords: recoveryNames.every(name => exactBody(final, "/" + name, name.toUpperCase() + " exact\n")), validRecoveryOutcomes: outcomes.every(item => item.receipt.status === 0 || busy(item)), retries: retries.every(item => item.receipt.status === 0), deadClaimsRemoved: originalClaimsRemoved };
        } else throw Error("Unknown fixed scenario " + id);
      }
    }
    results.push({ id, checks, passed: passed(checks), evidence });
    await fs.writeFile(output, JSON.stringify({ revision, incomplete: true, results }, null, 2) + "\n");
  }
  const provenancePaths = [bundle, observer, fileURLToPath(import.meta.url), path.join(here, "controlled-driver.template.mjs"), path.join(source, "src/core/fileStore.ts"), path.join(source, "src/core/library.ts"), path.join(source, "src/cli/run.ts")];
  const hashes = await Promise.all(provenancePaths.map(async file => ({ path: file, sha256: sha(await bytes(file)) })));
  const report = { revision, source, evidenceType: "synthetic packaged CLI plus controlled source runtime", node: process.version, platform: process.platform, specSha256: sha(specBytes), hashes,
    initialLibrary, passed: results.filter(item => item.passed).length, total: results.length, results };
  await fs.writeFile(output, JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify({ passed: report.passed, total: report.total, results: results.map(({ id, passed, checks }) => ({ id, passed, checks })) }, null, 2));
} catch (error) {
  await fs.writeFile(output, JSON.stringify({ revision, source, incomplete: true, currentScenario, results,
    observerError: { name: error.name, message: error.message, stack: error.stack } }, null, 2) + "\n");
  throw error;
} finally {
  for (const child of children) child.kill("SIGKILL");
  await Promise.all([...children].map(child => new Promise(resolve => child.once("close", resolve))));
  await fs.rm(temporary, { recursive: true, force: true });
}
