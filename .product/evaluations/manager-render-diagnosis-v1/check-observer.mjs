import assert from "node:assert/strict";
import { attributeWindow } from "./observer.mjs";

const marker = (name, ts, tid = 1) => ({ name, ts, tid, pid: 1, ph: "R", cat: "blink.user_timing" });
const interval = (name, ts, dur, tid = 1) => ({ name, ts, dur, tid, pid: 1, ph: "X", cat: "devtools.timeline" });
const bounds = [marker("input", 0), marker("rows", 100000)];
const nested = attributeWindow([
  ...bounds, interval("RunTask", 0, 100000), interval("FunctionCall", 0, 100000),
  interval("Layout", 20000, 20000), interval("Paint", 50000, 10000),
  interval("MajorGC", 70000, 10000), interval("RasterTask", 0, 100000, 2)
], "input", "rows");
assert.equal(nested.conclusive, true);
assert.deepEqual(nested.selfMs, { scripting: 60, gc: 10, style: 0, layout: 20, paint: 10, other: 0 });
assert.equal(nested.coveredMainThreadMs, 100);
assert.equal(nested.uncoveredWindowMs, 0);

const beginEnd = attributeWindow([
  ...bounds,
  { name: "FunctionCall", ts: -10000, ph: "B", pid: 1, tid: 1 },
  interval("UpdateLayoutTree", 20000, 10000),
  { ts: 110000, ph: "E", pid: 1, tid: 1 },
  { name: "AfterWindow", ts: 120000, ph: "B", pid: 1, tid: 1 }
], "input", "rows");
assert.equal(beginEnd.conclusive, true);
assert.deepEqual(beginEnd.selfMs, { scripting: 90, gc: 0, style: 10, layout: 0, paint: 0, other: 0 });
assert.equal(attributeWindow(bounds, "input", "missing").conclusive, false);
assert.equal(attributeWindow([...bounds, interval("FunctionCall", 0, 60000), interval("Layout", 50000, 50000)], "input", "rows").conclusive, false);
assert.equal(attributeWindow([marker("input", 0), marker("rows", 100000, 2)], "input", "rows").conclusive, false);
assert.deepEqual(attributeWindow([...bounds, interval("UnknownWork", 0, 20000)], "input", "rows").selfMs,
  { scripting: 0, gc: 0, style: 0, layout: 0, paint: 0, other: 20 });
const nestedUnknown = attributeWindow([
  ...bounds, interval("FunctionCall", 0, 100000),
  interval("UnknownNativeWork", 10000, 50000), interval("Layout", 20000, 10000)
], "input", "rows");
assert.deepEqual(nestedUnknown.selfMs, { scripting: 50, gc: 0, style: 0, layout: 10, paint: 0, other: 40 });
assert.deepEqual(nestedUnknown.unknownSelfMsByName, { UnknownNativeWork: 40 });
assert.equal(Object.values(nestedUnknown.selfMs).reduce((sum, value) => sum + value, 0), nestedUnknown.coveredMainThreadMs);
console.log("Offline synthetic trace arithmetic checks passed. No browser or product timing ran.");
