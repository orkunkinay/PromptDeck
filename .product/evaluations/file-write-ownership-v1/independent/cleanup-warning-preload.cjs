const fs = require('node:fs');
const path = require('node:path');
const rename = fs.renameSync;
const remove = fs.rmdirSync;
const destination = process.env.PD040_CLEANUP_LIBRARY;
let committed = false;
const physical = value => path.join(fs.realpathSync(path.dirname(value)), path.basename(value));
fs.renameSync = function(from, to) {
  const result = rename.call(fs, from, to);
  if (destination && physical(to) === physical(destination)) committed = true;
  return result;
};
fs.rmdirSync = function(target, ...args) {
  if (committed && path.basename(target).startsWith('v1-')) {
    const error = new Error('Synthetic post-commit ownership cleanup failure');
    error.code = 'EACCES';
    throw error;
  }
  return remove.call(fs, target, ...args);
};
