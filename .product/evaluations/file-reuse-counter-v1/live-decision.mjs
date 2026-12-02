import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const [sourceArg, revision, output] = process.argv.slice(2);
if (!output) throw Error("Usage: live-decision.mjs SOURCE REVISION OUTPUT_JSON");
const source = path.resolve(sourceArg), here = path.dirname(fileURLToPath(import.meta.url));
const bundle = path.join(source, "bin/promptdeck.mjs"), observer = path.join(here, "live-decision-observer.cjs");
const temporary = await fs.mkdtemp(path.join(tmpdir(), "pd-live-decisions-"));
const library = path.join(temporary, "library.json"), children = new Set();
let sequence = 0;
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const exists = file => fs.access(file).then(() => true, () => false);
const json = file => fs.readFile(file, "utf8").then(JSON.parse);
const pause = ms => new Promise(done => setTimeout(done, ms));
function start(args, mode = "observe") {
  const marker = path.join(temporary, "child-" + ++sequence);
  const child = spawn(process.execPath, ["--require", observer, bundle, ...args, "--library", library], {
    env: { ...process.env, PROMPTDECK_LIBRARY: library, PD_FIXED_LIBRARY: library, PD_FIXED_MARKER: marker, PD_FIXED_MODE: mode },
    stdio: ["ignore", "pipe", "pipe"]
  });
  children.add(child);
  let stdout = "", stderr = "";
  child.stdout.on("data", chunk => { stdout += chunk; });
  child.stderr.on("data", chunk => { stderr += chunk; });
  const handle = { child, marker, finished: false };
  handle.completion = new Promise((resolve, reject) => {
    child.on("error", reject);
    child.on("close", (status, signal) => {
      children.delete(child); handle.finished = true;
      resolve({ args, status, signal, stdout, stderr });
    });
  });
  return handle;
}
async function awaitBoundary(handle, suffix) {
  const deadline = Date.now() + 10000;
  while (!(await exists(handle.marker + suffix))) {
    if (handle.finished) throw Error("Process exited before observer boundary " + suffix);
    if (Date.now() > deadline) throw Error("Observer boundary timed out " + suffix);
    await pause(10);
  }
}
const release = (handle, suffix) => fs.writeFile(handle.marker + suffix, "one explicit release\n");
const add = name => ["add", "/" + name, "--content", name.toUpperCase() + " exact\n"];
try {
  const initialized = await start(["list"]).completion;
  if (initialized.status !== 0) throw Error("Initialization failed");
  const initial = await fs.readFile(library);
  const alpha = start(add("fixed-dual-alpha"), "dual-scan");
  await awaitBoundary(alpha, ".before-scan");
  const beta = start(add("fixed-dual-beta"), "dual-scan");
  await awaitBoundary(beta, ".before-scan");
  const pair = [alpha, beta];
  await Promise.all(pair.map(handle => release(handle, ".release-scan")));
  await Promise.all(pair.map(handle => awaitBoundary(handle, ".scanned")));
  await Promise.all(pair.map(handle => release(handle, ".release-snapshot")));
  await Promise.all(pair.map(handle => awaitBoundary(handle, ".decision-cleanup.json")));
  const decisions = await Promise.all(pair.map(handle => json(handle.marker + ".decision-cleanup.json")));
  const liveOwners = pair.map(handle => {
    try { process.kill(handle.child.pid, 0); return !handle.finished; } catch { return false; }
  });
  const claimsPresent = await Promise.all(decisions.map(decision => exists(decision.claim)));
  const bytesAtDecision = await fs.readFile(library);
  await Promise.all(pair.map(handle => release(handle, ".release-decision")));
  const receipts = await Promise.all(pair.map(handle => handle.completion));
  const traces = await Promise.all(pair.map(handle => json(handle.marker + ".trace.json")));
  const beforeRetry = await fs.readFile(library), retries = [];
  for (const name of ["fixed-dual-alpha", "fixed-dual-beta"]) retries.push(await start(add(name)).completion);
  const final = await json(library);
  const exactRows = ["fixed-dual-alpha", "fixed-dual-beta"].every(id => {
    const row = final.prompts.find(row => row.id === id);
    return row?.body === id.toUpperCase() + " exact\n" && row.versions.length === 1 && row.versions[0].id === "v1" && row.versions[0].content === row.body;
  });
  const checks = {
    bothSnapshots: traces.every(trace => trace.scans.length === 1 && trace.scans[0].names.length === 2),
    bothDeclineSafely: receipts.every((receipt, index) => receipt.status !== 0 && /busy/i.test(receipt.stderr) && traces[index].renames.length === 0),
    oldBytes: initial.equals(bytesAtDecision) && initial.equals(beforeRetry),
    explicitRetries: retries.every(receipt => receipt.status === 0),
    bothOwnersLiveAtDecision: liveOwners.every(Boolean),
    bothClaimsPresentBeforeNativeCleanup: claimsPresent.every(Boolean) && decisions.every(decision => decision.claimStillPresentBeforeNativeCleanup),
    noNativeWriteBeforeDecisions: decisions.every(decision => decision.nativeRenamesBeforeDecisionCleanup === 0),
    exactRowsAfterRetries: exactRows
  };
  const hashes = await Promise.all([fileURLToPath(import.meta.url), observer, path.join(here, "../file-write-ownership-v1/fs-observer.cjs"), bundle].map(async file => ({ path: file, sha256: sha(await fs.readFile(file)) })));
  const report = { revision, source, evidenceType: "synthetic actual packaged CLI with native listing and owned-cleanup holds", node: process.version, hashes, checks,
    passed: Object.values(checks).filter(Boolean).length, total: Object.keys(checks).length,
    initialized, decisions, liveOwners, claimsPresent, receipts, traces, retries, final,
    initialBytesSha256: sha(initial), beforeRetryBytesSha256: sha(beforeRetry) };
  await fs.writeFile(output, JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify({ passed: report.passed, total: report.total, checks }, null, 2));
} catch (error) {
  await fs.writeFile(output, JSON.stringify({ revision, source, incomplete: true, observerError: { name: error.name, message: error.message, stack: error.stack } }, null, 2) + "\n");
  throw error;
} finally {
  for (const child of children) child.kill("SIGKILL");
  await Promise.all([...children].map(child => new Promise(resolve => child.once("close", resolve))));
  await fs.rm(temporary, { recursive: true, force: true });
}
