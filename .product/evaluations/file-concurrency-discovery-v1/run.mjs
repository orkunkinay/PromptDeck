import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, writeFile, rm, access } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const [sourceArg, revision, output] = process.argv.slice(2);
if (!output) throw Error("Usage: run.mjs SOURCE REVISION OUTPUT");
const source = resolve(sourceArg);
const here = dirname(fileURLToPath(import.meta.url));
const bundle = resolve(source, "bin/promptdeck.mjs");
const preloader = resolve(here, "hold-rename.cjs");
const temporary = await mkdtemp(resolve(tmpdir(), "pd-concurrency-discovery-"));
const children = new Set();
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const pause = milliseconds => new Promise(done => setTimeout(done, milliseconds));
const decode = bytes => JSON.parse(bytes.toString());
const rows = bytes => decode(bytes).prompts;
const commands = bytes => rows(bytes).map(prompt => prompt.command).sort();

function start(library, args, marker) {
  const child = spawn(process.execPath, [
    ...(marker ? ["--require", preloader] : []), bundle,
    ...args, "--library", library
  ], { env: {
    ...process.env,
    PROMPTDECK_LIBRARY: library,
    ...(marker ? { PD_CONCURRENCY_LIBRARY: library, PD_CONCURRENCY_MARKER: marker } : {})
  }, stdio: ["ignore", "pipe", "pipe"] });
  children.add(child);
  let stdout = "", stderr = "";
  child.stdout.on("data", chunk => { stdout += chunk; });
  child.stderr.on("data", chunk => { stderr += chunk; });
  const completion = new Promise((resolveResult, reject) => {
    child.on("error", reject);
    child.on("close", (status, signal) => {
      children.delete(child);
      resolveResult({ args, status, signal, stdout, stderr });
    });
  });
  return completion;
}

async function waitFor(path) {
  const deadline = Date.now() + 10000;
  while (true) {
    try { await access(path); return; } catch {}
    if (Date.now() > deadline) throw Error("Synthetic readiness timeout");
    await pause(10);
  }
}

try {
  const library = resolve(temporary, "library.json");
  const initialize = await start(library, ["list"]);
  if (initialize.status !== 0) throw Error("Initialization failed");
  const initial = await readFile(library);
  const readOnlyList = await start(library, ["list"]);
  const readOnlyExactBytes = initial.equals(await readFile(library));
  const sequentialA = await start(library, ["add", "/parallel-alpha", "--content", "ALPHA exact body\n"]);
  const sequentialB = await start(library, ["add", "/parallel-beta", "--content", "BETA exact body\n"]);
  const sequentialBytes = await readFile(library);
  await writeFile(library, initial);
  const markerA = resolve(temporary, "alpha"), markerB = resolve(temporary, "beta");
  const concurrentA = start(library, ["add", "/parallel-alpha", "--content", "ALPHA exact body\n"], markerA);
  const concurrentB = start(library, ["add", "/parallel-beta", "--content", "BETA exact body\n"], markerB);
  await Promise.all([waitFor(markerA + ".ready.json"), waitFor(markerB + ".ready.json")]);
  const pendingA = decode(await readFile(markerA + ".ready.json"));
  const pendingB = decode(await readFile(markerB + ".ready.json"));
  const libraryWhileHeld = await readFile(library);
  await writeFile(markerA + ".release", "release once\n");
  const acknowledgedA = await concurrentA;
  const afterA = await readFile(library);
  await writeFile(markerB + ".release", "release once\n");
  const acknowledgedB = await concurrentB;
  const final = await readFile(library);
  const finalList = await start(library, ["list"]);
  const addedRow = (bytes, command) => rows(bytes).find(row => row.command === command);
  const finalReadOnlyExactBytes = final.equals(await readFile(library));
  const report = {
    evidenceType: "synthetic real packaged CLI with pre-rename hold",
    revision, source,
    node: process.version,
    hashes: {
      bundle: hash(await readFile(bundle)),
      fileStoreSource: hash(await readFile(resolve(source, "src/core/fileStore.ts"))),
      librarySource: hash(await readFile(resolve(source, "src/core/library.ts"))),
      runner: hash(await readFile(fileURLToPath(import.meta.url))),
      preloader: hash(await readFile(preloader))
    },
    controls: {
      initialize, readOnlyList, readOnlyExactBytes,
      sequentialA, sequentialB,
      sequentialCommands: commands(sequentialBytes),
      alpha: addedRow(sequentialBytes, "/parallel-alpha"),
      beta: addedRow(sequentialBytes, "/parallel-beta")
    },
    concurrent: {
      initialLibrary: decode(initial),
      pendingA, pendingB,
      initialBytesHeldExact: initial.equals(libraryWhileHeld),
      acknowledgedA,
      afterA: decode(afterA),
      acknowledgedB,
      final: decode(final), finalList, finalReadOnlyExactBytes,
      finalBytesSha256: hash(final),
      finalEqualsSecondPendingPayload: final.toString() === pendingB.payload,
      alphaAcknowledged: acknowledgedA.status === 0 && acknowledgedA.stderr.includes("Added /parallel-alpha"),
      betaAcknowledged: acknowledgedB.status === 0 && acknowledgedB.stderr.includes("Added /parallel-beta"),
      alphaPresentAfterAcknowledgement: Boolean(addedRow(afterA, "/parallel-alpha")),
      alphaPresentFinally: Boolean(addedRow(final, "/parallel-alpha")),
      betaPresentFinally: Boolean(addedRow(final, "/parallel-beta"))
    }
  };
  await writeFile(output, JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify({ readOnlyExactBytes, finalReadOnlyExactBytes,
    sequential: [sequentialA.status, sequentialB.status],
    concurrent: [acknowledgedA.status, acknowledgedB.status],
    finalCommands: commands(final),
    initialBytesHeldExact: report.concurrent.initialBytesHeldExact,
    alphaPresentFinally: report.concurrent.alphaPresentFinally,
    betaPresentFinally: report.concurrent.betaPresentFinally }));
} finally {
  for (const child of children) child.kill("SIGTERM");
  await rm(temporary, { recursive: true, force: true });
}
