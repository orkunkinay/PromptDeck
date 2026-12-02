const fs = require("node:fs");
const childProcess = require("node:child_process");
const path = require("node:path");
const { syncBuiltinESMExports } = require("node:module");

const root = path.resolve(process.env.PD_SOURCE_OBSERVER_ROOT);
const descriptor = fs.openSync(process.env.PD_SOURCE_OBSERVER_LOG, "a", 0o600);
const write = fs.writeSync.bind(fs);

function record(event) {
  write(descriptor, `${JSON.stringify(event)}\n`);
}

function ownedPath(value) {
  if (typeof value !== "string" && !Buffer.isBuffer(value)) return undefined;
  const resolved = path.resolve(String(value));
  return resolved === root || resolved.startsWith(`${root}${path.sep}`) ? resolved : undefined;
}

for (const method of [
  "readFileSync", "readSync", "openSync", "existsSync", "statSync", "lstatSync",
  "realpathSync", "mkdirSync", "mkdtempSync", "writeFileSync", "renameSync",
  "chmodSync", "rmSync", "rmdirSync", "unlinkSync"
]) {
  const original = fs[method];
  fs[method] = function (...args) {
    const owned = args.slice(0, method === "renameSync" ? 2 : 1).map(ownedPath).filter(Boolean);
    if (owned.length || ((method === "readFileSync" || method === "readSync") && args[0] === 0)) {
      record({ kind: "fs", method, owned, stdin: args[0] === 0 });
    }
    return Reflect.apply(original, this, args);
  };
  Object.assign(fs[method], original);
}

for (const method of ["spawn", "spawnSync", "exec", "execSync", "execFile", "execFileSync"]) {
  const original = childProcess[method];
  childProcess[method] = function (...args) {
    record({ kind: "child", method, command: String(args[0]), args: Array.isArray(args[1]) ? args[1] : [] });
    return Reflect.apply(original, this, args);
  };
}

syncBuiltinESMExports();
