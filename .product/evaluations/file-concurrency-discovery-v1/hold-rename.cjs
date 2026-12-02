const fs = require("node:fs");
const path = require("node:path");
const rename = fs.renameSync;
const library = process.env.PD_CONCURRENCY_LIBRARY;
const marker = process.env.PD_CONCURRENCY_MARKER;

fs.renameSync = function (source, destination) {
  if (library && marker && path.resolve(destination) === library) {
    const payload = fs.readFileSync(source, "utf8");
    fs.writeFileSync(marker + ".ready.json", JSON.stringify({
      pid: process.pid,
      source: path.basename(source),
      destination: path.basename(destination),
      payload
    }));
    const deadline = Date.now() + 15000;
    while (!fs.existsSync(marker + ".release")) {
      if (Date.now() > deadline) throw Error("Synthetic rename hold timed out");
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10);
    }
  }
  return rename.call(fs, source, destination);
};
