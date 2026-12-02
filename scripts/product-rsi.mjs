import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import {
  closeSync,
  existsSync,
  lstatSync,
  openSync,
  readFileSync,
  readSync,
  renameSync,
  rmSync,
  writeFileSync
} from "node:fs";
import { resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const statePath = resolve(root, ".product/rsi/state.json");
const phases = [
  "remember", "observe", "hypothesise", "prioritise", "challenge", "experiment",
  "evaluate", "independent-review", "decide", "learn", "improve-loop", "repeat"
];
const outcomes = ["accept", "revise", "reject", "revert", "observe"];

const help = `PromptDeck product improvement ledger

  status [--json]                    Current phase, history and budgets
  check                              Check phase order and committed evidence hashes
  open [minutes] [iterations]        Open a bounded session
  start <id>                         Start an iteration
  advance <phase> <evidence> [result]  Complete the current phase
  close <reason> [tokens] [usd]       Close the session and retain its checkpoint

Evidence is a file under .product. Decide also requires one of:
${outcomes.join(", ")}. Use "-" for unavailable token or cost accounting.
`;

function fail(message) {
  throw new Error(message);
}

function git(...args) {
  return execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
}

const evidenceLimit = 4 * 1024 * 1024;

function streamEvidenceDigest(revision, path) {
  return new Promise((resolveDigest, reject) => {
    const child = spawn("git", ["cat-file", "blob", `${revision}:${path}`], {
      cwd: root, stdio: ["ignore", "pipe", "ignore"]
    });
    const hash = createHash("sha256");
    let size = 0;
    let failure;
    const stop = (error) => {
      failure ??= error;
      child.kill("SIGKILL");
    };
    const timer = setTimeout(() => stop(new Error(`Evidence streaming exceeded five seconds at ${revision}:${path}. Use a smaller committed receipt.`)), 5000);
    child.on("error", (error) => { failure ??= error; });
    child.stdout.on("error", stop);
    child.stdout.on("data", (bytes) => {
      size += bytes.length;
      if (size > evidenceLimit) {
        stop(new Error(`Evidence exceeds the 4 MiB limit at ${revision}:${path}. Use a smaller committed receipt.`));
      } else if (!failure) {
        hash.update(bytes);
      }
    });
    child.on("close", (code, signal) => {
      clearTimeout(timer);
      if (failure) reject(failure);
      else if (code !== 0 || signal) reject(new Error(`Cannot recover evidence at ${revision}:${path}.`));
      else resolveDigest(hash.digest("hex"));
    });
  });
}

async function evidenceDigest(revision, path, large = false) {
  if (!/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(revision)) fail(`Invalid evidence revision: ${revision}`);
  if (large) return streamEvidenceDigest(revision, path);
  try {
    return digest(execFileSync("git", ["cat-file", "blob", `${revision}:${path}`], {
      cwd: root, stdio: ["ignore", "pipe", "pipe"], timeout: 5000, killSignal: "SIGKILL"
    }));
  } catch (error) {
    if (error.code === "ENOBUFS") return streamEvidenceDigest(revision, path);
    if (error.code === "ETIMEDOUT") fail(`Evidence recovery exceeded five seconds at ${revision}:${path}. Use a smaller committed receipt.`);
    fail(`Cannot recover evidence at ${revision}:${path}.`);
  }
}

async function verifyEvidence(checkpoints) {
  const groupSize = 32;
  const maxBuffer = 1024 * 1024;

  function verifyDigest(entry, sha256) {
    if (sha256 !== entry.checkpoint.sha256) {
      fail(`Evidence checksum mismatch in ${entry.iteration}/${entry.checkpoint.phase}.`);
    }
  }

  async function verifyGroup(group) {
    let output;
    try {
      output = execFileSync("git", ["cat-file", "--batch"], {
        cwd: root,
        input: group.map(({ reference }) => reference).join("\n") + "\n",
        stdio: ["pipe", "pipe", "pipe"],
        maxBuffer
      });
    } catch (error) {
      if (error.code === "ENOBUFS") {
        if (group.length === 1) {
          const entry = group[0];
          verifyDigest(entry, await evidenceDigest(entry.checkpoint.revision, entry.checkpoint.evidence));
        } else {
          const middle = Math.floor(group.length / 2);
          await verifyGroup(group.slice(0, middle));
          await verifyGroup(group.slice(middle));
        }
        return;
      }
      fail(`Cannot recover evidence at ${group[0].reference}.`);
    }

    let offset = 0;
    for (const entry of group) {
      const newline = output.indexOf(10, offset);
      if (newline === -1) fail(`Invalid Git evidence response at ${entry.reference}.`);
      const header = output.subarray(offset, newline).toString("utf8");
      const fields = /^(?:[0-9a-f]{40}|[0-9a-f]{64}) blob ([0-9]+)$/.exec(header);
      if (!fields) fail(`Cannot recover evidence at ${entry.reference}.`);
      const size = Number(fields[1]);
      const start = newline + 1;
      const end = start + size;
      if (!Number.isSafeInteger(size) || !Number.isSafeInteger(end) || end >= output.length || output[end] !== 10) {
        fail(`Invalid Git evidence response at ${entry.reference}.`);
      }
      verifyDigest(entry, digest(output.subarray(start, end)));
      offset = end + 1;
    }
    if (offset !== output.length) fail("Unexpected trailing Git evidence output.");
  }

  let group = [];
  for (const entry of checkpoints) {
    const { revision, evidence } = entry.checkpoint;
    if (!/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(revision)) fail(`Invalid evidence revision: ${revision}`);
    entry.reference = `${revision}:${evidence}`;
    if (/[\r\n\0]/.test(entry.reference)) {
      if (group.length) await verifyGroup(group);
      group = [];
      verifyDigest(entry, await evidenceDigest(revision, evidence));
    } else {
      group.push(entry);
      if (group.length === groupSize) {
        await verifyGroup(group);
        group = [];
      }
    }
  }
  if (group.length) await verifyGroup(group);
}

function digest(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function fileDigest(path) {
  const descriptor = openSync(path, "r");
  const buffer = Buffer.alloc(64 * 1024);
  const hash = createHash("sha256");
  let size = 0;
  try {
    let count;
    while ((count = readSync(descriptor, buffer, 0, buffer.length, null)) > 0) {
      size += count;
      if (size > evidenceLimit) fail(`Evidence exceeds the 4 MiB limit at ${path}. Use a smaller committed receipt.`);
      hash.update(buffer.subarray(0, count));
    }
    return { sha256: hash.digest("hex"), size };
  } finally {
    closeSync(descriptor);
  }
}

function evidencePath(path) {
  if (!path) fail("Provide an evidence file under .product.");
  const absolute = resolve(root, path);
  const local = relative(root, absolute);
  if (!local.startsWith(".product/") || !existsSync(absolute) || !lstatSync(absolute).isFile()) {
    fail(`Evidence is not a file under .product: ${path}`);
  }
  return { absolute, local };
}

function readState() {
  const state = JSON.parse(readFileSync(statePath, "utf8"));
  if (state.version !== 1) fail("Unsupported ledger version.");
  return state;
}

function sessionOf(state) {
  return state.sessions.at(-1);
}

function nextPhase(iteration) {
  return iteration ? phases[iteration.checkpoints.length] : null;
}

function positiveInteger(value, label) {
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number <= 0) fail(`${label} must be a positive integer.`);
  return number;
}

function readAccounting(value, label) {
  if (value === undefined || value === "-") return null;
  const number = Number(value);
  if (!value.trim() || !Number.isFinite(number) || number < 0) fail(`Invalid ${label}.`);
  return number;
}

function activeSession(state) {
  const session = sessionOf(state);
  if (!session || session.closedAt) fail("Open a session first.");
  if (Date.now() >= Date.parse(session.deadline)) fail("Session time limit reached. Close it to save the checkpoint.");
  return session;
}

function verify(state, checkEvidence = false) {
  const iterations = [...state.completed, ...(state.active ? [state.active] : [])];
  const ids = new Set();
  const evidenceChecks = [];
  for (const iteration of iterations) {
    if (ids.has(iteration.id)) fail(`Duplicate iteration: ${iteration.id}`);
    ids.add(iteration.id);
    if (state.completed.includes(iteration) && nextPhase(iteration)) fail(`Incomplete iteration: ${iteration.id}`);
    iteration.checkpoints.forEach((checkpoint, index) => {
      if (checkpoint.phase !== phases[index]) fail(`Out-of-order checkpoint in ${iteration.id}.`);
      if (checkpoint.phase === "decide" && !outcomes.includes(checkpoint.result)) fail(`Missing decision in ${iteration.id}.`);
      if (checkEvidence) evidenceChecks.push({ iteration: iteration.id, checkpoint });
    });
  }
  if (checkEvidence) return verifyEvidence(evidenceChecks);
}

function show(state, json) {
  const session = sessionOf(state);
  const phase = nextPhase(state.active);
  if (json) {
    console.log(JSON.stringify({ ...state, nextPhase: phase }, null, 2));
    return;
  }
  console.log(state.active ? `Iteration ${state.active.id} · next: ${phase}` : "No active iteration.");
  if (session) {
    const elapsed = Math.round((Date.parse(session.closedAt ?? new Date().toISOString()) - Date.parse(session.openedAt)) / 1000);
    console.log(`Session ${state.sessions.length} · ${session.closedAt ? "closed" : "open"} · ${elapsed}s elapsed · ${session.iterations.length}/${session.maxIterations} iterations`);
    console.log(session.closedAt
      ? `Stop reason: ${session.reason}`
      : `Deadline: ${session.deadline}`);
  }
  for (const iteration of state.completed.slice(-5)) {
    const decision = iteration.checkpoints.find(({ phase }) => phase === "decide");
    console.log(`${iteration.id} · ${decision.result} · ${decision.evidence}`);
  }
}

async function update(change) {
  const lockPath = resolve(root, git("rev-parse", "--git-path", "promptdeck-rsi.lock"));
  let lock;
  try {
    lock = openSync(lockPath, "wx");
  } catch (error) {
    if (error.code === "EEXIST") fail(`Ledger is locked at ${lockPath}. Check its owner before recovering it.`);
    throw error;
  }
  const temporary = `${statePath}.${process.pid}.tmp`;
  try {
    writeFileSync(lock, `${process.pid}\n`);
    const state = readState();
    verify(state);
    await change(state);
    verify(state);
    writeFileSync(temporary, `${JSON.stringify(state, null, 2)}\n`, { flag: "wx" });
    renameSync(temporary, statePath);
    show(state, false);
  } finally {
    rmSync(temporary, { force: true });
    closeSync(lock);
    rmSync(lockPath);
  }
}

async function main([command, ...args]) {
  if (!command || command === "--help") {
    console.log(help);
    return;
  }
  if (command === "status") {
    if (args.length && (args.length !== 1 || args[0] !== "--json")) fail("Use status or status --json.");
    show(readState(), args[0] === "--json");
    return;
  }
  if (command === "check") {
    if (args.length) fail("Check takes no arguments.");
    await verify(readState(), true);
    console.log("Ledger checks passed.");
    return;
  }
  if (command === "open") {
    if (args.length > 2) fail("Use open [minutes] [iterations].");
    await update((state) => {
      const previous = sessionOf(state);
      if (previous && !previous.closedAt) fail("The existing session is still open.");
      const minutes = positiveInteger(args[0] ?? state.defaults.minutes, "Minutes");
      const maxIterations = positiveInteger(args[1] ?? state.defaults.iterations, "Iterations");
      const now = Date.now();
      state.sessions.push({
        openedAt: new Date(now).toISOString(),
        deadline: new Date(now + minutes * 60_000).toISOString(),
        maxIterations,
        iterations: state.active ? [state.active.id] : []
      });
    });
    return;
  }
  if (command === "start") {
    const [id] = args;
    if (args.length !== 1 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) fail("Provide a lowercase iteration ID.");
    await update((state) => {
      const session = activeSession(state);
      if (state.active) fail(`Finish or resume ${state.active.id} first.`);
      if (session.iterations.length >= session.maxIterations) fail("Session iteration limit reached.");
      if (state.completed.some((iteration) => iteration.id === id)) fail(`Iteration ${id} already exists.`);
      state.active = { id, startedAt: new Date().toISOString(), checkpoints: [] };
      session.iterations.push(id);
    });
    return;
  }
  if (command === "advance") {
    const [phase, path, result] = args;
    if (args.length < 2 || args.length > 3) fail("Use advance <phase> <evidence> [result].");
    if (phase === "decide" ? !outcomes.includes(result) : result !== undefined) {
      fail("Only decide takes a result, and it requires a valid outcome.");
    }
    await update(async (state) => {
      activeSession(state);
      const expected = nextPhase(state.active);
      if (!expected || phase !== expected) fail(`Expected phase: ${expected ?? "start an iteration"}.`);
      const { absolute, local } = evidencePath(path);
      const revision = git("rev-parse", "HEAD");
      const { sha256, size } = fileDigest(absolute);
      if (await evidenceDigest(revision, local, size > 1024 * 1024) !== sha256) fail(`Commit the current evidence before recording it: ${local}.`);
      state.active.checkpoints.push({
        phase, time: new Date().toISOString(), evidence: local,
        revision, sha256,
        ...(result ? { result } : {})
      });
      if (phase === "repeat") {
        state.completed.push(state.active);
        state.active = null;
      }
    });
    return;
  }
  if (command === "close") {
    const [reason, tokens, usd] = args;
    if (args.length > 3 || !reason?.trim()) fail("Use close <reason> [tokens] [usd].");
    await update((state) => {
      const session = sessionOf(state);
      if (!session || session.closedAt) fail("There is no open session.");
      session.closedAt = new Date().toISOString();
      session.reason = reason;
      session.tokens = readAccounting(tokens, "token count");
      session.costUsd = readAccounting(usd, "cost in USD");
    });
    return;
  }
  fail(`Unknown command: ${command}. Use --help.`);
}

try {
  await main(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
