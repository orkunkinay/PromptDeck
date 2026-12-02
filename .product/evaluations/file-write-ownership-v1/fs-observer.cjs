const fs = require("node:fs");
const path = require("node:path");
const library = path.resolve(process.env.PD_FIXED_LIBRARY);
const marker = process.env.PD_FIXED_MARKER;
const mode = process.env.PD_FIXED_MODE || "observe";
const native = Object.fromEntries(["renameSync", "mkdtempSync", "readdirSync", "rmdirSync"].map(key => [key, fs[key].bind(fs)]));
const state = { pid: process.pid, mode, renames: [], claims: [], scans: [], cleanup: [], injections: [] };
let scanHeld = false;
const store = () => fs.writeFileSync(marker + ".trace.json", JSON.stringify(state));
const destinationPath = value => path.join(fs.realpathSync(path.dirname(value)), path.basename(value));
function waitFor(suffix) {
  const deadline = Date.now() + 15000;
  while (!fs.existsSync(marker + suffix)) {
    if (Date.now() > deadline) throw Error("Synthetic fixed observer wait timed out");
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10);
  }
}
fs.mkdtempSync = function (...args) {
  const result = native.mkdtempSync(...args);
  if (fs.realpathSync(path.dirname(path.dirname(result))) === fs.realpathSync(path.dirname(library))) {
    state.claims.push(result);
    store();
  }
  return result;
};
fs.readdirSync = function (directory, ...args) {
  const target = fs.realpathSync(directory);
  const ownParent = state.claims.some(claim => fs.realpathSync(path.dirname(claim)) === target);
  if (mode === "dual-scan" && ownParent && !scanHeld) {
    scanHeld = true;
    fs.writeFileSync(marker + ".before-scan", "published\n");
    waitFor(".release-scan");
    const result = native.readdirSync(directory, ...args);
    state.scans.push({ directory: target, names: result.map(item => typeof item === "string" ? item : item.name) });
    store();
    fs.writeFileSync(marker + ".scanned", "observed both published claims\n");
    waitFor(".release-snapshot");
    return result;
  }
  return native.readdirSync(directory, ...args);
};
fs.renameSync = function (source, destination) {
  if (destinationPath(destination) !== destinationPath(library)) return native.renameSync(source, destination);
  const record = { payload: fs.readFileSync(source, "utf8"), committed: false };
  state.renames.push(record);
  store();
  if (["hold", "hold-first"].includes(mode) && state.renames.length === 1) {
    fs.writeFileSync(marker + ".ready", "native rename is next\n");
    waitFor(".release");
  }
  if (mode === "rename-error") {
    state.injections.push("rename error before native operation");
    store();
    const error = Error("Synthetic precommit rename failure");
    error.code = "EIO";
    throw error;
  }
  const result = native.renameSync(source, destination);
  record.committed = true;
  store();
  if (mode === "hold-after") {
    fs.writeFileSync(marker + ".committed", "native rename completed\n");
    waitFor(".release-after");
  }
  return result;
};
fs.rmdirSync = function (directory, ...args) {
  const target = destinationPath(directory);
  const own = state.claims.some(claim => destinationPath(claim) === target);
  if (own && mode === "cleanup-error" && state.renames.some(item => item.committed)) {
    state.injections.push("owned claim cleanup error after native commit");
    state.cleanup.push({ target, injectedError: true });
    store();
    const error = Error("Synthetic committed cleanup failure");
    error.code = "EPERM";
    throw error;
  }
  const result = native.rmdirSync(directory, ...args);
  if (own) { state.cleanup.push({ target, removed: true }); store(); }
  return result;
};
store();
