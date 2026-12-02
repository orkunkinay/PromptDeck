const fs = require('node:fs');
const path = require('node:path');
const nativeRename = fs.renameSync;
const library = process.env.PD040_LIBRARY;
const marker = process.env.PD040_MARKER;
const physical = destination => path.join(fs.realpathSync(path.dirname(destination)), path.basename(destination));
fs.renameSync = function (from, to) {
  if (library && marker && physical(to) === physical(library)) {
    fs.writeFileSync(marker + '.ready.json', JSON.stringify({ pid: process.pid, payload: fs.readFileSync(from, 'utf8') }));
    const deadline = Date.now() + 60000;
    while (!fs.existsSync(marker + '.release')) {
      if (Date.now() > deadline) throw Error('Synthetic independent rename barrier expired');
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10);
    }
  }
  return nativeRename.call(fs, from, to);
};
