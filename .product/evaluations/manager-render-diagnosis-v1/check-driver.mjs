import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { EventEmitter } from "node:events";
import vm from "node:vm";
import { timingGate, attributionGate } from "./gates.mjs";
import { openTrace } from "./trace.mjs";
import { installRuntime, readPackage, hash } from "./setup.mjs";

const protocol = JSON.parse(await fs.readFile(new URL("./protocol.json", import.meta.url)));
const samples = (ordinary, traced) => [...ordinary.map(value => ({ trace: false, measurement: { inputToRowsMs: value } })), ...traced.map(value => ({ trace: true, measurement: { inputToRowsMs: value } }))];
const floored = timingGate(samples([5, 10], [15, 17]), protocol.interpretation);
assert.equal(floored.pass, true);
assert.equal(floored.traceToleranceMs, 20);
assert.equal(floored.traceDifferences.every(value => value.exceedsRelative20Percent), true);
assert.equal(timingGate(samples([24.638, 64.740], [23.249, 23.249]), protocol.interpretation).pass, false);
assert.equal(timingGate(samples([100], [100]), protocol.interpretation).pass, false);

const window = category => ({ conclusive: true, coveredMainThreadMs: 100, markerWindowMs: 110, uncoveredWindowMs: 10,
  selfMs: { scripting: category === "scripting" ? 80 : 10, gc: 0, style: 0, layout: 10, paint: category === "paint" ? 80 : 10, other: 0 }, unknownSelfMsByName: {} });
const attributed = ["a", "b"].map(id => ({ id, trace: true, attribution: { primary: window("scripting"), secondary: window("paint"), combined: window("paint") } }));
const categoryResult = attributionGate(attributed, protocol.interpretation);
assert.equal(categoryResult.primaryPhaseConsistent, true);
assert.equal(categoryResult.wholeRevealCategory, "paint");
attributed[1].attribution.combined = window("scripting");
assert.equal(attributionGate(attributed, protocol.interpretation).combinedConsistent, false);

let runtimeInitializer;
await installRuntime({ addInitScript(fn, payload) { runtimeInitializer = { fn, payload }; } }, [{ id: "owned" }]);
const sandbox = { window: {}, structuredClone, payload: runtimeInitializer.payload };
vm.runInNewContext(`(${runtimeInitializer.fn.toString()})(payload)`, sandbox);
let reply;
sandbox.window.chrome.runtime.sendMessage({ type: "PROMPTS_LIST" }, value => { reply = value; });
assert.equal(reply.data[0].id, "owned");
reply.data[0].id = "changed recipient";
sandbox.window.chrome.runtime.sendMessage({ type: "PROMPTS_LIST" }, value => { reply = value; });
assert.equal(reply.data[0].id, "owned");
sandbox.window.chrome.runtime.sendMessage({ type: "PROMPTS_SAVE" }, value => { reply = value; });
assert.equal(reply.ok, false);
assert.equal(sandbox.window.__pd062Runtime.faults.length, 1);

const temporary = await fs.mkdtemp(path.join(os.tmpdir(), "pd062-driver-offline-"));
try {
  const packageDirectory = path.join(temporary, "package");
  await fs.mkdir(packageDirectory);
  await fs.writeFile(path.join(packageDirectory, "owned.js"), "exact owned source");
  const packaged = await readPackage(packageDirectory, { "owned.js": hash("exact owned source") });
  assert.equal(packaged.manifest.length, 1);
  await assert.rejects(readPackage(packageDirectory, { "owned.js": "incorrect" }));
  const cdp = new EventEmitter();
  let stops = 0;
  cdp.send = async method => { assert.equal(method, "Tracing.end"); stops += 1; cdp.emit("Tracing.tracingComplete", { dataLossOccurred: false }); };
  const budget = { bytes: 0 };
  const caps = { traceBytesPerFile: 2000, traceBytesTotal: 4000 };
  const faults = [];
  const file = path.join(temporary, "trace.json");
  const trace = openTrace(cdp, file, { id: "offline" }, caps, budget, error => faults.push(String(error)));
  cdp.emit("Tracing.dataCollected", { value: [{ name: "owned-event", ph: "X", ts: 0, dur: 1 }] });
  cdp.emit("Tracing.dataCollected", { value: [] });
  await trace.stop();
  await trace.stop();
  const receipt = trace.finish();
  assert.equal(receipt.usable, true);
  assert.equal(stops, 1);
  assert.equal(receipt.bytes, (await fs.stat(file)).size);
  assert.equal(budget.bytes, receipt.bytes);
  assert.equal(JSON.parse(await fs.readFile(file)).traceEvents.length, 1);
  assert.equal(faults.length, 0);
  const capped = openTrace(cdp, path.join(temporary, "capped.json"), { id: "cap" }, caps, budget, error => faults.push(String(error)));
  cdp.emit("Tracing.dataCollected", { value: [{ name: "too large", payload: "x".repeat(3000) }] });
  const partial = capped.finish();
  assert.equal(partial.usable, false);
  assert.equal(partial.excludedChunks.length, 1);
  assert.equal(faults.length, 1);
  assert.equal(JSON.parse(await fs.readFile(path.join(temporary, "capped.json"))).traceEvents.length, 0);
} finally { await fs.rm(temporary, { recursive: true, force: true }); }
console.log("Offline driver, cap, setup and gate checks passed. No browser, server or timed product run launched.");
