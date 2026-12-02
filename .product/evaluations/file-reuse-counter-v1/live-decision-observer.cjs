require("../file-write-ownership-v1/fs-observer.cjs");
const fs = require("node:fs");
const path = require("node:path");
const marker = process.env.PD_FIXED_MARKER;
const original = fs.rmdirSync.bind(fs);
let held = false;
const canonical = value => path.join(fs.realpathSync(path.dirname(value)), path.basename(value));

fs.rmdirSync = function (directory, ...args) {
  const trace = JSON.parse(fs.readFileSync(marker + ".trace.json", "utf8"));
  const own = trace.claims.some(claim => canonical(claim) === canonical(directory));
  if (process.env.PD_FIXED_MODE === "dual-scan" && own && !held) {
    held = true;
    fs.writeFileSync(marker + ".decision-cleanup.json", JSON.stringify({
      pid: process.pid, claim: canonical(directory),
      claimStillPresentBeforeNativeCleanup: fs.existsSync(directory),
      nativeRenamesBeforeDecisionCleanup: trace.renames.length,
      traceAtDecision: trace
    }));
    const deadline = Date.now() + 15000;
    while (!fs.existsSync(marker + ".release-decision")) {
      if (Date.now() > deadline) throw Error("Synthetic decision cleanup hold timed out");
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10);
    }
  }
  return original(directory, ...args);
};
