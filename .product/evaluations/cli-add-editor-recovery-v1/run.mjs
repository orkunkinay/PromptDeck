import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";

const [sourceArg, revision, output] = process.argv.slice(2);
if (!output) throw Error("Usage: run.mjs SOURCE FULL_REVISION OUTPUT_JSON");
const source = path.resolve(sourceArg), bundle = path.join(source, "bin/promptdeck.mjs"), here = path.dirname(fileURLToPath(import.meta.url));
const editor = path.join(here, "editor.cjs"), temporary = await fs.mkdtemp(path.join(tmpdir(), "pd-add-editor-fixed-"));
const scenarioBytes = await fs.readFile(path.join(here, "scenarios.json")), scenarios = JSON.parse(scenarioBytes);
const results = [], children = new Set();
const exists = file => fs.access(file).then(() => true, () => false);
const quote = value => "'" + value.replaceAll("'", "'\\''") + "'";
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const pause = ms => new Promise(done => setTimeout(done, ms));
let currentScenario = "fixture-preparation";
try {
  for (const scenario of scenarios) {
    currentScenario = scenario.id;
    const folder = path.join(temporary, scenario.id), editorTemporary = path.join(folder, "owned-editor-tmp");
    await fs.mkdir(editorTemporary, { recursive: true });
    const library = path.join(folder, "library.json");
    const env = { ...process.env, PROMPTDECK_LIBRARY: library, EDITOR: quote(process.execPath) + " " + quote(editor), VISUAL: "", TMPDIR: editorTemporary,
      PD_ADD_FIXED_CONTROL: folder, PD_ADD_FIXED_MODE: scenario.editorMode ?? "save" };
    const cli = args => {
      const result = spawnSync(process.execPath, [bundle, ...args, "--library", library], { env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 15000 });
      if (result.error) throw result.error;
      return { args, status: result.status, signal: result.signal, stdout: result.stdout, stderr: result.stderr };
    };
    const initialized = scenario.firstUse ? null : cli(["list"]);
    const originalOwner = scenario.existingOwner ? cli(["add", "/fixed-add", "--title", "Existing owner", "--content", "EXISTING exact\n", "--alias", "/existing-owner"]) : null;
    const beforeExists = await exists(library), beforeBytes = beforeExists ? await fs.readFile(library) : null;
    let stdout = "", stderr = "", completed = false;
    const child = spawn(process.execPath, [bundle, "add", "/fixed-add", "--edit", "--library", library], { env, stdio: ["ignore", "pipe", "pipe"] });
    children.add(child); child.stdout.on("data", data => { stdout += data; }); child.stderr.on("data", data => { stderr += data; });
    const completion = new Promise((resolve, reject) => {
      child.on("error", reject);
      child.on("close", (status, signal) => { children.delete(child); completed = true; resolve({ status, signal, stdout, stderr }); });
    });
    const readyPath = path.join(folder, "ready.json"), deadline = Date.now() + 10000;
    while (!(await exists(readyPath))) {
      if (completed || Date.now() > deadline) throw Error("Controlled Add editor did not reach readiness");
      await pause(10);
    }
    const ready = JSON.parse(await fs.readFile(readyPath, "utf8"));
    const libraryExistsDuringEditor = await exists(library);
    const competing = scenario.concurrentOwner ? cli(["add", "/fixed-add", "--title", "Concurrent owner", "--content", "CONCURRENT exact\n", "--alias", "/concurrent-owner"]) : null;
    const beforeReleaseBytes = await exists(library) ? await fs.readFile(library) : null;
    await fs.writeFile(path.join(folder, "release"), "one release\n");
    const receipt = await completion;
    const afterExists = await exists(library), afterBytes = afterExists ? await fs.readFile(library) : null, after = afterBytes ? JSON.parse(afterBytes) : null;
    const draftExists = await exists(ready.filename), directoryExists = await exists(path.dirname(ready.filename));
    const retainedText = draftExists ? await fs.readFile(ready.filename, "utf8") : null;
    const retainedMode = draftExists ? (await fs.stat(ready.filename)).mode & 0o777 : null;
    const retainedDirectoryMode = directoryExists ? (await fs.stat(path.dirname(ready.filename))).mode & 0o777 : null;
    const openings = (await fs.readFile(path.join(folder, "openings.jsonl"), "utf8")).trim().split("\n").map(JSON.parse);
    const entries = await fs.readdir(editorTemporary), feedback = receipt.stdout + receipt.stderr;
    const target = after?.prompts.find(prompt => prompt.command === "/fixed-add");
    const checks = {
      exactlyOneEditorOpen: openings.length === 1,
      assignedPrivateDraft: ready.existsBeforeExit && ready.initialMode === 0o600 && ready.filename.startsWith(editorTemporary + path.sep),
      noDraftInFeedback: ![ready.body, ready.title, "/fixed-add-alias", "private-authored-tag", "Private authored description"].some(text => feedback.includes(text))
    };
    let reuse;
    if (scenario.retain) {
      const occurrences = feedback.split(ready.filename).length - 1;
      Object.assign(checks, { nonzeroOriginalCollision: receipt.status !== 0 && /already exists|collision/i.test(receipt.stderr), noSuccessAcknowledgement: !/Added \/fixed-add/.test(feedback),
        oneActionableOriginalPath: occurrences === 1 && /recover|kept|open.*draft/i.test(receipt.stderr), completeDraftRetained: draftExists && retainedText === ready.edited,
        privateRecoveryFile: retainedMode === 0o600 && retainedDirectoryMode === 0o700,
        oneRetainedManagedDirectory: entries.length === 1 && entries[0] === path.basename(path.dirname(ready.filename)),
        wholeLibraryExact: Boolean(beforeReleaseBytes && afterBytes && beforeReleaseBytes.equals(afterBytes)),
        competingWriteCompleted: !scenario.concurrentOwner || competing.status === 0 });
      reuse = cli(["print", "/fixed-add", "--exact"]);
      checks.savedOwnerStillReusable = reuse.status === 0 && reuse.stdout === (scenario.concurrentOwner ? "CONCURRENT exact\n" : "EXISTING exact\n");
    } else if (scenario.cancel || scenario.unchanged) {
      Object.assign(checks, { existingOutcome: scenario.cancel ? receipt.status !== 0 && /without saving|editor/i.test(receipt.stderr) : receipt.status === 0 && /aborted|unchanged/i.test(receipt.stderr),
        wholeLibraryExact: Boolean(beforeBytes && afterBytes && beforeBytes.equals(afterBytes)), draftCleaned: !draftExists && !directoryExists && entries.length === 0,
        noNewRecord: !target, noRecoveryPathOnAbort: !feedback.includes(ready.filename) });
    } else {
      reuse = cli(["print", "/fixed-add-alias", "--exact"]);
      Object.assign(checks, { oneSuccessAcknowledgement: receipt.status === 0 && feedback.match(/Added \/fixed-add/g)?.length === 1,
        oneExactV1: target?.versions.length === 1 && target.defaultVersionId === "v1" && target.versions[0].content === ready.body && target.body === ready.body,
        exactAuthoredMetadata: target?.title === ready.title && isDeepStrictEqual(target.aliases, ["/fixed-add-alias"]) && isDeepStrictEqual(target.tags, ["private-authored-tag"]) && target.description === "Private authored description",
        originalSavedRecordsExact: !beforeBytes || JSON.parse(beforeBytes).prompts.every(prompt => isDeepStrictEqual(prompt, after.prompts.find(item => item.id === prompt.id))),
        exactAliasReuse: reuse.status === 0 && reuse.stdout === ready.body,
        draftCleaned: !draftExists && !directoryExists && entries.length === 0,
        noFirstUseWriteBeforeEditorDone: !scenario.firstUse || (!beforeExists && !libraryExistsDuringEditor) });
    }
    results.push({ id: scenario.id, checks, passed: Object.values(checks).every(Boolean), evidence: { initialized, originalOwner, competing, ready, receipt, openings, entries, beforeExists, libraryExistsDuringEditor,
      beforeReleaseBytesSha256: beforeReleaseBytes ? sha(beforeReleaseBytes) : null, afterBytesSha256: afterBytes ? sha(afterBytes) : null,
      after, draftExists, directoryExists, retainedText, retainedMode, retainedDirectoryMode, reuse } });
    await fs.writeFile(output, JSON.stringify({ revision, source, incomplete: true, results }, null, 2) + "\n");
  }
  const hashes = await Promise.all([bundle, path.join(source, "src/cli/run.ts"), fileURLToPath(import.meta.url), editor].map(async file => ({ path: file, sha256: sha(await fs.readFile(file)) })));
  const checks = results.flatMap(result => Object.values(result.checks));
  const report = { revision, source, evidenceType: "synthetic actual packaged CLI with assigned non-GUI script editor and owned TMPDIR", node: process.version, hashes,
    scenarioSha256: sha(scenarioBytes), passed: results.filter(result => result.passed).length, total: results.length, assertions: { passed: checks.filter(Boolean).length, total: checks.length }, results };
  await fs.writeFile(output, JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify({ passed: report.passed, total: report.total, assertions: report.assertions, results: results.map(({ id, passed, checks }) => ({ id, passed, checks })) }, null, 2));
} catch (error) {
  await fs.writeFile(output, JSON.stringify({ revision, source, incomplete: true, currentScenario, results, observerError: { name: error.name, message: error.message, stack: error.stack } }, null, 2) + "\n");
  throw error;
} finally {
  for (const child of children) child.kill("SIGKILL");
  await Promise.all([...children].map(child => new Promise(resolve => child.once("close", resolve))));
  await fs.rm(temporary, { recursive: true, force: true });
}
