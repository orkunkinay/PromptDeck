const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const nativeRename = fs.renameSync;
const destination = process.env.PD046_LIBRARY;
const output = process.env.PD046_WRITES;
const physical = value => path.join(fs.realpathSync(path.dirname(value)), path.basename(value));
fs.renameSync = function (from, to) {
    const observed = destination && output && physical(to) === physical(destination);
    if (observed)
        fs.appendFileSync(output, JSON.stringify({ phase: 'attempt', payloadSha256: crypto.createHash('sha256').update(fs.readFileSync(from)).digest('hex') }) + '\n');
    const value = nativeRename.call(fs, from, to);
    if (observed)
        fs.appendFileSync(output, JSON.stringify({ phase: 'committed', savedSha256: crypto.createHash('sha256').update(fs.readFileSync(to)).digest('hex') }) + '\n');
    return value;
};
